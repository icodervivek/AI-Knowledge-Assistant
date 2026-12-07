"""
MCP server for the AI Knowledge Assistant.

Lets MCP clients (Claude Desktop, Claude Code, Cursor, ...) search and read
your documents. It calls the backend API with a personal access token, so it
sees exactly what you see in the web app: your own documents plus the shared
samples, never other users' files.

Create a token in the web app (sidebar → Connect AI tools), then configure
your client to run this file with:
    AKA_TOKEN    your personal access token (aka_pat_...)
    AKA_API_URL  the backend URL (default http://127.0.0.1:8000)
"""
import logging
import os
import sys
from urllib.parse import quote

import httpx
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

# Keep per-request HTTP logs out of the client's MCP log
logging.getLogger("httpx").setLevel(logging.WARNING)

API_URL = os.getenv("AKA_API_URL", "http://127.0.0.1:8000").rstrip("/")
TOKEN = os.getenv("AKA_TOKEN", "")

server = MCPServer(
    name="knowledge-base",
    title="AI Knowledge Assistant",
    instructions=(
        "Search and read the user's private knowledge base (their uploaded documents plus shared "
        "company samples). Use search_knowledge_base first to find relevant passages, then "
        "read_document for full context. Cite document names when you use their content."
    ),
)


def _request(method, path, **kwargs):
    if not TOKEN:
        raise ToolError("AKA_TOKEN isn't set. Create a token in the web app and add it to this server's config.")
    try:
        response = httpx.request(
            method,
            f"{API_URL}{path}",
            headers={"Authorization": f"Bearer {TOKEN}"},
            timeout=180,
            **kwargs,
        )
    except httpx.HTTPError:
        raise ToolError(f"Can't reach the knowledge base at {API_URL}. Is the backend running?")

    if response.status_code == 401:
        raise ToolError("The access token was rejected. It may have been revoked; create a new one in the web app.")
    if response.status_code >= 400:
        try:
            detail = response.json().get("detail")
        except ValueError:
            detail = None
        raise ToolError(detail or f"The knowledge base returned an error ({response.status_code}).")
    return response.json()


@server.tool()
def search_knowledge_base(query: str, max_results: int = 5) -> str:
    """
    Find the passages most relevant to a question, using hybrid search
    (meaning + keywords) with reranking. Returns each passage with its source
    document. max_results is between 1 and 10.
    """
    data = _request("POST", "/search", json={"query": query, "top_k": max_results})
    results = data.get("results", [])
    if not results:
        return f'No relevant passages found for "{query}".'

    parts = [f'{len(results)} passages for "{query}":']
    for i, result in enumerate(results, 1):
        parts.append(f"\n[{i}] Source: {result['source']}\n{result['text']}")
    return "\n".join(parts)


@server.tool()
def list_documents() -> str:
    """List the documents in the knowledge base, with size and how many searchable chunks each has."""
    documents = _request("GET", "/documents").get("documents", [])
    if not documents:
        return "The knowledge base is empty."

    lines = [f"{len(documents)} documents:"]
    for doc in documents:
        kind = "shared sample" if doc["origin"] == "sample" else "uploaded"
        size_kb = max(1, round(doc["size_bytes"] / 1024))
        indexed = f"{doc['chunks']} chunks" if doc["chunks"] else "not indexed"
        lines.append(f"- {doc['name']} ({kind}, {size_kb} KB, {indexed}, updated {doc['uploaded_at'][:10]})")
    return "\n".join(lines)


@server.tool()
def read_document(name: str, offset: int = 0, max_chars: int = 12000) -> str:
    """
    Read a document's text. Long documents come back in sections: pass the
    offset from the previous response to continue. Use list_documents for exact names.
    """
    text = _request("GET", f"/documents/{quote(name, safe='')}/text").get("text", "")
    offset = max(0, offset)
    max_chars = max(1000, min(max_chars, 50000))
    section = text[offset:offset + max_chars]

    header = f"{name}: characters {offset}-{offset + len(section)} of {len(text)}"
    if offset + max_chars < len(text):
        header += f" (continue with offset={offset + max_chars})"
    return f"{header}\n\n{section}"


@server.tool()
def ask_knowledge_base(question: str) -> str:
    """
    Get a complete, fact-checked answer from the assistant's own RAG pipeline,
    with the source documents it used. Slower than searching; prefer
    search_knowledge_base when you want to reason over passages yourself.
    """
    data = _request("POST", "/ask", json={"question": question})
    sources = ", ".join(data.get("citations") or []) or "none"
    return f"{data.get('answer', '')}\n\nSources: {sources}"


if __name__ == "__main__":
    if not TOKEN:
        print("Warning: AKA_TOKEN is not set; every tool call will fail.", file=sys.stderr)
    server.run()
