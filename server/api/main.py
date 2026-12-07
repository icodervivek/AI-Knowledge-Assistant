from dotenv import load_dotenv
load_dotenv()
import os
from fastapi import FastAPI
from fastapi import UploadFile
from fastapi import File
from fastapi import HTTPException
from fastapi import Depends, Request
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from core.export_docx import export_to_docx
from core.export_excel import export_to_excel

import json
import sys
import traceback

from core.ingest import process_document
from core.rag import ask_question, answer_events
from core.documents import visible_owners, ensure_owner_tags
from api.auth import require_auth, require_browser_user

app = FastAPI()

# Tag chunks indexed before per-user storage existed
ensure_owner_tags()


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000"
        ).split(",")
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SearchRequest(BaseModel):
    query: str
    top_k: int = 5

class HistoryTurn(BaseModel):
    question: str
    answer: str

class AskRequest(BaseModel):
    question: str
    # Recent turns, oldest first, used to understand follow-up questions
    history: list[HistoryTurn] = []

class ChatMessage(BaseModel):
    question: str
    answer: str
    citations: list[str]

class ExportRequest(BaseModel):
    messages: list[ChatMessage]

def to_dict(model):
    if hasattr(model, "model_dump"):
        return model.model_dump()

    return model.dict()


@app.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    identity: dict = Depends(require_auth)
):

    if identity["via"] != "clerk":
        raise HTTPException(
            status_code=400,
            detail="Uploads must come from a signed-in user."
        )

    try:

        result = await process_document(file, identity["user_id"])
        return result

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e)
        )

    except Exception as e:

        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail=str(e) or e.__class__.__name__
        )
        
        
@app.get("/documents")
def get_documents(identity: dict = Depends(require_auth)):
    from core.documents import list_documents

    return {"documents": list_documents(identity)}


MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".json": "application/json; charset=utf-8",
}


@app.get("/documents/{filename}/file")
def get_document_file(filename: str, identity: dict = Depends(require_auth)):
    """The original file, for previewing in the app."""
    from core.documents import find_document

    path = find_document(identity, filename)
    if path is None:
        raise HTTPException(status_code=404, detail="Document not found")

    return FileResponse(
        path,
        media_type=MEDIA_TYPES.get(os.path.splitext(path)[1].lower(), "application/octet-stream"),
        filename=filename,
        content_disposition_type="inline"
    )


class LocateRequest(BaseModel):
    passages: list[str]


@app.post("/documents/{filename}/locate")
def locate_passages(filename: str, request: LocateRequest, identity: dict = Depends(require_auth)):
    """Page number of each passage in a PDF, so the viewer can jump to it."""
    from core.documents import find_document
    from core.locate import pdf_pages_for

    path = find_document(identity, filename)
    if path is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if not path.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Page lookup is only available for PDFs")

    return {"pages": pdf_pages_for(path, request.passages[:20])}


@app.get("/documents/{filename}/text")
def get_document_text(filename: str, identity: dict = Depends(require_auth)):
    """A document's extracted text, for AI tools that can't read PDFs or Word files."""
    from core.documents import find_document
    from core.extractor import extract_text_from_bytes

    path = find_document(identity, filename)
    if path is None:
        raise HTTPException(status_code=404, detail="Document not found")

    with open(path, "rb") as f:
        text = extract_text_from_bytes(f.read(), filename)
    return {"name": filename, "text": text}


class CreateTokenRequest(BaseModel):
    name: str = ""


@app.get("/tokens")
def get_tokens(request: Request, identity: dict = Depends(require_browser_user)):
    from core.tokens import list_tokens

    return {
        "tokens": list_tokens(identity["user_id"]),
        # How MCP clients on this machine can launch the server
        "mcp": {
            "command": sys.executable,
            "script": os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "mcp_server.py")),
            "api_url": str(request.base_url).rstrip("/"),
        },
    }


@app.post("/tokens")
def post_token(request: CreateTokenRequest, identity: dict = Depends(require_browser_user)):
    from core.tokens import create_token, MAX_TOKENS_PER_USER

    created = create_token(identity["user_id"], request.name)
    if created is None:
        raise HTTPException(
            status_code=400,
            detail=f"You can have up to {MAX_TOKENS_PER_USER} tokens. Revoke one first."
        )
    record, token = created
    return {"token": token, "record": record}


@app.delete("/tokens/{token_id}")
def delete_token(token_id: str, identity: dict = Depends(require_browser_user)):
    from core.tokens import revoke_token

    if not revoke_token(identity["user_id"], token_id):
        raise HTTPException(status_code=404, detail="Token not found")
    return {"message": "Token revoked", "id": token_id}


class SaveChatRequest(BaseModel):
    title: str = ""
    # Messages as the client stores them (question, answer, citations, passages...)
    messages: list[dict]


@app.get("/chats")
def get_chats(identity: dict = Depends(require_auth)):
    from core.chats import list_chats

    return {"chats": list_chats(identity["user_id"])}


@app.get("/chats/{chat_id}")
def get_chat_by_id(chat_id: str, identity: dict = Depends(require_auth)):
    from core.chats import get_chat

    chat = get_chat(identity["user_id"], chat_id)
    if chat is None:
        raise HTTPException(status_code=404, detail="Chat not found")
    return chat


@app.put("/chats/{chat_id}")
def put_chat(chat_id: str, request: SaveChatRequest, identity: dict = Depends(require_auth)):
    from core.chats import save_chat

    chat = save_chat(identity["user_id"], chat_id, request.title, request.messages)
    if chat is None:
        raise HTTPException(status_code=400, detail="Invalid chat id")
    return {"id": chat["id"], "title": chat["title"], "updated_at": chat["updated_at"]}


@app.delete("/chats/{chat_id}")
def remove_chat(chat_id: str, identity: dict = Depends(require_auth)):
    from core.chats import delete_chat

    if not delete_chat(identity["user_id"], chat_id):
        raise HTTPException(status_code=404, detail="Chat not found")
    return {"message": "Chat deleted", "id": chat_id}


MAX_AUDIO_SIZE = 15 * 1024 * 1024


@app.post("/transcribe", dependencies=[Depends(require_auth)])
def transcribe(audio: UploadFile = File(...)):
    """Turn a recorded voice question into text."""
    from core.generator import transcribe_audio

    data = audio.file.read()
    if not data:
        raise HTTPException(status_code=400, detail="No audio was recorded.")
    if len(data) > MAX_AUDIO_SIZE:
        raise HTTPException(status_code=400, detail="Recording is too long. Keep it under a few minutes.")

    try:
        text = transcribe_audio(data, audio.filename or "question.webm")
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=502, detail="Couldn't transcribe the recording. Try again.")

    return {"text": text}


@app.delete("/documents/{filename}")
def remove_document(filename: str, identity: dict = Depends(require_auth)):
    from core.documents import delete_document

    result = delete_document(identity, filename)
    if result == "forbidden":
        raise HTTPException(status_code=403, detail="Sample documents are shared and can't be deleted.")
    if result == "not_found":
        raise HTTPException(status_code=404, detail="Document not found")

    return {"message": "Document deleted", "name": filename}


@app.post("/reindex")
def reindex(identity: dict = Depends(require_auth)):
    """
    Rebuild the index from the files on disk. With the API key this rebuilds
    everything; a signed-in user only rebuilds their own documents.
    """
    from core.ingest import ingest_from_path, clear_owner_chunks
    from core.documents import owner_folders, iter_files, SHARED

    is_admin = identity["via"] == "api_key"
    clear_owner_chunks(None if is_admin else identity["user_id"])

    total_files = 0
    total_chunks = 0

    for folder, owner, _ in owner_folders(identity):
        # Users can't rebuild the shared samples
        if owner == SHARED and not is_admin:
            continue
        for _, path in iter_files(folder):
            total_chunks += ingest_from_path(path, owner)
            total_files += 1

    return {
        "message": "Re-index complete",
        "files_indexed": total_files,
        "chunks_indexed": total_chunks
    }
    
@app.get("/eval", dependencies=[Depends(require_auth)])
async def evaluate():
    from core.evaluator import compute_metrics
    return compute_metrics()

@app.post("/search")
def search(
    request: SearchRequest,
    identity: dict = Depends(require_auth)
):
    from core.retriever import search_documents

    results = search_documents(
        request.query,
        owners=visible_owners(identity),
        top_k=max(1, min(request.top_k, 10))
    )
    
    return {
        "query": request.query,
        "results": results
    }


def _history(request):
    return [to_dict(turn) for turn in request.history]


# Plain def (not async) so the slow model and LLM calls run in a worker
# thread instead of blocking every other request
@app.post("/ask")
def ask(request: AskRequest, identity: dict = Depends(require_auth)):
    result = ask_question(
        request.question,
        history=_history(request),
        owners=visible_owners(identity),
        user_id=identity["user_id"]
    )
    
    return result


@app.post("/ask/stream")
def ask_stream(request: AskRequest, identity: dict = Depends(require_auth)):
    """Same as /ask, streamed as newline-delimited JSON events."""

    def events():
        try:
            for event in answer_events(
                request.question,
                history=_history(request),
                owners=visible_owners(identity),
                user_id=identity["user_id"]
            ):
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except Exception:
            traceback.print_exc()
            yield json.dumps({
                "type": "error",
                "detail": "The server hit an error while answering. Check the backend logs."
            }) + "\n"

    return StreamingResponse(
        events(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


@app.post("/export/docx", dependencies=[Depends(require_auth)])
async def export_docx(request: ExportRequest):
    if not request.messages:
        raise HTTPException(
            status_code=400,
            detail="No chat messages available to export."
        )

    output_path = export_to_docx(
        [to_dict(message) for message in request.messages]
    )
    
    return FileResponse(
        output_path,
        media_type=
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        filename="response.docx"
    )
    
    
@app.post("/export/excel", dependencies=[Depends(require_auth)])
async def export_excel(request: ExportRequest):
    if not request.messages:
        raise HTTPException(
            status_code=400,
            detail="No chat messages available to export."
        )

    output_path = export_to_excel(
        [to_dict(message) for message in request.messages]
    )
        
        
    return FileResponse(
        output_path,  
        media_type=
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename="response.xlsx"
    )


