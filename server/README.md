# AI Knowledge Assistant — Backend

FastAPI service that ingests documents, runs the hybrid RAG pipeline, streams verified answers, and stores each user's documents, chats and access tokens. It also ships an MCP server for AI tools.

See the [root README](../README.md) for setup of the whole app.

## Run

```bash
python -m venv venv
venv\Scripts\activate            # macOS / Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn api.main:app --reload --port 8000
```

Startup loads the embedding and cross-encoder models, so wait for `Application startup complete.` API docs: http://localhost:8000/docs

## Configuration (`.env`)

| Variable | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | yes | LLM answers, follow-up rewriting, Whisper transcription |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (or `CLERK_PUBLISHABLE_KEY`) | yes | Derives the Clerk JWKS URL used to verify sign-in tokens |
| `API_KEY` | for scripts | Admin key (`X-API-Key`) for `reindex.ps1` / eval; sees all documents |
| `GROQ_MODEL` | no | Default `openai/gpt-oss-120b` |
| `GROQ_TRANSCRIBE_MODEL` | no | Default `whisper-large-v3-turbo` |
| `CORS_ORIGINS` | no | Default `http://localhost:3000,http://127.0.0.1:3000` |
| `CLERK_AUTHORIZED_PARTIES` | no | Allowed token origins (`azp`); same default as above |
| `CLERK_JWKS_URL` | no | Override the derived JWKS URL |

## Authentication (`api/auth.py`)

`require_auth` resolves every request to an identity:

| Credential | Identity | Sees |
|---|---|---|
| `Authorization: Bearer <Clerk JWT>` | `{"user_id": sub, "via": "clerk"}` | Own documents + shared samples |
| `Authorization: Bearer aka_pat_…` | `{"user_id": owner, "via": "token"}` | Own documents + shared samples |
| `X-API-Key: <API_KEY>` | `{"user_id": "api-key", "via": "api_key"}` | Everything |

Clerk JWTs are checked for signature (RS256 via JWKS), expiry and `azp`. Token management (`/tokens`) additionally requires `via == "clerk"` (`require_browser_user`), so a leaked token can't mint new ones.

## Ownership model (`core/documents.py`)

Every chunk in `chunks.json` and ChromaDB carries an `owner`:

| Owner | Files | Access |
|---|---|---|
| `shared` | `data/raw/` | Everyone; read-only |
| `<user id>` | `data/uploads/users/<id>/` | That user |
| `unassigned` | loose files in `data/uploads/` (pre multi-user) | Admin key only, until claimed |

`ensure_owner_tags()` runs at startup and tags any untagged chunks (no re-embedding). Retrieval filters both ChromaDB (`where owner $in [...]`) and BM25 to the caller's owners. User chunk ids are namespaced (`<user>/<file>_<n>`) so two users can upload the same file name.

Claim legacy uploads for an account:

```bash
python -m tools.claim_uploads you@example.com    # or user_...
```

## Ask pipeline (`core/rag.py`)

`answer_events()` yields events; `/ask/stream` sends them as NDJSON and `/ask` returns the final one.

1. Greeting / identity shortcut.
2. **Rewrite** the question into a standalone one when `history` is given (last 3 turns) → `status: rewriting`.
3. **Retrieve** (`core/retriever.py`): vector top-20 (distance ≤ 1.35) + BM25 top-20 → RRF (k=60) → cross-encoder rerank → top-5 → `status: searching`, then `sources` (citations + passages with their source file).
4. **Draft** the answer → `status: drafting`.
5. **Verify** against the passages and stream the verified answer → `status: verifying`, `token`…
6. **Redact** PII. While streaming, text is only released once redaction can no longer change it (cut on whitespace, never inside a phone-number-like run).
7. Log to `logs/chat_logs.json` (user, question, rewritten question, answer, sources, chunk ids, latency) → `done`.

## Endpoints

| Area | Endpoints |
|---|---|
| Ask | `POST /ask/stream`, `POST /ask`, `POST /search`, `POST /transcribe` |
| Documents | `POST /upload`, `GET /documents`, `GET /documents/{name}/file`, `GET /documents/{name}/text`, `POST /documents/{name}/locate`, `DELETE /documents/{name}`, `POST /reindex` |
| Chats | `GET /chats`, `GET|PUT|DELETE /chats/{id}` |
| Tokens | `GET|POST /tokens`, `DELETE /tokens/{id}` |
| Other | `GET /eval`, `POST /export/docx`, `POST /export/excel` |

Slow endpoints are plain `def` so FastAPI runs them in worker threads instead of blocking the event loop.

## Source locating (`core/locate.py`)

Passages are stored cleaned, so matching compares only letters and digits (letters only for CSV) and falls back to several 40-character fragments. `pdf_pages_for()` maps passages to 1-based PDF pages (cached per file). The client's `lib/highlight.ts` uses the same rules to highlight passages in previews.

## Storage

| Path | Contents |
|---|---|
| `vector_db/` | ChromaDB collection `ai_knowledge_assistant` |
| `data/processed/chunks.json` | BM25 corpus (chunk text, source, owner, metadata) |
| `data/uploads/users/<id>/` | Uploaded files |
| `data/chats/<id>/<chat>.json` | Chat history |
| `data/tokens.json` | Access tokens (SHA-256 hashes only) |
| `logs/chat_logs.json` | Audit log |
| `exports/` | Exported DOCX / XLSX / evaluation chart |

`data/chats/`, `data/uploads/users/`, `data/tokens.json` and `.env` are git-ignored.

## MCP server (`mcp_server.py`)

A stdio MCP server that calls this API with a personal access token:

```bash
AKA_TOKEN=aka_pat_... AKA_API_URL=http://127.0.0.1:8000 python mcp_server.py
```

Tools: `search_knowledge_base`, `list_documents`, `read_document`, `ask_knowledge_base`. Create tokens and copy client configs from the app (sidebar → plug icon → **Connect AI tools**).

## Tools

| Script | Purpose |
|---|---|
| `tools/claim_uploads.py` | Assign legacy uploads to a user |
| `tools/eval_report.py` | Compute metrics and save `exports/eval_report.png` |
| `tools/synth_data.py` | Generate the sample documents in `data/raw/` |
