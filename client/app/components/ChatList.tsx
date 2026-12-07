"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ChatSummary } from "../types";
import { IconChat, IconRefresh, IconSearch, IconTrash, IconX, Spinner } from "./icons";

const SIDEBAR_LIMIT = 5;

function relativeTime(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 48 * 60) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function groupOf(iso: string | null) {
  if (!iso) return "Older";
  const date = new Date(iso);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  if (date.getTime() >= startOfToday.getTime()) return "Today";
  if (date.getTime() >= startOfToday.getTime() - day) return "Yesterday";
  if (date.getTime() >= startOfToday.getTime() - 7 * day) return "Previous 7 days";
  return "Older";
}

type ChatListProps = {
  chats: ChatSummary[] | null;
  loadError: string | null;
  onReload: () => void;
  activeId: string;
  opening: boolean;
  deleting: Set<string>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
};

export function ChatList({ chats, loadError, onReload, activeId, opening, deleting, onOpen, onDelete }: ChatListProps) {
  const [showAll, setShowAll] = useState(false);
  const closeAll = useCallback(() => setShowAll(false), []);
  const visible = (chats ?? []).slice(0, SIDEBAR_LIMIT);
  const hidden = (chats?.length ?? 0) - visible.length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
          Recent chats{chats ? ` · ${chats.length}` : ""}
        </p>
        <button
          onClick={onReload}
          className="rounded-md p-1 text-ink-3 hover:bg-subtle hover:text-ink"
          aria-label="Refresh chat list"
          title="Refresh"
        >
          <IconRefresh size={13} />
        </button>
      </div>

      <ul className="space-y-0.5">
        {chats === null && !loadError &&
          Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="px-2 py-2">
              <span className="block h-2.5 w-4/5 animate-pulse rounded bg-line-soft" />
              <span className="mt-1.5 block h-2 w-1/3 animate-pulse rounded bg-line-soft" />
            </li>
          ))}
        <ChatRows
          chats={visible}
          activeId={activeId}
          opening={opening}
          deleting={deleting}
          onOpen={onOpen}
          onDelete={onDelete}
        />
      </ul>

      {hidden > 0 && (
        <button
          onClick={() => setShowAll(true)}
          className="group mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:bg-brand-soft/60 hover:text-brand"
        >
          Show all {chats?.length} chats
          <span className="rounded-full bg-subtle px-1.5 py-px text-[10px] text-ink-3 group-hover:bg-white group-hover:text-brand">
            +{hidden}
          </span>
        </button>
      )}

      {loadError && (
        <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-[11px] text-danger">
          <p>{loadError}</p>
          <button onClick={onReload} className="mt-1 font-semibold underline underline-offset-2">Try again</button>
        </div>
      )}

      {chats && chats.length === 0 && (
        <p className="px-2 py-2 text-[11px] text-ink-3">Your conversations will appear here.</p>
      )}

      {showAll && chats && (
        <AllChatsModal
          chats={chats}
          activeId={activeId}
          opening={opening}
          deleting={deleting}
          onOpen={(id) => { closeAll(); onOpen(id); }}
          onDelete={onDelete}
          onClose={closeAll}
        />
      )}
    </div>
  );
}

function AllChatsModal({
  chats, activeId, opening, deleting, onOpen, onDelete, onClose,
}: Omit<ChatListProps, "loadError" | "onReload" | "chats"> & { chats: ChatSummary[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();
  const filtered = chats.filter((c) => !q || c.title.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q));
  const groups = ["Today", "Yesterday", "Previous 7 days", "Older"]
    .map((label) => ({ label, chats: filtered.filter((c) => groupOf(c.updated_at) === label) }))
    .filter((g) => g.chats.length);

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  // Rendered into <body> so the sidebar's transform doesn't trap the fixed overlay
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 p-0 backdrop-blur-sm animate-fade-up [animation-duration:200ms] sm:items-center sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-chats-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-card/85 shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:max-w-xl sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 border-b border-line/70 px-5 pt-5 pb-4">
          <div className="min-w-0 flex-1">
            <h2 id="all-chats-title" className="font-display text-2xl tracking-tight">All chats</h2>
            <p className="mt-0.5 text-xs text-ink-3">
              {chats.length} conversations · {chats.reduce((n, c) => n + c.message_count, 0)} questions
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="px-5 pt-4">
          <label className="flex items-center gap-2 rounded-xl border border-line bg-white/70 px-3 py-2 text-ink-3 focus-within:border-brand/60 focus-within:shadow-[0_0_0_4px_rgba(79,70,229,0.08)]">
            <IconSearch size={15} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats"
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
            />
            {query && (
              <button onClick={() => setQuery("")} aria-label="Clear search" className="hover:text-ink">
                <IconX size={13} />
              </button>
            )}
          </label>
        </div>

        <div className="mt-2 flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((group) => (
            <section key={group.label} className="mt-2">
              <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{group.label}</p>
              <ul className="space-y-0.5">
                <ChatRows
                  chats={group.chats}
                  activeId={activeId}
                  opening={opening}
                  deleting={deleting}
                  onOpen={onOpen}
                  onDelete={onDelete}
                  showPreview
                  alwaysShowDelete
                />
              </ul>
            </section>
          ))}
          {filtered.length === 0 && (
            <p className="flex flex-col items-center gap-1 py-10 text-center text-sm text-ink-3">
              <IconSearch size={20} />
              No chats match &ldquo;{query}&rdquo;
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ChatRows({
  chats, activeId, opening, deleting, onOpen, onDelete, showPreview = false, alwaysShowDelete = false,
}: {
  chats: ChatSummary[];
  activeId: string;
  opening: boolean;
  deleting: Set<string>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  showPreview?: boolean;
  alwaysShowDelete?: boolean;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <>
      {chats.map((chat) => {
        const active = chat.id === activeId;

        if (confirming === chat.id) {
          return (
            <li key={chat.id} className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2.5">
              <p className="text-xs text-ink">
                Delete <span className="font-semibold break-words">&ldquo;{chat.title}&rdquo;</span>?
              </p>
              <p className="mt-0.5 text-[11px] text-ink-2">The conversation will be removed permanently.</p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => { setConfirming(null); onDelete(chat.id); }}
                  className="rounded-md bg-danger px-2.5 py-1 text-[11px] font-semibold text-white hover:brightness-110"
                >
                  Delete
                </button>
                <button
                  onClick={() => setConfirming(null)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:bg-white/70"
                >
                  Cancel
                </button>
              </div>
            </li>
          );
        }

        return (
          <li
            key={chat.id}
            className={`group flex items-center gap-1 rounded-lg transition-colors ${
              active ? "bg-brand-soft" : "hover:bg-subtle/80"
            } ${deleting.has(chat.id) ? "pointer-events-none opacity-50" : ""}`}
          >
            <button
              onClick={() => onOpen(chat.id)}
              disabled={opening}
              className="flex min-w-0 flex-1 items-start gap-2.5 px-2 py-2 text-left disabled:cursor-wait"
              aria-current={active ? "true" : undefined}
            >
              <span className={`mt-0.5 shrink-0 ${active ? "text-brand" : "text-ink-3"}`}>
                <IconChat size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-xs ${active ? "font-semibold text-brand" : "font-medium text-ink"}`}>
                  {chat.title}
                </span>
                {showPreview && chat.preview && (
                  <span className="mt-0.5 line-clamp-1 block text-[11px] text-ink-3">{chat.preview}</span>
                )}
                <span className="block text-[11px] text-ink-3">
                  {relativeTime(chat.updated_at)} · {chat.message_count} {chat.message_count === 1 ? "question" : "questions"}
                </span>
              </span>
            </button>
            {deleting.has(chat.id) ? (
              <span className="px-2"><Spinner className="text-ink-3" /></span>
            ) : (
              <button
                onClick={() => setConfirming(chat.id)}
                className={`mr-1 rounded-md p-1.5 text-ink-3 transition-opacity hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 ${
                  alwaysShowDelete ? "" : "lg:opacity-0 lg:group-hover:opacity-100"
                }`}
                aria-label={`Delete chat ${chat.title}`}
                title="Delete chat"
              >
                <IconTrash size={14} />
              </button>
            )}
          </li>
        );
      })}
    </>
  );
}
