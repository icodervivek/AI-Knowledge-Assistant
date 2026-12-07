"""
Find where a retrieved passage sits in its original document.

Passages are stored cleaned (whitespace collapsed, JSON re-indented, CSV via
pandas), so matching compares only letters and digits, and falls back to
locating several short fragments when the passage doesn't match whole.
The client uses the same rules (client/app/lib/highlight.ts).
"""
import bisect
import os
from functools import lru_cache

from pypdf import PdfReader

WINDOW = 40


def normalize(text, letters_only=False):
    out = []
    i = 0
    while i < len(text):
        c = text[i]
        # Skip JSON escape sequences such as \n so they don't add a stray "n"
        if c == "\\" and i + 1 < len(text) and text[i + 1] in 'nrt"\\/':
            i += 2
            continue
        c = c.lower()
        if c.isalpha() or (c.isdigit() and not letters_only):
            out.append(c)
        i += 1
    return "".join(out)


def locate(doc, passage):
    """(start, end) of a normalized passage inside a normalized document, or None."""
    if not passage or not doc:
        return None

    exact = doc.find(passage)
    if exact >= 0:
        return exact, exact + len(passage)

    window = min(WINDOW, len(passage))
    offsets = sorted({0, len(passage) // 4, len(passage) // 2, 3 * len(passage) // 4, len(passage) - window})
    hits = []
    for offset in offsets:
        found = doc.find(passage[offset:offset + window])
        if found >= 0:
            hits.append((found - offset, found))

    if not hits:
        return None

    # Keep the hits that agree on where the passage starts
    tolerance = len(passage) * 0.3 + 50
    best = max(hits, key=lambda h: sum(abs(h[0] - o[0]) <= tolerance for o in hits))
    cluster = [found for start, found in hits if abs(start - best[0]) <= tolerance]
    return min(cluster), max(cluster) + window


@lru_cache(maxsize=16)
def _pdf_pages(path, mtime):
    """Normalized text of the whole PDF plus the offset where each page starts."""
    starts, parts, total = [], [], 0
    for page in PdfReader(path).pages:
        text = normalize(page.extract_text() or "")
        starts.append(total)
        parts.append(text)
        total += len(text)
    return "".join(parts), starts


def pdf_pages_for(path, passages):
    """1-based page number for each passage, or None when it can't be found."""
    doc, starts = _pdf_pages(path, os.path.getmtime(path))
    pages = []
    for passage in passages:
        match = locate(doc, normalize(passage))
        pages.append(bisect.bisect_right(starts, match[0]) if match else None)
    return pages
