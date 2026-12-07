import json
import os
import re
from datetime import datetime

from core.vector_store import collection

CHUNKS_FILE = "data/processed/chunks.json"

ALLOWED_EXTENSIONS = (".txt", ".pdf", ".docx", ".csv", ".json", ".md")

# Who a chunk belongs to:
#   "shared"      sample documents in data/raw, readable by every user
#   "unassigned"  files uploaded before per-user storage; hidden until claimed
#   <user id>     a Clerk user's own uploads in data/uploads/users/<id>/
SHARED = "shared"
UNASSIGNED = "unassigned"

SHARED_DIR = "data/raw"
LEGACY_DIR = "data/uploads"
USERS_DIR = "data/uploads/users"


def user_dir(user_id):
    return os.path.join(USERS_DIR, re.sub(r"[^A-Za-z0-9_-]", "_", user_id))


def visible_owners(identity):
    """Owners whose documents this caller can search and list. None means all."""
    if identity["via"] == "api_key":
        return None
    return [SHARED, identity["user_id"]]


def owner_folders(identity):
    """(folder, owner, origin) for each folder this caller can see."""
    folders = [(SHARED_DIR, SHARED, "sample")]
    if identity["via"] == "api_key":
        folders.append((LEGACY_DIR, UNASSIGNED, "unassigned"))
        if os.path.isdir(USERS_DIR):
            for name in os.listdir(USERS_DIR):
                folders.append((os.path.join(USERS_DIR, name), name, "upload"))
    else:
        folders.append((user_dir(identity["user_id"]), identity["user_id"], "upload"))
    return folders


def iter_files(folder):
    if not os.path.isdir(folder):
        return
    for name in sorted(os.listdir(folder)):
        path = os.path.join(folder, name)
        if os.path.isfile(path) and name.lower().endswith(ALLOWED_EXTENSIONS):
            yield name, path


def load_chunks():
    if not os.path.exists(CHUNKS_FILE):
        return []
    try:
        with open(CHUNKS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError:
        return []


def save_chunks(chunks):
    os.makedirs(os.path.dirname(CHUNKS_FILE), exist_ok=True)
    with open(CHUNKS_FILE, "w", encoding="utf-8") as f:
        json.dump(chunks, f, indent=4, ensure_ascii=False)


def list_documents(identity):
    chunk_counts = {}
    for chunk in load_chunks():
        key = (chunk.get("owner"), chunk["source"])
        chunk_counts[key] = chunk_counts.get(key, 0) + 1

    documents = []
    for folder, owner, origin in owner_folders(identity):
        for name, path in iter_files(folder):
            stat = os.stat(path)
            documents.append({
                "name": name,
                "origin": origin,
                "size_bytes": stat.st_size,
                "uploaded_at": datetime.fromtimestamp(stat.st_mtime).isoformat(timespec="seconds"),
                "chunks": chunk_counts.get((owner, name), 0),
            })

    documents.sort(key=lambda d: d["uploaded_at"], reverse=True)
    return documents


def find_document(identity, filename):
    """Path of a document the caller can see, or None."""
    name = os.path.basename(filename)
    if name != filename:
        return None

    for folder, _, _ in owner_folders(identity):
        path = os.path.join(folder, name)
        if os.path.isfile(path) and name.lower().endswith(ALLOWED_EXTENSIONS):
            return path
    return None


def remove_document_chunks(owner, filename):
    """Drop one owner's chunks for a file from chunks.json (BM25) and ChromaDB (vectors)."""
    chunks = load_chunks()
    kept = [
        c for c in chunks
        if not (c["source"] == filename and c.get("owner") == owner)
    ]
    if len(kept) != len(chunks):
        save_chunks(kept)

    collection.delete(where={"$and": [{"source": filename}, {"owner": owner}]})
    return len(chunks) - len(kept)


def delete_document(identity, filename):
    """
    Delete a document the caller owns. Returns "deleted", "not_found",
    or "forbidden" (shared samples can only be removed with the API key).
    """
    name = os.path.basename(filename)
    if name != filename:
        return "not_found"

    for folder, owner, _ in owner_folders(identity):
        path = os.path.join(folder, name)
        if not os.path.isfile(path):
            continue
        if owner == SHARED and identity["via"] != "api_key":
            return "forbidden"
        os.remove(path)
        remove_document_chunks(owner, name)
        return "deleted"

    return "not_found"


def ensure_owner_tags():
    """
    One-time migration for chunks indexed before per-user storage:
    tag them "shared" (data/raw) or "unassigned" (legacy uploads).
    """
    raw_files = {name for name, _ in iter_files(SHARED_DIR)}

    def owner_of(source):
        return SHARED if source in raw_files else UNASSIGNED

    chunks = load_chunks()
    changed = False
    for chunk in chunks:
        if "owner" not in chunk:
            chunk["owner"] = owner_of(chunk["source"])
            changed = True
    if changed:
        save_chunks(chunks)

    existing = collection.get(include=["metadatas"])
    ids, metadatas = [], []
    for chunk_id, metadata in zip(existing["ids"], existing["metadatas"]):
        if "owner" not in metadata:
            ids.append(chunk_id)
            metadatas.append({**metadata, "owner": owner_of(metadata.get("source"))})

    for start in range(0, len(ids), 500):
        collection.update(ids=ids[start:start + 500], metadatas=metadatas[start:start + 500])

    return len(ids)
