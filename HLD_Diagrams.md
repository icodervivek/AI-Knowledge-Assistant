# AI Knowledge Assistant — High Level Design Diagrams

> All diagrams use [Mermaid](https://mermaid.js.org/) syntax.
> Render in GitHub, VS Code (Markdown Preview Mermaid Support), or [mermaid.live](https://mermaid.live).
> Rendered PNGs live in [`diagrams/`](diagrams).

| # | Diagram | # | Diagram |
|---|---|---|---|
| 1 | [Overall System Architecture](#1-overall-system-architecture) | 8 | [Re-index Flow](#8-re-index-flow) |
| 2 | [Document Ingestion Flow](#2-document-ingestion-flow) | 9 | [Evaluation Pipeline](#9-evaluation-pipeline) |
| 3 | [Streaming RAG Query & Answer Flow](#3-streaming-rag-query--answer-flow) | 10 | [Data & Storage Layer](#10-data--storage-layer) |
| 4 | [Hybrid Retrieval Pipeline](#4-hybrid-retrieval-pipeline-4-stages) | 11 | [Document Preview & Source Highlighting](#11-document-preview--source-highlighting) |
| 5 | [Frontend Component Architecture](#5-frontend-component-architecture) | 12 | [Chat History](#12-chat-history) |
| 6 | [Export Flow](#6-export-flow) | 13 | [Voice Input](#13-voice-input) |
| 7 | [Security Architecture](#7-security-architecture) | 14 | [MCP Integration & Access Tokens](#14-mcp-integration--access-tokens) |

---

## 1. Overall System Architecture

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph TD
    subgraph Clients["Clients"]
        UI["Next.js 16 App<br/>port 3000<br/>Landing · Sign-in · Workspace"]
        TOOLS["AI tools<br/>Claude Desktop · Claude Code · Cursor"]
        MCP["mcp_server.py<br/>(stdio, local)"]
    end

    CLERK["Clerk<br/>Sign-in &amp; session JWTs"]

    subgraph Backend["FastAPI Backend (port 8000)"]
        AUTH["require_auth<br/>Clerk JWT · access token · admin key"]
        API["API<br/>ask · ask/stream · search · transcribe<br/>documents · chats · tokens · export · eval"]
        RAG["RAG pipeline<br/>core/rag.py (event stream)"]
        RET["Hybrid retriever<br/>core/retriever.py"]
        DOCS["Documents &amp; ownership<br/>core/documents.py · ingest.py"]
        LOC["Passage locator<br/>core/locate.py"]
        CHATS["Chat history<br/>core/chats.py"]
        TOK["Access tokens<br/>core/tokens.py"]
        RED["PII redactor"]
        EXP["DOCX / Excel export"]
        EVAL["Evaluator"]
    end

    subgraph Storage["Persistent Storage"]
        CHROMA["ChromaDB<br/>vectors + owner tag"]
        CHUNKS["chunks.json<br/>BM25 corpus + owner tag"]
        FILES["data/raw (shared)<br/>data/uploads/users/{id}"]
        CHATDB["data/chats/{id}"]
        TOKDB["data/tokens.json<br/>(SHA-256 hashes)"]
        LOGS["logs/chat_logs.json"]
    end

    subgraph External["Models &amp; Services"]
        GROQ["Groq Cloud<br/>gpt-oss-120b · whisper-large-v3-turbo"]
        EMBED["all-MiniLM-L6-v2"]
        RERANK["ms-marco-MiniLM-L-6-v2"]
    end

    UI -- "sign in" --> CLERK
    UI -- "Bearer Clerk JWT" --> AUTH
    TOOLS --> MCP
    MCP -- "Bearer aka_pat_…" --> AUTH
    AUTH --> API
    API --> RAG & DOCS & LOC & CHATS & TOK & EXP & EVAL
    RAG --> RET & RED & GROQ
    RAG --> LOGS
    RET --> CHROMA & CHUNKS & EMBED & RERANK
    DOCS --> FILES & CHROMA & CHUNKS
    LOC --> FILES
    CHATS --> CHATDB
    TOK --> TOKDB
    API -- "transcribe" --> GROQ
    EVAL --> LOGS

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class UI,TOOLS,MCP client
    class CLERK,GROQ,EMBED,RERANK ext
    class AUTH sec
    class API api
    class RAG,RET,DOCS,LOC,CHATS,TOK,RED,EXP,EVAL core
    class CHROMA,CHUNKS,FILES,CHATDB,TOKDB,LOGS store
```

---

## 2. Document Ingestion Flow

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant FE as Next.js (Sidebar)
    end
    box rgba(238,242,255,0.75) Backend
        participant API as FastAPI /upload
        participant ING as ingest.py
        participant EXT as extractor + cleaner + chunker
    end
    box rgba(236,253,245,0.75) Storage
        participant FS as chunks.json
        participant VEC as ChromaDB
    end

    User->>FE: Drop files on the upload box
    loop each file
        FE->>API: POST /upload (multipart) + Bearer Clerk JWT
        API->>API: Verify JWT → user id (uploads need a signed-in user)
        API->>ING: process_document(file, owner=user id)
        ING->>ING: Validate extension, file name and size (≤ 5 MB)
        ING->>ING: Save to data/uploads/users/{id}/
        ING->>EXT: extract → clean → chunk (500 chars, 100 overlap)
        EXT-->>ING: chunks[]
        ING->>ING: chunk_id = {owner}/{file}_{n}, owner tag, metadata
        ING->>FS: Remove this owner's old chunks for the file, append new
        ING->>VEC: Delete old vectors (source + owner), embed + add new
        API-->>FE: { metadata, total_chunks }
        FE->>API: GET /documents (refresh list)
        FE-->>User: File listed with chunk count
    end
```

---

## 3. Streaming RAG Query & Answer Flow

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant FE as Next.js (ChatApp)
    end
    box rgba(238,242,255,0.75) Backend
        participant API as POST /ask/stream
        participant RAG as rag.answer_events()
        participant RET as retriever.py
        participant RED as redactor.py
    end
    box rgba(255,251,235,0.85) External services
        participant LLM as Groq gpt-oss-120b
    end
    box rgba(236,253,245,0.75) Storage
        participant LOG as chat_logs.json
    end

    User->>FE: Ask (typed or voice)
    FE->>API: { question, history: last 3 turns } + Bearer token
    API->>RAG: owners = [shared, user id]

    opt history present
        RAG-->>FE: status: rewriting
        RAG->>LLM: Rewrite follow-up as a standalone question
        LLM-->>RAG: standalone question
    end

    RAG-->>FE: status: searching
    RAG->>RET: search_documents(question, owners)
    RET-->>RAG: top-5 passages
    RAG-->>FE: sources { citations, passages[{source, text}], standalone_question }

    RAG-->>FE: status: drafting
    RAG->>LLM: Grounded prompt → draft answer
    RAG-->>FE: status: verifying
    RAG->>LLM: Verification prompt (stream=True)
    loop each streamed piece
        LLM-->>RAG: text
        RAG->>RED: redact text up to a safe boundary
        RAG-->>FE: token { text }
    end
    RAG->>RED: redact full answer
    RAG->>LOG: user, question, rewritten question, answer, sources, latency
    RAG-->>FE: done { answer, citations, passages, latency_ms }
    FE->>FE: Save chat (PUT /chats/{id})
    FE-->>User: Verified answer with clickable sources
```

---

## 4. Hybrid Retrieval Pipeline (4 Stages)

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph TD
    Q["Standalone question<br/>+ caller's owners [shared, user id]"]

    Q --> S1A & S1B

    subgraph S1A["Stage 1A — Vector search"]
        EMB["Embed query<br/>all-MiniLM-L6-v2"] --> VQ["ChromaDB query, top-20<br/>where owner in owners"] --> VF["Distance ≤ 1.35"]
    end

    subgraph S1B["Stage 1B — BM25 keyword search"]
        LOAD["Load chunks.json<br/>keep owner in owners"] --> BM["BM25Okapi, top-20"]
    end

    subgraph S1C["Stage 1C — RRF fusion"]
        RRF["score = Σ 1 / (60 + rank)<br/>deduplicate, sort"]
    end

    subgraph S2["Stage 2 — Cross-encoder rerank"]
        CE["ms-marco-MiniLM-L-6-v2<br/>score (query, chunk) pairs"] --> TOP["Top-5 passages"]
    end

    VF --> RRF
    BM --> RRF
    RRF -- "≤ 20 candidates" --> CE

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class Q api
    class EMB,VF,BM,RRF core
    class VQ,LOAD store
    class CE ext
    class TOP ok
```

---

## 5. Frontend Component Architecture

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph TD
    subgraph App["client/app"]
        LAYOUT["layout.tsx<br/>ClerkProvider · fonts"]
        PROXY["proxy.ts<br/>clerkMiddleware"]
        LANDING["page.tsx<br/>Landing page (public)"]
        AUTHP["sign-in / sign-up<br/>AuthShell + Clerk forms"]
        CHATPAGE["chat/layout.tsx (auth guard)<br/>chat/page.tsx (client-only)"]
    end

    subgraph Workspace["components/ChatApp.tsx — state &amp; handlers"]
        SIDEBAR["Sidebar"]
        HEADER["ChatHeader<br/>title · server status · new chat"]
        MSGS["MessageList<br/>steps · streamed markdown · sources"]
        INPUT["ChatInput<br/>text · mic · stop"]
        VIEWER["DocumentViewer<br/>preview + highlighted passages"]
    end

    subgraph SidebarParts["Sidebar"]
        UPLOAD["Upload drop zone"]
        CHATLIST["ChatList<br/>recent 5 + All chats modal"]
        DOCLIST["DocumentList<br/>recent 5 + All documents modal"]
        ACCOUNT["Account row<br/>UserButton · Connect AI tools"]
        CONNECT["ConnectToolsModal<br/>tokens + MCP config"]
    end

    subgraph Lib["lib/"]
        API["api.ts<br/>Axios + fetch stream (NDJSON)<br/>Clerk token per request"]
        HL["highlight.ts<br/>passage matching"]
        VOICE["useVoiceRecorder<br/>MediaRecorder + level meter"]
    end

    LAYOUT --> LANDING & AUTHP & CHATPAGE
    CHATPAGE --> Workspace
    SIDEBAR --> UPLOAD & CHATLIST & DOCLIST & ACCOUNT
    ACCOUNT --> CONNECT
    INPUT --> VOICE
    VIEWER --> HL
    Workspace -.-> API

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class LAYOUT,PROXY,LANDING,AUTHP,CHATPAGE client
    class SIDEBAR,HEADER,MSGS,INPUT,VIEWER api
    class UPLOAD,CHATLIST,DOCLIST,ACCOUNT,CONNECT core
    class API,HL,VOICE ext
```

---

## 6. Export Flow

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant FE as Next.js (Sidebar)
    end
    box rgba(238,242,255,0.75) Backend
        participant API as FastAPI
        participant EXP as export_docx.py / export_excel.py
    end

    User->>FE: Click "Word" or "Excel"
    FE->>FE: Take finished messages (question, answer, citations)
    FE->>API: POST /export/docx or /export/excel + Bearer token
    API->>EXP: Build document
    EXP-->>API: file path
    API-->>FE: FileResponse (blob)
    FE-->>User: Downloads conversation.docx / conversation.xlsx
```

---

## 7. Security Architecture

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph TD
    REQ["Incoming request"] --> BEARER{"Authorization: Bearer?"}

    BEARER -- "aka_pat_…" --> PAT{"SHA-256 hash in tokens.json?"}
    PAT -- "no" --> R401A["401 Invalid or revoked token"]
    PAT -- "yes" --> IDT["identity: user id, via token"]

    BEARER -- "other" --> JWT{"Clerk JWT valid?<br/>RS256 via JWKS · exp · azp"}
    JWT -- "no" --> R401B["401"]
    JWT -- "yes" --> IDC["identity: user id, via clerk"]

    BEARER -- "absent" --> KEY{"X-API-Key matches API_KEY?"}
    KEY -- "no" --> R401C["401 Sign in required"]
    KEY -- "yes" --> IDA["identity: admin, via api_key"]

    IDT & IDC & IDA --> SCOPE["visible_owners()<br/>user: [shared, user id] · admin: all"]
    SCOPE --> HANDLER["Handler<br/>search · documents · chats · ask"]
    IDC --> TOKMGMT["/tokens — browser sessions only"]

    HANDLER --> GUARD["Grounded prompt + verification pass"]
    GUARD --> PII["PII redaction<br/>(streaming-safe boundary)"]
    PII --> LOG["Audit log with user id"]
    PII --> RESP["Response / stream"]

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class REQ client
    class BEARER,PAT,JWT,KEY,HANDLER api
    class R401A,R401B,R401C,TOKMGMT sec
    class IDT,IDC,IDA,RESP ok
    class SCOPE,GUARD,PII core
    class LOG store
```

---

## 8. Re-index Flow

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor Caller
    box rgba(238,242,255,0.75) Backend
        participant API as POST /reindex
        participant ING as ingest.py
    end
    box rgba(236,253,245,0.75) Storage
        participant STORE as chunks.json + ChromaDB
    end

    alt Signed-in user (Rebuild index button)
        Caller->>API: Bearer token
        API->>STORE: clear_owner_chunks(user id)
        loop files in data/uploads/users/{id}/
            API->>ING: ingest_from_path(file, owner=user id)
            ING->>STORE: chunks + vectors
        end
    else Admin (scripts/reindex.ps1)
        Caller->>API: X-API-Key
        API->>STORE: clear everything
        loop data/raw → shared, data/uploads → unassigned, users/{id} → id
            API->>ING: ingest_from_path(file, owner)
            ING->>STORE: chunks + vectors
        end
    end
    API-->>Caller: { files_indexed, chunks_indexed }
```

---

## 9. Evaluation Pipeline

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph TD
    TRIGGER["python tools/eval_report.py<br/>or GET /eval"] --> LOAD["Load logs/chat_logs.json"]
    LOAD --> M1["Recall@K<br/>cited sources found in retrieved chunk ids"]
    LOAD --> M2["Citation Coverage<br/>% answers with ≥ 1 source"]
    LOAD --> M3["Answer Grounding<br/>answer words found in passages"]
    LOAD --> M4["Avg Latency (ms)"]
    M1 & M2 & M3 & M4 --> JSON["JSON metrics"]
    M1 & M2 & M3 & M4 --> CHART["exports/eval_report.png"]

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class TRIGGER client
    class LOAD store
    class M1,M2,M3,M4 core
    class JSON,CHART ok
```

---

## 10. Data & Storage Layer

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
graph LR
    subgraph Files["Documents"]
        RAW["data/raw/<br/>shared samples (owner: shared)"]
        USERS["data/uploads/users/{id}/<br/>owner: user id"]
        LEGACY["data/uploads/*<br/>owner: unassigned"]
    end

    subgraph Index["Index"]
        CHUNKS["data/processed/chunks.json<br/>{ chunk_id, text, source, owner, metadata }"]
        CHROMA["vector_db/ (ChromaDB)<br/>384-dim vectors · metadata: source, owner"]
    end

    subgraph UserData["Per-user data"]
        CHATS["data/chats/{id}/{chat}.json"]
        TOKENS["data/tokens.json<br/>{ id, user_id, name, hash, hint }"]
    end

    subgraph Out["Logs &amp; exports"]
        LOGS["logs/chat_logs.json"]
        EXPORTS["exports/"]
    end

    RAW & USERS & LEGACY -- "extract → clean → chunk" --> CHUNKS
    CHUNKS -- "embed + add" --> CHROMA
    LEGACY -. "tools/claim_uploads.py" .-> USERS
    CHROMA & CHUNKS -- "owner-filtered search" --> QA["Query time"]
    QA --> LOGS
    QA --> CHATS
    QA --> EXPORTS

    classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef api fill:#EEF2FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
    classDef core fill:#F5F3FF,stroke:#7C3AED,stroke-width:1.5px,color:#2E1065
    classDef store fill:#ECFDF5,stroke:#059669,stroke-width:1.5px,color:#064E3B
    classDef ext fill:#FFFBEB,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef sec fill:#FEF2F2,stroke:#DC2626,stroke-width:1.5px,color:#7F1D1D
    classDef ok fill:#DCFCE7,stroke:#16A34A,stroke-width:2px,color:#14532D
    class RAW,USERS,LEGACY store
    class CHUNKS,CHROMA api
    class CHATS,TOKENS core
    class LOGS,EXPORTS ext
    class QA ok
```

---

## 11. Document Preview & Source Highlighting

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant MSG as MessageList (sources)
        participant V as DocumentViewer
        participant HL as highlight.ts
    end
    box rgba(238,242,255,0.75) Backend
        participant API as FastAPI
    end

    User->>MSG: Click a source pill or passage
    MSG->>V: open(file, passages from that file, focus)
    V->>API: GET /documents/{name}/file (Bearer)
    API-->>V: original file (owner-checked)

    alt PDF
        V->>API: POST /documents/{name}/locate { passages }
        API-->>V: pages [2, 105, …] (pypdf, cached)
        V-->>User: Browser PDF viewer opened at page N + passage panel
    else DOCX · MD · JSON · CSV · TXT
        V->>V: Render (docx-preview / markdown / table / code view)
        V->>HL: highlightPassages(DOM, passages)
        HL->>HL: Normalise to letters + digits, exact match or 40-char fragments
        HL-->>V: highlight marks per passage
        V-->>User: Highlights, and clicking a passage scrolls to it
    end
```

---

## 12. Chat History

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant APP as ChatApp
    end
    box rgba(238,242,255,0.75) Backend
        participant API as FastAPI /chats
    end
    box rgba(236,253,245,0.75) Storage
        participant FS as data/chats/{user}/
    end

    APP->>API: GET /chats (on sign-in)
    API->>FS: list user's chats
    API-->>APP: [{ id, title, updated_at, message_count, preview }]
    APP->>API: GET /chats/{current id} (id kept in localStorage)
    API-->>APP: messages

    User->>APP: Ask a question
    APP->>APP: Answer finishes
    APP->>API: PUT /chats/{id} { title, messages }
    API->>FS: write {id}.json
    APP-->>User: Chat moves to top of Recent chats

    User->>APP: Delete a chat (confirm)
    APP->>API: DELETE /chats/{id}
    API->>FS: remove file
```

---

## 13. Voice Input

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant IN as ChatInput
        participant REC as useVoiceRecorder
    end
    box rgba(238,242,255,0.75) Backend
        participant API as POST /transcribe
    end
    box rgba(255,251,235,0.85) External services
        participant W as Groq whisper-large-v3-turbo
    end

    User->>IN: Click mic
    IN->>REC: start()
    REC->>REC: getUserMedia · MediaRecorder (webm/opus or mp4)<br/>AnalyserNode → live waveform · 2-minute limit
    User->>IN: Click ✓ (or ✕ to cancel)
    REC-->>IN: audio blob
    IN->>API: multipart audio + Bearer token
    API->>W: transcribe
    W-->>API: text
    API-->>IN: { text }
    IN-->>User: Text placed in the input to review before sending
```

---

## 14. MCP Integration & Access Tokens

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontSize": "15px", "primaryColor": "#EEF2FF", "primaryBorderColor": "#6366F1", "primaryTextColor": "#1E1B4B", "lineColor": "#64748B", "secondaryColor": "#F0F9FF", "tertiaryColor": "#F8FAFC", "clusterBkg": "#F8FAFC", "clusterBorder": "#CBD5E1", "edgeLabelBackground": "#FFFFFF", "actorBkg": "#EEF2FF", "actorBorder": "#6366F1", "actorTextColor": "#1E1B4B", "actorLineColor": "#94A3B8", "signalColor": "#334155", "signalTextColor": "#0F172A", "labelBoxBkgColor": "#EEF2FF", "labelBoxBorderColor": "#6366F1", "labelTextColor": "#1E1B4B", "loopTextColor": "#4338CA", "noteBkgColor": "#FEF9C3", "noteBorderColor": "#EAB308", "noteTextColor": "#713F12", "activationBkgColor": "#E0E7FF", "activationBorderColor": "#6366F1", "taskBkgColor": "#A5B4FC", "taskBorderColor": "#4F46E5", "taskTextColor": "#1E1B4B", "doneTaskBkgColor": "#A5B4FC", "doneTaskBorderColor": "#4F46E5", "taskTextDarkColor": "#1E1B4B", "taskTextOutsideColor": "#1E293B", "sectionBkgColor": "#EEF2FF", "altSectionBkgColor": "#FFFFFF", "sectionBkgColor2": "#EEF2FF", "gridColor": "#E2E8F0", "todayLineColor": "#DC2626"}}}%%
sequenceDiagram
    actor User
    box rgba(224,242,254,0.55) Client
        participant APP as Connect AI tools (app)
    end
    box rgba(238,242,255,0.75) Backend
        participant API as FastAPI
    end
    box rgba(254,243,199,0.6) AI tools
        participant TOOL as Claude Desktop / Cursor
        participant MCP as mcp_server.py
    end

    User->>APP: Create token
    APP->>API: POST /tokens (browser Clerk session only)
    API->>API: aka_pat_ + 32 random bytes · store SHA-256 hash
    API-->>APP: token (shown once) + launch command
    User->>TOOL: Paste config (AKA_TOKEN, AKA_API_URL)

    TOOL->>MCP: start over stdio
    TOOL->>MCP: search_knowledge_base("leave policy")
    MCP->>API: POST /search + Bearer aka_pat_…
    API->>API: hash lookup → user id → owners [shared, user id]
    API-->>MCP: passages + sources
    MCP-->>TOOL: formatted passages
    Note over TOOL,API: Also list_documents → GET /documents,<br/>read_document → GET /documents/{name}/text,<br/>ask_knowledge_base → POST /ask

    User->>APP: Revoke token
    APP->>API: DELETE /tokens/{id}
    API-->>MCP: later calls → 401
```
