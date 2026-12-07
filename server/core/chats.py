import json
import os
import re
from datetime import datetime

CHATS_DIR = "data/chats"

CHAT_ID = re.compile(r"^[A-Za-z0-9_-]{6,64}$")

MAX_MESSAGES = 300


def _user_dir(user_id):
    return os.path.join(CHATS_DIR, re.sub(r"[^A-Za-z0-9_-]", "_", user_id))


def _path(user_id, chat_id):
    if not CHAT_ID.match(chat_id):
        return None
    return os.path.join(_user_dir(user_id), f"{chat_id}.json")


def _now():
    return datetime.now().isoformat(timespec="seconds")


def list_chats(user_id):
    folder = _user_dir(user_id)
    if not os.path.isdir(folder):
        return []

    chats = []
    for name in os.listdir(folder):
        if not name.endswith(".json"):
            continue
        try:
            with open(os.path.join(folder, name), "r", encoding="utf-8") as f:
                chat = json.load(f)
        except (OSError, json.JSONDecodeError):
            continue
        messages = chat.get("messages", [])
        chats.append({
            "id": chat["id"],
            "title": chat.get("title") or "Untitled chat",
            "created_at": chat.get("created_at"),
            "updated_at": chat.get("updated_at"),
            "message_count": len(messages),
            "preview": (messages[-1].get("answer") or "")[:140] if messages else "",
        })

    chats.sort(key=lambda c: c["updated_at"] or "", reverse=True)
    return chats


def get_chat(user_id, chat_id):
    path = _path(user_id, chat_id)
    if not path or not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_chat(user_id, chat_id, title, messages):
    """Create or replace a chat. Returns None for an invalid id."""
    path = _path(user_id, chat_id)
    if not path:
        return None

    existing = get_chat(user_id, chat_id)
    chat = {
        "id": chat_id,
        "title": (title or "").strip()[:120] or "Untitled chat",
        "created_at": existing["created_at"] if existing else _now(),
        "updated_at": _now(),
        "messages": messages[-MAX_MESSAGES:],
    }

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(chat, f, ensure_ascii=False)
    return chat


def delete_chat(user_id, chat_id):
    path = _path(user_id, chat_id)
    if not path or not os.path.isfile(path):
        return False
    os.remove(path)
    return True
