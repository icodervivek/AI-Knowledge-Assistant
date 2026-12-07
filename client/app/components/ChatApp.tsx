"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import type { ChatSummary, Message, PendingUpload, StoredDoc } from "../types";
import {
  api, ApiError, checkHealth, deleteChat, getChat, getErrorMessage, listChats, saveChat, setTokenGetter, streamAsk,
  triggerDownload,
} from "../lib/api";
import { Sidebar } from "./Sidebar";
import { ChatHeader } from "./ChatHeader";
import { MessageList } from "./MessageList";
import { ChatInput } from "./ChatInput";
import { DocumentViewer } from "./DocumentViewer";

type ViewerState = { name: string; passages?: string[]; focus?: number };

// The open chat's id survives refreshes; its messages live on the server
const CURRENT_CHAT_KEY = "aka.currentChat";
// Where the conversation was kept before chat history existed
const LEGACY_CHAT_KEY = "aka.chat.v1";

const newId = () => Math.random().toString(36).slice(2, 10);
const newChatId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 24);

function storedChatId() {
  try {
    return localStorage.getItem(CURRENT_CHAT_KEY);
  } catch {
    return null;
  }
}

function takeLegacyMessages(): Message[] {
  try {
    const saved: Message[] = JSON.parse(localStorage.getItem(LEGACY_CHAT_KEY) ?? "[]");
    localStorage.removeItem(LEGACY_CHAT_KEY);
    return saved;
  } catch {
    return [];
  }
}

// Only finished turns are saved
function finished(messages: Message[]) {
  return messages.filter((m) => m.status === "done" || m.status === "error");
}

function chatTitle(messages: Message[]) {
  const first = messages[0]?.question.trim() ?? "";
  return first.length > 60 ? `${first.slice(0, 57)}…` : first;
}

// Previous answered turns sent with a question so follow-ups make sense
const HISTORY_TURNS = 3;

function historyBefore(messages: Message[], id?: string) {
  const end = id ? messages.findIndex((m) => m.id === id) : messages.length;
  return messages
    .slice(0, end < 0 ? messages.length : end)
    .filter((m) => m.status === "done" && m.answer)
    .slice(-HISTORY_TURNS)
    .map(({ question, answer }) => ({ question, answer }));
}

async function fetchDocs(): Promise<StoredDoc[] | Error> {
  try {
    const { data } = await api.get("/documents");
    return data.documents;
  } catch (error) {
    return new Error(getErrorMessage(error, "Couldn't load your documents."));
  }
}

export default function ChatApp() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatId, setChatId] = useState<string>(() => storedChatId() ?? newChatId());
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [chatsError, setChatsError] = useState<string | null>(null);
  const [deletingChats, setDeletingChats] = useState<Set<string>>(new Set());
  const [openingChat, setOpeningChat] = useState(false);
  // Last saved copy of the open chat, to skip saves when nothing changed
  const lastSavedRef = useRef("[]");
  const initialChatIdRef = useRef(chatId);
  const [docs, setDocs] = useState<StoredDoc[] | null>(null);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [deleting, setDeleting] = useState<Set<string>>(new Set());
  const [reindexing, setReindexing] = useState(false);
  const [exporting, setExporting] = useState<"docx" | "excel" | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const closeViewer = useCallback(() => setViewer(null), []);

  // Authenticate API calls as the signed-in Clerk user
  useEffect(() => {
    setTokenGetter(() => getToken());
  }, [getToken]);

  // The document list lives on the server, so it survives refreshes
  const applyDocs = useCallback((result: StoredDoc[] | Error) => {
    if (result instanceof Error) {
      setDocsError(result.message);
    } else {
      setDocs(result);
      setDocsError(null);
    }
  }, []);

  const loadDocs = useCallback(async () => {
    applyDocs(await fetchDocs());
  }, [applyDocs]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    fetchDocs().then((result) => {
      if (!cancelled) applyDocs(result);
    });
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, applyDocs]);
  const loading = messages.some((m) => m.status === "pending" || m.status === "streaming");

  useEffect(() => {
    try {
      localStorage.setItem(CURRENT_CHAT_KEY, chatId);
    } catch {
      /* storage unavailable */
    }
  }, [chatId]);

  const loadChats = useCallback(async () => {
    try {
      setChats(await listChats());
      setChatsError(null);
    } catch (error) {
      setChatsError(getErrorMessage(error, "Couldn't load your chats."));
    }
  }, []);

  // On sign-in: reopen the last chat, moving an old browser-only conversation to the server first
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    const id = initialChatIdRef.current;

    (async () => {
      let saved = await getChat(id).then((c) => c.messages).catch(() => null);
      const legacy = finished(takeLegacyMessages());
      if (!saved && legacy.length) {
        await saveChat(id, chatTitle(legacy), legacy).catch(() => {});
        saved = legacy;
      }
      const list = await listChats().catch((error) => new Error(getErrorMessage(error, "Couldn't load your chats.")));
      if (cancelled) return;
      if (saved) {
        lastSavedRef.current = JSON.stringify(saved);
        setMessages(saved);
      }
      if (list instanceof Error) setChatsError(list.message);
      else setChats(list);
    })();

    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn]);

  // Save the open chat whenever an answer finishes
  useEffect(() => {
    if (loading || !isSignedIn) return;
    const toSave = finished(messages);
    if (!toSave.length) return;
    const body = JSON.stringify(toSave);
    if (body === lastSavedRef.current) return;
    lastSavedRef.current = body;

    const id = chatId;
    const title = chatTitle(toSave);
    saveChat(id, title, toSave)
      .then((saved) => {
        const last = toSave[toSave.length - 1];
        const summary: ChatSummary = {
          id,
          title: saved.title,
          created_at: null,
          updated_at: saved.updated_at,
          message_count: toSave.length,
          preview: (last.answer || "").slice(0, 140),
        };
        setChats((prev) => [summary, ...(prev ?? []).filter((c) => c.id !== id)]);
      })
      .catch(() => {
        lastSavedRef.current = "";
        toast.error("Couldn't save this chat to your history.");
      });
  }, [messages, loading, chatId, isSignedIn]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  // Poll backend health so the user knows before they ask
  useEffect(() => {
    let cancelled = false;
    const ping = async () => {
      const ok = await checkHealth();
      if (!cancelled) setOnline(ok);
    };
    ping();
    const id = setInterval(ping, 15000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const patch = useCallback((id: string, update: Partial<Message>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...update } : m)));
  }, []);

  async function runQuestion(id: string, text: string, history: { question: string; answer: string }[]) {
    const controller = new AbortController();
    abortRef.current = controller;
    let answer = "";

    try {
      await streamAsk(
        { question: text, history },
        (event) => {
          switch (event.type) {
            case "status":
              patch(id, { stage: event.stage });
              break;
            case "sources":
              patch(id, {
                citations: event.citations,
                retrievedChunks: event.retrieved_chunks,
                passages: event.passages,
                standaloneQuestion: event.standalone_question,
              });
              break;
            case "token":
              answer += event.text;
              patch(id, { status: "streaming", answer });
              break;
            case "done":
              patch(id, {
                status: "done",
                answer: event.answer,
                citations: event.citations,
                retrievedChunks: event.retrieved_chunks,
                passages: event.passages,
                standaloneQuestion: event.standalone_question,
                latencyMs: event.latency_ms,
                stage: undefined,
              });
              break;
            case "error":
              throw new ApiError(event.detail);
          }
        },
        controller.signal,
      );
      setOnline(true);
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        // Keep whatever arrived before the user pressed stop
        patch(id, answer
          ? { status: "done", stopped: true, stage: undefined }
          : { status: "error", error: "Stopped before an answer arrived.", stage: undefined });
        return;
      }
      console.error(error);
      if (error instanceof ApiError && error.status === undefined && !answer) setOnline(false);
      patch(id, { status: "error", error: getErrorMessage(error, "Something went wrong while answering."), stage: undefined });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function ask(text = question) {
    const q = text.trim();
    if (!q || loading) return;
    const id = newId();
    setQuestion("");
    setMessages((prev) => [...prev, { id, question: q, answer: "", citations: [], status: "pending" }]);
    runQuestion(id, q, historyBefore(messages));
  }

  function retry(message: Message) {
    patch(message.id, {
      status: "pending", error: undefined, answer: "", stopped: false, standaloneQuestion: undefined,
    });
    runQuestion(message.id, message.question, historyBefore(messages, message.id));
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function upload(files: File[]) {
    setSidebarOpen(false);
    for (const file of files) {
      const id = newId();
      setPending((prev) => [{ id, name: file.name, status: "uploading" }, ...prev]);
      const formData = new FormData();
      formData.append("file", file);
      try {
        await api.post("/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setPending((prev) => prev.filter((p) => p.id !== id));
        await loadDocs();
        toast.success(`${file.name} is ready to query.`);
      } catch (error) {
        const msg = getErrorMessage(error, "Upload failed.");
        setPending((prev) => prev.map((p) => (p.id === id ? { ...p, status: "error", error: msg } : p)));
        // A failed upload may still have left a file behind, so resync
        loadDocs();
      }
    }
  }

  async function deleteDoc(name: string) {
    setDeleting((prev) => new Set(prev).add(name));
    try {
      await api.delete(`/documents/${encodeURIComponent(name)}`);
      setDocs((prev) => prev?.filter((d) => d.name !== name) ?? prev);
      toast.success(`${name} deleted.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't delete that document."));
      loadDocs();
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(name);
        return next;
      });
    }
  }

  async function reindex() {
    setReindexing(true);
    try {
      const { data } = await api.post("/reindex", {});
      toast.success(`Index rebuilt from ${data.files_indexed} files.`);
      loadDocs();
    } catch (error) {
      toast.error(getErrorMessage(error, "Re-index failed."));
    } finally {
      setReindexing(false);
    }
  }

  async function exportChat(kind: "docx" | "excel") {
    const done = messages.filter((m) => m.status === "done");
    if (!done.length) {
      toast.warning("Ask a question before exporting.");
      return;
    }
    setExporting(kind);
    try {
      const { data } = await api.post(
        `/export/${kind}`,
        { messages: done.map(({ question, answer, citations }) => ({ question, answer, citations })) },
        { responseType: "blob" },
      );
      triggerDownload(data, kind === "docx" ? "conversation.docx" : "conversation.xlsx");
      toast.success(kind === "docx" ? "Word document downloaded." : "Excel sheet downloaded.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Export failed."));
    } finally {
      setExporting(null);
    }
  }

  async function openChat(id: string) {
    setSidebarOpen(false);
    if (id === chatId) return;
    abortRef.current?.abort();
    setOpeningChat(true);
    try {
      const chat = await getChat(id);
      lastSavedRef.current = JSON.stringify(chat.messages);
      setChatId(id);
      setMessages(chat.messages);
      setQuestion("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't open that chat."));
      loadChats();
    } finally {
      setOpeningChat(false);
    }
  }

  async function removeChat(id: string) {
    setDeletingChats((prev) => new Set(prev).add(id));
    try {
      await deleteChat(id);
      setChats((prev) => prev?.filter((c) => c.id !== id) ?? prev);
      if (id === chatId) newChat();
      toast.success("Chat deleted.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't delete that chat."));
    } finally {
      setDeletingChats((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function newChat() {
    setSidebarOpen(false);
    lastSavedRef.current = "[]";
    setChatId(newChatId());
    abortRef.current?.abort();
    setMessages([]);
    setQuestion("");
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-ink">
      <ToastContainer position="bottom-right" autoClose={3500} theme="light" hideProgressBar />

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        docs={docs}
        docsError={docsError}
        onReloadDocs={loadDocs}
        pending={pending}
        onDismissPending={(id) => setPending((prev) => prev.filter((p) => p.id !== id))}
        deleting={deleting}
        onDelete={deleteDoc}
        onOpenDoc={(doc) => setViewer({ name: doc.name })}
        chats={chats}
        chatsError={chatsError}
        onReloadChats={loadChats}
        activeChatId={chatId}
        openingChat={openingChat}
        deletingChats={deletingChats}
        onOpenChat={openChat}
        onDeleteChat={removeChat}
        onNewChat={newChat}
        onUpload={upload}
        reindexing={reindexing}
        onReindex={reindex}
        exporting={exporting}
        onExport={exportChat}
        hasMessages={messages.some((m) => m.status === "done")}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          online={online}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewChat={newChat}
          hasMessages={messages.length > 0}
          title={chats?.find((c) => c.id === chatId)?.title || chatTitle(messages) || "New chat"}
        />

        {online === false && (
          <div className="border-b border-danger/20 bg-danger-soft px-4 py-2 text-center text-xs text-danger sm:px-6">
            The backend isn&apos;t responding. Start it from <code className="font-mono">server/</code> with{" "}
            <code className="font-mono">uvicorn api.main:app --reload --port 8000</code>
          </div>
        )}

        <MessageList
          messages={messages}
          onSuggest={(q) => ask(q)}
          onRetry={retry}
          onOpenSource={(name, passages, focus) => setViewer({ name, passages, focus })}
          bottomRef={bottomRef}
        />
        <ChatInput question={question} onChange={setQuestion} onAsk={() => ask()} onStop={stop} loading={loading} />
      </main>

      {viewer && (
        <DocumentViewer
          name={viewer.name}
          doc={docs?.find((d) => d.name === viewer.name)}
          passages={viewer.passages}
          focus={viewer.focus}
          onClose={closeViewer}
        />
      )}
    </div>
  );
}
