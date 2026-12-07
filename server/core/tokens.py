"""
Personal access tokens, for tools like MCP clients that can't sign in through
Clerk. A token acts as the user who created it. Only a SHA-256 hash is stored;
the token itself is shown once when it's created.
"""
import hashlib
import json
import os
import secrets
import threading
from datetime import datetime, timedelta

TOKENS_FILE = "data/tokens.json"
PREFIX = "aka_pat_"
MAX_TOKENS_PER_USER = 10

_lock = threading.Lock()


def _now():
    return datetime.now().isoformat(timespec="seconds")


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _load():
    if not os.path.exists(TOKENS_FILE):
        return []
    try:
        with open(TOKENS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError:
        return []


def _save(tokens):
    os.makedirs(os.path.dirname(TOKENS_FILE), exist_ok=True)
    with open(TOKENS_FILE, "w", encoding="utf-8") as f:
        json.dump(tokens, f, indent=2)


def _public(record):
    return {k: record[k] for k in ("id", "name", "hint", "created_at", "last_used_at")}


def list_tokens(user_id):
    with _lock:
        tokens = [t for t in _load() if t["user_id"] == user_id]
    tokens.sort(key=lambda t: t["created_at"], reverse=True)
    return [_public(t) for t in tokens]


def create_token(user_id, name):
    """Returns (public record, token), or None when the user has too many."""
    token = PREFIX + secrets.token_urlsafe(32)
    record = {
        "id": secrets.token_hex(8),
        "user_id": user_id,
        "name": (name or "").strip()[:60] or "Untitled token",
        "hint": token[-4:],
        "hash": _hash(token),
        "created_at": _now(),
        "last_used_at": None,
    }
    with _lock:
        tokens = _load()
        if sum(t["user_id"] == user_id for t in tokens) >= MAX_TOKENS_PER_USER:
            return None
        tokens.append(record)
        _save(tokens)
    return _public(record), token


def revoke_token(user_id, token_id):
    with _lock:
        tokens = _load()
        kept = [t for t in tokens if not (t["id"] == token_id and t["user_id"] == user_id)]
        if len(kept) == len(tokens):
            return False
        _save(kept)
    return True


def verify_token(token):
    """The user id a token belongs to, or None."""
    if not token.startswith(PREFIX):
        return None
    digest = _hash(token)
    with _lock:
        tokens = _load()
        for record in tokens:
            if secrets.compare_digest(record["hash"], digest):
                # Record use at most once a minute to avoid constant writes
                last = record.get("last_used_at")
                if not last or datetime.fromisoformat(last) < datetime.now() - timedelta(minutes=1):
                    record["last_used_at"] = _now()
                    _save(tokens)
                return record["user_id"]
    return None
