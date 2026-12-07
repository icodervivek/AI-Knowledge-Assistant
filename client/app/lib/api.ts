import axios from "axios";
import type { AccessToken, ChatSummary, McpInfo, Message, Passage } from "../types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export const api = axios.create({ baseURL: API_URL });

// Attaches the signed-in user's Clerk session token to every request.
// Clerk tokens are short-lived, so a fresh one is fetched per request.
let tokenGetter: (() => Promise<string | null>) | null = null;

export function setTokenGetter(getter: () => Promise<string | null>) {
  tokenGetter = getter;
}

api.interceptors.request.use(async (config) => {
  const token = await tokenGetter?.();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export type AskStage = "rewriting" | "searching" | "drafting" | "verifying";

export type AskEvent =
  | { type: "status"; stage: AskStage }
  | {
      type: "sources";
      standalone_question: string;
      citations: string[];
      retrieved_chunks: string[];
      passages: Passage[];
    }
  | { type: "token"; text: string }
  | {
      type: "done";
      answer: string;
      citations: string[];
      retrieved_chunks: string[];
      standalone_question: string;
      passages: Passage[];
      latency_ms: number;
    }
  | { type: "error"; detail: string };

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

// Streams /ask/stream (newline-delimited JSON), calling onEvent as each event arrives
export async function streamAsk(
  body: { question: string; history: { question: string; answer: string }[] },
  onEvent: (event: AskEvent) => void,
  signal?: AbortSignal,
) {
  const token = await tokenGetter?.();
  let response: Response;
  try {
    response = await fetch(`${API_URL}/ask/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the backend running?`);
  }

  if (!response.ok || !response.body) {
    let detail = `The server returned an error (${response.status}).`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") detail = data.detail;
    } catch {
      /* not JSON */
    }
    throw new ApiError(detail, response.status);
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) onEvent(JSON.parse(line) as AskEvent);
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer) as AskEvent);
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message;
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return `Can't reach the server at ${API_URL}. Is the backend running?`;
    }
    const detail = error.response.data?.detail ?? error.response.data?.message;
    if (typeof detail === "string") return detail;
    if (error.response.status === 401 || error.response.status === 403) {
      return "Your session couldn't be verified. Try signing out and back in.";
    }
    if (error.response.status >= 500) {
      return "The server hit an error while answering. Check the backend logs.";
    }
  }
  return fallback;
}

// The original file, fetched with auth so it can be previewed in the app
export async function fetchDocumentFile(name: string) {
  const { data } = await api.get<Blob>(`/documents/${encodeURIComponent(name)}/file`, {
    responseType: "blob",
  });
  return data;
}

// 1-based page for each passage in a PDF (null where it wasn't found)
export async function locatePdfPages(name: string, passages: string[]) {
  const { data } = await api.post<{ pages: (number | null)[] }>(
    `/documents/${encodeURIComponent(name)}/locate`,
    { passages },
  );
  return data.pages;
}

export async function transcribeAudio(audio: Blob, filename: string) {
  const form = new FormData();
  form.append("audio", audio, filename);
  const { data } = await api.post<{ text: string }>("/transcribe", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.text;
}

export async function checkHealth() {
  try {
    await axios.get(`${API_URL}/openapi.json`, { timeout: 4000 });
    return true;
  } catch {
    return false;
  }
}

export function triggerDownload(data: BlobPart, filename: string) {
  const url = window.URL.createObjectURL(new Blob([data]));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function listChats() {
  const { data } = await api.get<{ chats: ChatSummary[] }>("/chats");
  return data.chats;
}

export async function getChat(id: string) {
  const { data } = await api.get<{ id: string; title: string; messages: Message[] }>(`/chats/${id}`);
  return data;
}

export async function saveChat(id: string, title: string, messages: Message[]) {
  const { data } = await api.put<{ id: string; title: string; updated_at: string }>(`/chats/${id}`, {
    title,
    messages,
  });
  return data;
}

export async function deleteChat(id: string) {
  await api.delete(`/chats/${id}`);
}

export async function listTokens() {
  const { data } = await api.get<{ tokens: AccessToken[]; mcp: McpInfo }>("/tokens");
  return data;
}

export async function createToken(name: string) {
  const { data } = await api.post<{ token: string; record: AccessToken }>("/tokens", { name });
  return data;
}

export async function revokeToken(id: string) {
  await api.delete(`/tokens/${id}`);
}
