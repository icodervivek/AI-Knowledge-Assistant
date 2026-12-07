import mimetypes
import os

from datetime import datetime

from core.extractor import extract_text, extract_text_from_bytes
from core.chunker import chunk_text
from core.cleaner import clean_text
from core.format_file_size import format_file_size
from core.indexer import index_chunks
from core.documents import SHARED, UNASSIGNED, load_chunks, save_chunks, remove_document_chunks, user_dir
from core.vector_store import collection

MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_EXTENSIONS = [
    ".txt",
    ".pdf",
    ".docx",
    ".csv",
    ".json",
    ".md"
]


def _chunk_id(owner, filename, index):
    # Shared and legacy chunks keep their original ids; user chunks are
    # namespaced so two users can upload files with the same name
    if owner in (SHARED, UNASSIGNED):
        return f"{filename}_{index + 1}"
    return f"{owner}/{filename}_{index + 1}"


def _store_chunks(filename, owner, content_type, size, text):
    """Chunk extracted text, replace any previous chunks for this file, and index them."""

    chunks = chunk_text(clean_text(text))

    metadata = {

        "filename": filename,

        "content_type": content_type,

        "file_size": format_file_size(size),

        "total_chunks": len(chunks),

        "createdAt": datetime.now().strftime(
            "%Y-%m-%d %H:%M"
        )
    }

    processed_chunks = [
        {
            "chunk_id": _chunk_id(owner, filename, i),
            "text": chunk,
            "source": filename,
            "owner": owner,
            "metadata": metadata
        }
        for i, chunk in enumerate(chunks)
    ]

    # Replace any chunks from a previous upload of the same file
    remove_document_chunks(owner, filename)

    existing_chunks = load_chunks()
    existing_chunks.extend(processed_chunks)
    save_chunks(existing_chunks)

    index_chunks(processed_chunks)

    return metadata, processed_chunks


async def process_document(file, owner):

    # Validate extension
    if not any(
        file.filename.endswith(ext)
        for ext in ALLOWED_EXTENSIONS
    ):

        raise ValueError("Invalid file type. Only .txt, .pdf, .docx, .csv, .json, .md supported.")

    # Reject names that try to write outside the uploads folder
    if os.path.basename(file.filename) != file.filename:

        raise ValueError("Invalid file name.")

    # Read file
    content = await file.read()

    # Validate size
    if len(content) > MAX_FILE_SIZE:

        raise ValueError("File size too large. Less than 5 MB is allowed.")

    # Save raw uploaded file in the owner's folder
    folder = user_dir(owner)
    os.makedirs(folder, exist_ok=True)

    with open(os.path.join(folder, file.filename), "wb") as buffer:

        buffer.write(content)

    # Reset cursor
    file.file.seek(0)

    metadata, processed_chunks = _store_chunks(
        file.filename,
        owner,
        file.content_type,
        len(content),
        extract_text(file)
    )

    return {
    "message": "Document uploaded and indexed successfully",
    "metadata": metadata,
    "total_chunks": len(processed_chunks),
    "vector_indexed": True
    }


def ingest_from_path(file_path: str, owner: str):

    filename = os.path.basename(file_path)

    with open(file_path, "rb") as f:
        content = f.read()

    content_type, _ = mimetypes.guess_type(file_path)

    _, processed_chunks = _store_chunks(
        filename,
        owner,
        content_type or "unknown",
        len(content),
        extract_text_from_bytes(content, filename)
    )

    return len(processed_chunks)


def clear_owner_chunks(owner=None):
    """Remove every chunk for one owner, or all chunks when owner is None."""
    if owner is None:
        save_chunks([])
        ids = collection.get()["ids"]
        if ids:
            collection.delete(ids=ids)
        return

    save_chunks([c for c in load_chunks() if c.get("owner") != owner])
    collection.delete(where={"owner": owner})
