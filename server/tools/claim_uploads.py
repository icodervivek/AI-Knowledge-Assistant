"""
Give a user ownership of the files uploaded before per-user storage existed
(the loose files in data/uploads/, tagged "unassigned").

Run from the server/ folder:
    python -m tools.claim_uploads user_2abc...            # a Clerk user id
    python -m tools.claim_uploads you@example.com         # looked up via Clerk
"""
import os
import shutil
import sys

import requests
from dotenv import load_dotenv

load_dotenv()

from core.documents import LEGACY_DIR, UNASSIGNED, iter_files, load_chunks, save_chunks, user_dir  # noqa: E402
from core.vector_store import collection  # noqa: E402


def resolve_user_id(value):
    if value.startswith("user_"):
        return value

    secret = os.getenv("CLERK_SECRET_KEY")
    if not secret:
        sys.exit("CLERK_SECRET_KEY is not set, so pass a Clerk user id (user_...) instead of an email.")

    response = requests.get(
        "https://api.clerk.com/v1/users",
        params={"email_address": value},
        headers={"Authorization": f"Bearer {secret}"},
        timeout=15,
    )
    response.raise_for_status()
    users = response.json()
    if not users:
        sys.exit(f"No Clerk user found with email {value}. Sign in to the app once first.")
    return users[0]["id"]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    user_id = resolve_user_id(sys.argv[1])
    target = user_dir(user_id)
    os.makedirs(target, exist_ok=True)

    moved = []
    for name, path in list(iter_files(LEGACY_DIR)):
        destination = os.path.join(target, name)
        if os.path.exists(destination):
            print(f"skip   {name} (already in the user's folder)")
            continue
        shutil.move(path, destination)
        moved.append(name)
        print(f"moved  {name}")

    if not moved:
        print("Nothing to claim.")
        return

    chunks = load_chunks()
    for chunk in chunks:
        if chunk.get("owner") == UNASSIGNED and chunk["source"] in moved:
            chunk["owner"] = user_id
    save_chunks(chunks)

    existing = collection.get(where={"owner": UNASSIGNED}, include=["metadatas"])
    ids, metadatas = [], []
    for chunk_id, metadata in zip(existing["ids"], existing["metadatas"]):
        if metadata.get("source") in moved:
            ids.append(chunk_id)
            metadatas.append({**metadata, "owner": user_id})
    for start in range(0, len(ids), 500):
        collection.update(ids=ids[start:start + 500], metadatas=metadatas[start:start + 500])

    print(f"\nClaimed {len(moved)} files ({len(ids)} indexed chunks) for {user_id}.")


if __name__ == "__main__":
    main()
