# AI Knowledge Assistant

A multi-user Q&A assistant that answers questions over your own documents using a multi-stage RAG (Retrieval-Augmented Generation) pipeline. Sign in, upload PDFs, Word files, CSVs and more, then ask in plain language — by typing or by voice — and get grounded, fact-checked answers that stream in live, with every source one click away and highlighted in the original file.

Your knowledge base is also available to AI tools like Claude Desktop, Claude Code and Cursor through a built-in **MCP server**.

---

## Highlights

| | |
|---|---|
| **Hybrid retrieval** | Vector search + BM25 keyword search, fused with RRF and reranked by a cross-encoder |
| **Verified, streamed answers** | A draft answer is fact-checked against the sources by a second LLM pass, then streamed token by token |
| **Follow-up questions** | Recent turns are used to rewrite follow-ups ("what about sick leave?") into standalone questions |
| **Source highlighting** | Click a source to open the file with the cited passages highlighted; PDFs jump to the right page |
| **Document viewer** | Preview PDF, Word, CSV (table), JSON (syntax-coloured), Markdown and text files in the app |
| **Voice input** | Speak a question; Whisper (on Groq) transcribes it into the input box |
| **Multi-user** | Clerk sign-in; each user's documents, chats and access tokens are private |
| **Chat history** | Conversations are saved per user on the server, searchable, and deletable |
| **MCP server** | Search and read your knowledge base from Claude Desktop, Claude Code or Cursor |
| **Safety** | PII redaction (also while streaming), strict grounding prompts, audit log, per-user isolation |

---

## Architecture

```
┌──────────────────────────────┐      ┌───────────────────────────────┐
│  Browser                     │      │  AI tools (Claude Desktop,    │
│  Next.js 16 app (port 3000)  │      │  Claude Code, Cursor)         │
│  Clerk sign-in               │      │        │ stdio                │
└──────────────┬───────────────┘      │  mcp_server.py                │
               │ Bearer <Clerk JWT>   └──────────────┬────────────────┘
               │                                     │ Bearer <access token>
┌──────────────▼─────────────────────────────────────▼────────────────┐
│  FastAPI backend (port 8000)                                        │
│  require_auth: Clerk JWT · personal access token · admin API key    │
│                                                                     │
│  Ask pipeline (streamed as NDJSON events)                           │
│    1. Rewrite follow-up → standalone question   (LLM, if history)   │
│    2. Hybrid retrieval, filtered to the caller's documents          │
│         Vector (ChromaDB, all-MiniLM-L6-v2, top-20)                 │
│       + BM25 keyword search (top-20)                                │
│       → RRF fusion → cross-encoder rerank (ms-marco) → top-5        │
│    3. Draft answer (LLM)                                            │
│    4. Verify against sources (LLM) → streamed token by token        │
│    5. PII redaction (safe while streaming) → audit log              │
│                                                                     │
│  Documents · Chat history · Access tokens · Transcription · Export  │
└──────┬────────────────┬──────────────────┬─────────────────┬────────┘
       │                │                  │                 │
  ChromaDB         chunks.json       data/uploads/users/   Groq Cloud
  (vectors +       (BM25 corpus,     data/chats/           gpt-oss-120b
   owner tag)       owner tag)       data/tokens.json      whisper-large-v3-turbo
```

Detailed diagrams (system, ingestion, streaming Q&A, retrieval, auth, MCP, data layer, …) are in [HLD_Diagrams.md](HLD_Diagrams.md) and rendered as images in [`diagrams/`](diagrams).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Axios |
| Authentication | Clerk (`@clerk/nextjs` 7) in the app; Clerk JWT verification (PyJWT) in the API |
| Backend | FastAPI, Uvicorn, Pydantic |
| Embeddings | sentence-transformers `all-MiniLM-L6-v2` |
| Vector DB | ChromaDB (persistent) |
| Keyword search | rank-bm25 (BM25Okapi) |
| Reranking | `cross-encoder/ms-marco-MiniLM-L-6-v2` |
| LLM | Groq Cloud — `openai/gpt-oss-120b` (configurable with `GROQ_MODEL`) |
| Speech to text | Groq Cloud — `whisper-large-v3-turbo` |
| Document preview | Browser PDF viewer, `docx-preview`, `react-markdown` |
| AI tool integration | Model Context Protocol (`mcp` Python SDK 2.x) |
| Export | python-docx, openpyxl |
| Evaluation | matplotlib, custom metrics |
| Container | Docker, Docker Compose |

---

## Prerequisites

- **Python 3.11+**
- **Node.js 20.9+** and npm
- **Groq API key** — free at [console.groq.com](https://console.groq.com)
- **Clerk application** — free at [dashboard.clerk.com](https://dashboard.clerk.com) (enable the sign-in methods you want, e.g. Email and Google)
- **Docker & Docker Compose** — only for the containerised option

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/icodervivek/AI-Knowledge-Assistant.git
cd "AI Knowledge Assistant"
```

### 2. Backend

```bash
cd server
python -m venv venv

# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
```

### 3. `server/.env`

```env
GROQ_API_KEY=your_groq_api_key
# Admin key for local scripts (reindex, eval). Keep it secret; never put it in the client.
API_KEY=a-long-random-secret
# Used to verify Clerk sign-in tokens (the JWKS URL is derived from it)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
```

Optional:

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_MODEL` | `openai/gpt-oss-120b` | LLM used for answers and follow-up rewriting |
| `GROQ_TRANSCRIBE_MODEL` | `whisper-large-v3-turbo` | Speech-to-text model for voice input |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Browser origins allowed to call the API |
| `CLERK_AUTHORIZED_PARTIES` | same as above | Origins a Clerk token may be issued for (`azp` claim) |
| `CLERK_JWKS_URL` | derived from the publishable key | Override the Clerk signing-key URL |

### 4. Frontend

```bash
cd ../client
npm install
```

### 5. `client/.env`

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
# Optional, defaults to http://127.0.0.1:8000
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Both `.env` files are git-ignored.

---

## Running the App

### Option A — PowerShell scripts (Windows)

```powershell
.\scripts\run.ps1       # Start backend + frontend in two windows
.\scripts\reindex.ps1   # Rebuild the whole index (uses API_KEY from server/.env)
.\scripts\eval.ps1      # Run the evaluation report
```

### Option B — Makefile

```bash
make install                      # Create the venv and install backend + frontend dependencies
make run                          # Start backend + frontend
make reindex                      # Rebuild the whole index
make eval                         # Run the evaluation report
make lint                         # Type-check and lint the frontend
make claim EMAIL=you@example.com  # Assign pre-v2 uploads to an account
```

> Requires `make` (on Windows use Git Bash or WSL), or use Option A.

### Option C — Manual (two terminals)

```bash
# Terminal 1 — backend (from server/)
uvicorn api.main:app --reload --port 8000

# Terminal 2 — frontend (from client/)
npm run dev
```

Wait for `Application startup complete.` in the backend terminal (the models take a moment to load), then open **http://localhost:3000**.

### Option D — Docker

Create both `.env` files first, then:

```bash
make docker-build   # Build images (first time ~10 min)
make docker-up      # Start containers in the background
make docker-logs    # Stream logs
make docker-down    # Stop and remove containers
```

Without `make`, pass the client env file so the public Clerk key reaches the frontend build:

```bash
docker compose --env-file client/.env build
docker compose --env-file client/.env up -d
```

- Next.js compiles `NEXT_PUBLIC_*` values into the browser bundle, so they're passed as **build args**; `CLERK_SECRET_KEY` is only provided at runtime and never baked into the image.
- The frontend image uses Next.js standalone output; the backend installs **CPU-only PyTorch** to keep the image small.
- Documents, chats, tokens, logs and the vector store are mounted from `server/`, and the embedding models are cached in the `model-cache` volume.
- The frontend waits for the backend's health check (the models load on first start).
- The browser calls the API directly, so `NEXT_PUBLIC_API_URL` must be reachable from the user's machine (default `http://localhost:8000`).

---

## Using the App

1. **Sign up or sign in** — the landing page (`/`) is public; the workspace (`/chat`) requires an account.
2. **Upload documents** — drag files onto the upload box in the sidebar (PDF, DOCX, TXT, CSV, JSON, MD; max 5 MB each). They're indexed straight away and listed under **Documents**.
3. **Ask** — type a question, or click the **mic** and speak. Follow-ups keep the conversation's context.
4. **Watch it work** — the answer card shows each step (searching, drafting, checking against sources), then the verified answer streams in. **Stop** cancels it.
5. **Check the sources** — click a source pill or a passage to open the file with the cited text highlighted (PDFs jump to the page).
6. **Manage documents** — click any file to preview it; delete files you no longer need; **Show all** opens the full, searchable list.
7. **Revisit chats** — every conversation is saved under **Recent chats**; **Show all** lists them by date with search and delete.
8. **Export** — download the current conversation as Word or Excel.

The 7 sample documents in `server/data/raw/` are shared with every user and read-only.

---

## Connect AI Tools (MCP)

The backend ships an MCP server (`server/mcp_server.py`) so AI tools can use your knowledge base directly.

1. In the app, click the **plug icon** next to your name (bottom of the sidebar) → **Connect AI tools**.
2. **Create a token.** It's shown once; only a SHA-256 hash is stored.
3. Copy the ready-made config for **Claude Desktop**, **Claude Code** or **Cursor** and paste it where the dialog says. Claude Desktop example:

```json
{
  "mcpServers": {
    "knowledge-base": {
      "command": "<path>\\server\\venv\\Scripts\\python.exe",
      "args": ["<path>\\server\\mcp_server.py"],
      "env": { "AKA_TOKEN": "aka_pat_...", "AKA_API_URL": "http://127.0.0.1:8000" }
    }
  }
}
```

| Tool | What it does |
|---|---|
| `search_knowledge_base` | Hybrid search with reranking; returns passages with their source |
| `list_documents` | Your documents with size and chunk count |
| `read_document` | Full text of a document (PDF and Word included), in sections |
| `ask_knowledge_base` | A complete fact-checked answer from the app's own pipeline |

A token acts as the user who created it: it sees only that user's documents plus the shared samples. Tokens can be revoked at any time in the same dialog, and can't be used to create more tokens.

---

## API Reference

Every endpoint requires one of:

- `Authorization: Bearer <Clerk session token>` — the web app
- `Authorization: Bearer aka_pat_…` — a personal access token (MCP and other tools)
- `X-API-Key: <API_KEY>` — admin access for local scripts; sees all documents

Interactive docs: **http://localhost:8000/docs**

### Asking

| Method | Path | Description |
|---|---|---|
| `POST` | `/ask/stream` | Ask a question; streams NDJSON events: `status` → `sources` → `token`… → `done` |
| `POST` | `/ask` | Same pipeline, single JSON response (`answer`, `citations`, `passages`, `retrieved_chunks`, `standalone_question`, `latency_ms`) |
| `POST` | `/search` | Hybrid search; returns ranked chunks (`query`, `top_k` 1–10) |
| `POST` | `/transcribe` | Speech to text (multipart `audio`) |

Both ask endpoints accept `{"question": "...", "history": [{"question": "...", "answer": "..."}]}`; the last 3 turns are used to understand follow-ups.

### Documents

| Method | Path | Description |
|---|---|---|
| `POST` | `/upload` | Upload and index a document (signed-in users) |
| `GET` | `/documents` | List the caller's documents plus shared samples |
| `GET` | `/documents/{name}/file` | The original file, for previewing |
| `GET` | `/documents/{name}/text` | Extracted plain text (used by MCP tools) |
| `POST` | `/documents/{name}/locate` | Page numbers of passages in a PDF |
| `DELETE` | `/documents/{name}` | Delete a document and its index entries (samples are read-only) |
| `POST` | `/reindex` | Rebuild the caller's documents (admin key: rebuild everything) |

### Chats, tokens and more

| Method | Path | Description |
|---|---|---|
| `GET` | `/chats` | The caller's saved conversations |
| `GET` / `PUT` / `DELETE` | `/chats/{id}` | Open, save or delete a conversation |
| `GET` / `POST` | `/tokens` | List or create personal access tokens (browser sign-in only) |
| `DELETE` | `/tokens/{id}` | Revoke a token |
| `GET` | `/eval` | Evaluation metrics over the query log |
| `POST` | `/export/docx` · `/export/excel` | Export a conversation |

### Example: streaming answer

```bash
curl -N -X POST http://localhost:8000/ask/stream \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer aka_pat_..." \
  -d '{"question": "How many paid leaves do employees get?"}'
```

```text
{"type": "status", "stage": "searching"}
{"type": "sources", "standalone_question": "...", "citations": ["hr_policy.json"], "passages": [...]}
{"type": "status", "stage": "drafting"}
{"type": "status", "stage": "verifying"}
{"type": "token", "text": "**Employees receive 20 paid leaves "}
{"type": "token", "text": "each year.**"}
{"type": "done", "answer": "**Employees receive 20 paid leaves each year.**", "latency_ms": 2140.3, ...}
```

---

## Evaluation

```bash
cd server
python tools/eval_report.py
```

Saves a chart to `exports/eval_report.png`:

| Metric | Description |
|---|---|
| **Recall@K** | % of answered queries whose cited sources appear among the top-K retrieved chunks |
| **Citation Coverage** | % of answers that cite at least one source |
| **Answer Grounding** | Word overlap between the answer and the retrieved context |
| **Avg Latency (ms)** | End-to-end response time per query |

---

## Project Structure

```
AI Knowledge Assistant/
├── server/                         # FastAPI backend
│   ├── api/
│   │   ├── main.py                 # Endpoints (ask, stream, documents, chats, tokens, …)
│   │   └── auth.py                 # Clerk JWT, access token and admin key checks
│   ├── core/
│   │   ├── rag.py                  # Pipeline as streamed events; follow-up rewriting
│   │   ├── retriever.py            # Hybrid retrieval, filtered by owner
│   │   ├── generator.py            # Groq LLM (normal + streaming) and Whisper
│   │   ├── prompt_builder.py       # Answer, verification and rewrite prompts
│   │   ├── documents.py            # Per-user storage, listing, delete, migration
│   │   ├── ingest.py               # Extract → clean → chunk → index (owner-tagged)
│   │   ├── locate.py               # Find passages in files (PDF page lookup)
│   │   ├── chats.py                # Per-user chat history
│   │   ├── tokens.py               # Personal access tokens (hashed)
│   │   ├── indexer.py · embeddings.py · vector_store.py
│   │   ├── extractor.py · cleaner.py · chunker.py
│   │   ├── redactor.py             # PII redaction
│   │   ├── evaluator.py            # Metrics
│   │   └── export_docx.py · export_excel.py
│   ├── tools/
│   │   ├── claim_uploads.py        # Assign pre-multi-user uploads to an account
│   │   ├── eval_report.py          # Evaluation chart
│   │   └── synth_data.py           # Sample documents
│   ├── mcp_server.py               # MCP server for AI tools
│   ├── data/
│   │   ├── raw/                    # Shared sample documents
│   │   ├── uploads/users/<id>/     # Each user's uploads
│   │   ├── chats/<id>/             # Each user's chat history
│   │   ├── tokens.json             # Access token hashes
│   │   └── processed/chunks.json   # BM25 corpus
│   ├── logs/chat_logs.json         # Audit log
│   ├── vector_db/                  # ChromaDB
│   └── requirements.txt · Dockerfile · .env
│
├── client/                         # Next.js frontend
│   ├── app/
│   │   ├── page.tsx                # Landing page
│   │   ├── chat/                   # Workspace (sign-in required)
│   │   ├── sign-in/ · sign-up/     # Clerk pages
│   │   ├── components/             # ChatApp, Sidebar, MessageList, ChatInput,
│   │   │                           # DocumentList, DocumentViewer, ChatList,
│   │   │                           # ConnectToolsModal, useVoiceRecorder, …
│   │   └── lib/                    # api.ts (REST + streaming), highlight.ts, clerkAppearance.ts
│   ├── proxy.ts                    # Clerk middleware
│   └── package.json · Dockerfile · .env
│
├── diagrams/                       # Rendered HLD diagrams
├── scripts/                        # run.ps1 · reindex.ps1 · eval.ps1
├── HLD_Diagrams.md
├── docker-compose.yml · Makefile
└── README.md
```

---

## Security

- **Sign-in everywhere** — the workspace requires a Clerk session, and the API verifies each Clerk JWT's signature, expiry and issuing origin.
- **Per-user isolation** — documents, chunks and vectors carry an owner tag; search, listing, preview, delete, chats and tokens are all limited to the caller (plus read-only shared samples).
- **Personal access tokens** — random 32-byte secrets, stored only as SHA-256 hashes, revocable, and unable to manage other tokens.
- **No secrets in the browser** — the admin `API_KEY` is server-side only; the app authenticates with short-lived Clerk tokens.
- **PII redaction** — emails, phone numbers, 12-digit IDs and card numbers are masked, including while answers stream.
- **Grounding** — strict prompts plus a verification pass keep answers to what the sources support.
- **CORS** — restricted to configured origins (`CORS_ORIGINS`).
- **Path safety** — file names with folder components are rejected for uploads, previews and deletes.

---

## Migrating from the single-user version

Files uploaded before per-user storage existed are tagged `unassigned` and hidden from everyone. Assign them to an account (after signing in once):

```bash
cd server
python -m tools.claim_uploads you@example.com      # or a Clerk user id: user_...
```

The files move to that user's folder and their index entries are re-tagged; nothing is re-embedded.

---

## Ethical AI

- Answers are grounded strictly in the user's documents, and the assistant says when it can't find an answer.
- Every answer lists its sources, which open with the exact passages highlighted.
- Personal information is redacted automatically.
- Each query is logged with the user, question, answer, sources and latency for auditing.
- Users are reminded to verify critical information and avoid uploading confidential personal data.
