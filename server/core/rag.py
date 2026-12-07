from core.retriever import search_documents
from core.prompt_builder import build_prompt, build_verification_prompt, build_rewrite_prompt
from core.generator import generate_answer, generate_answer_stream
from core.redactor import redact

import json
import os
import re
import time

from datetime import datetime

ENABLE_VERIFICATION = True

# How many previous turns are used to understand a follow-up
MAX_HISTORY_TURNS = 3

GREETINGS = {"hi", "hello", "hey", "hiya", "howdy", "greetings", "good morning", "good afternoon", "good evening", "what's up", "whats up", "sup"}

IDENTITY_PHRASES = {"who are you", "what are you", "what can you do", "what do you do", "tell me about yourself", "introduce yourself", "what is your name", "whats your name", "who made you", "how can you help", "how can you help me", "what is this", "what is this app", "help"}

GREETING_ANSWER = "Hello! I'm your AI Knowledge Assistant. Upload a document and ask me anything about it."

IDENTITY_ANSWER = "I'm the **AI Knowledge Assistant** — a RAG-powered AI built to help you find information from your internal documents.\n\n**What I can do:**\n- Answer questions from uploaded documents\n- Show source citations for every answer\n- Export answers to Word or Excel\n\n**How to use:**\n1. Upload a document using the sidebar\n2. Ask me any question about it\n3. I'll find the answer and show you the source"

NOT_FOUND_ANSWER = "I could not find relevant information in the uploaded documents."

# Text ending in a phone-like run could still grow into a redactable number
PHONE_TAIL = re.compile(r"[\d\-\(\)\+][\d\s\-\(\)\+]*$")


def _safe_boundary(text):
    """
    Index up to which streamed text can be shown without leaking PII that
    redaction would catch once more text arrives: the cut sits on whitespace
    (emails contain none) and never splits a phone-number-like run.
    """
    b = max(0, len(text) - 20)
    while b > 0:
        if text[b - 1].isspace() and not PHONE_TAIL.search(text[:b].rstrip()):
            return b
        b -= 1
    return 0


def _log(entry):
    os.makedirs("logs", exist_ok=True)
    logs_file = "logs/chat_logs.json"

    existing_logs = []
    if os.path.exists(logs_file):
        try:
            with open(logs_file, "r", encoding="utf-8") as f:
                existing_logs = json.load(f)
        except json.JSONDecodeError:
            existing_logs = []

    existing_logs.append(entry)

    with open(logs_file, "w", encoding="utf-8") as f:
        json.dump(existing_logs, f, indent=4, ensure_ascii=False)


def answer_events(query: str, history: list | None = None, owners: list | None = None, user_id: str | None = None):
    """
    Run the RAG pipeline, yielding events as it goes:
      {"type": "status", "stage": "rewriting" | "searching" | "drafting" | "verifying"}
      {"type": "sources", "standalone_question", "citations", "retrieved_chunks"}
      {"type": "token", "text"}         redacted answer text, in order
      {"type": "done", "answer", "latency_ms", ...}
    """
    start_time = time.time()
    history = (history or [])[-MAX_HISTORY_TURNS:]

    def done(answer, citations=(), chunks=(), standalone=None, passages=()):
        return {
            "type": "done",
            "answer": answer,
            "citations": list(citations),
            "retrieved_chunks": list(chunks),
            "passages": list(passages),
            "standalone_question": standalone or query,
            "latency_ms": round((time.time() - start_time) * 1000, 2)
        }

    normalized = query.strip().lower().rstrip("!.,?")

    # Handle greetings and identity questions without retrieval
    if normalized in GREETINGS:
        yield {"type": "token", "text": GREETING_ANSWER}
        yield done(GREETING_ANSWER)
        return

    if normalized in IDENTITY_PHRASES:
        yield {"type": "token", "text": IDENTITY_ANSWER}
        yield done(IDENTITY_ANSWER)
        return

    # Turn a follow-up ("what about sick leave?") into a standalone question
    standalone = query.strip()
    if history:
        yield {"type": "status", "stage": "rewriting"}
        rewritten = generate_answer(build_rewrite_prompt(history, standalone)).strip().strip('"')
        if rewritten:
            standalone = rewritten

    # Retrieve relevant chunks
    yield {"type": "status", "stage": "searching"}
    retrieved_chunks = search_documents(standalone, owners=owners)

    # If no relevant chunks found, return immediately
    if not retrieved_chunks:
        yield {"type": "token", "text": NOT_FOUND_ANSWER}
        yield done(NOT_FOUND_ANSWER, standalone=standalone)
        return

    citations = list(dict.fromkeys(chunk["source"] for chunk in retrieved_chunks))
    retrieved_chunk_texts = [chunk["text"] for chunk in retrieved_chunks]
    # Each passage with the file it came from, so the UI can highlight it there
    passages = [{"source": chunk["source"], "text": chunk["text"]} for chunk in retrieved_chunks]

    yield {
        "type": "sources",
        "standalone_question": standalone,
        "citations": citations,
        "retrieved_chunks": retrieved_chunk_texts,
        "passages": passages
    }

    # Draft an answer, then stream the fact-checked version of it
    prompt = build_prompt(standalone, retrieved_chunks)
    if ENABLE_VERIFICATION:
        yield {"type": "status", "stage": "drafting"}
        draft = generate_answer(prompt)
        yield {"type": "status", "stage": "verifying"}
        final_prompt = build_verification_prompt(standalone, draft, retrieved_chunks)
    else:
        yield {"type": "status", "stage": "drafting"}
        final_prompt = prompt

    # Only release text redaction can no longer change
    raw = ""
    sent = ""
    for piece in generate_answer_stream(final_prompt):
        raw += piece
        safe = redact(raw[:_safe_boundary(raw)])
        if len(safe) > len(sent) and safe.startswith(sent):
            yield {"type": "token", "text": safe[len(sent):]}
            sent = safe

    answer = redact(raw)
    if answer.startswith(sent) and len(answer) > len(sent):
        yield {"type": "token", "text": answer[len(sent):]}

    result = done(answer, citations, retrieved_chunk_texts, standalone, passages)

    _log({
        "user_id": user_id,
        "question": query,
        "standalone_question": standalone,
        "answer": answer,
        "citations": citations,
        "retrieved_chunk_ids": [chunk["chunk_id"] for chunk in retrieved_chunks],
        "retrieved_chunks": retrieved_chunk_texts,
        "latency_ms": result["latency_ms"],
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    })

    yield result


def ask_question(query: str, history: list | None = None, owners: list | None = None, user_id: str | None = None):
    """Non-streaming wrapper: run the pipeline and return the final result."""
    result = None
    for event in answer_events(query, history, owners, user_id):
        if event["type"] == "done":
            result = event

    result.pop("type")
    return result
