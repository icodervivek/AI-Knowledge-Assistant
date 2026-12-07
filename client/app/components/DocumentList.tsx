"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PendingUpload, StoredDoc } from "../types";
import { TypeBadge, formatSize } from "./docFormat";
import { IconAlert, IconRefresh, IconSearch, IconTrash, IconX, Spinner } from "./icons";

const SIDEBAR_LIMIT = 5;

function formatDate(iso: string) {
  const date = new Date(iso);
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

type DocumentListProps = {
  docs: StoredDoc[] | null;
  loadError: string | null;
  onReload: () => void;
  pending: PendingUpload[];
  onDismissPending: (id: string) => void;
  deleting: Set<string>;
  onDelete: (name: string) => void;
  onOpen: (doc: StoredDoc) => void;
};

export function DocumentList({
  docs, loadError, onReload, pending, onDismissPending, deleting, onDelete, onOpen,
}: DocumentListProps) {
  const [showAll, setShowAll] = useState(false);
  const closeAll = useCallback(() => setShowAll(false), []);
  const visible = (docs ?? []).slice(0, SIDEBAR_LIMIT);
  const hidden = (docs?.length ?? 0) - visible.length;

  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
          Documents{docs ? ` · ${docs.length}` : ""}
        </p>
        <button
          onClick={onReload}
          className="rounded-md p-1 text-ink-3 hover:bg-subtle hover:text-ink"
          aria-label="Refresh document list"
          title="Refresh"
        >
          <IconRefresh size={13} />
        </button>
      </div>

      <ul className="space-y-1">
        {pending.map((p) => (
          <PendingRow key={p.id} upload={p} onDismiss={() => onDismissPending(p.id)} />
        ))}

        {docs === null && !loadError &&
          Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="flex items-center gap-2.5 px-2 py-2">
              <span className="h-8 w-8 animate-pulse rounded-lg bg-line-soft" />
              <span className="flex-1 space-y-1.5">
                <span className="block h-2.5 w-3/4 animate-pulse rounded bg-line-soft" />
                <span className="block h-2 w-1/2 animate-pulse rounded bg-line-soft" />
              </span>
            </li>
          ))}

        <DocRows docs={visible} deleting={deleting} onDelete={onDelete} onOpen={onOpen} />
      </ul>

      {hidden > 0 && (
        <button
          onClick={() => setShowAll(true)}
          className="group mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:bg-brand-soft/60 hover:text-brand"
        >
          Show all {docs?.length} documents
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

      {docs && docs.length === 0 && pending.length === 0 && (
        <p className="px-2 py-3 text-center text-[11px] text-ink-3">No documents yet. Upload one to get started.</p>
      )}

      {showAll && docs && (
        <AllDocumentsModal
          docs={docs}
          deleting={deleting}
          onDelete={onDelete}
          onOpen={onOpen}
          onClose={closeAll}
        />
      )}
    </div>
  );
}

function AllDocumentsModal({
  docs, deleting, onDelete, onOpen, onClose,
}: {
  docs: StoredDoc[];
  deleting: Set<string>;
  onDelete: (name: string) => void;
  onOpen: (doc: StoredDoc) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const filtered = docs.filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()));
  const totalChunks = docs.reduce((sum, d) => sum + d.chunks, 0);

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
        aria-labelledby="all-docs-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-card/85 shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:max-w-xl sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 border-b border-line/70 px-5 pt-5 pb-4">
          <div className="min-w-0 flex-1">
            <h2 id="all-docs-title" className="font-display text-2xl tracking-tight">All documents</h2>
            <p className="mt-0.5 text-xs text-ink-3">
              {docs.length} files · {totalChunks.toLocaleString()} searchable chunks
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-3 hover:bg-subtle hover:text-ink"
            aria-label="Close"
          >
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
              placeholder="Search documents"
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
            />
            {query && (
              <button onClick={() => setQuery("")} aria-label="Clear search" className="hover:text-ink">
                <IconX size={13} />
              </button>
            )}
          </label>
        </div>

        <ul className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          <DocRows docs={filtered} deleting={deleting} onDelete={onDelete} onOpen={onOpen} alwaysShowDelete />
          {filtered.length === 0 && (
            <li className="flex flex-col items-center gap-1 py-10 text-center text-sm text-ink-3">
              <IconSearch size={20} />
              No documents match &ldquo;{query}&rdquo;
            </li>
          )}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

function DocRows({
  docs, deleting, onDelete, onOpen, alwaysShowDelete = false,
}: {
  docs: StoredDoc[];
  deleting: Set<string>;
  onDelete: (name: string) => void;
  onOpen: (doc: StoredDoc) => void;
  alwaysShowDelete?: boolean;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <>
      {docs.map((doc) =>
        confirming === doc.name ? (
          <li key={doc.name} className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2.5">
            <p className="text-xs text-ink">
              Delete <span className="font-semibold break-all">{doc.name}</span>?
            </p>
            <p className="mt-0.5 text-[11px] text-ink-2">It will be removed from the index and can&apos;t be undone.</p>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => { setConfirming(null); onDelete(doc.name); }}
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
        ) : (
          <li
            key={doc.name}
            className={`group flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-subtle/80 ${
              deleting.has(doc.name) ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <button
              onClick={() => onOpen(doc)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left"
              title={`Preview ${doc.name}`}
            >
            <TypeBadge name={doc.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium group-hover:text-brand">{doc.name}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-3">
                {doc.origin === "sample" && (
                  <span className="rounded bg-subtle px-1 py-px font-medium text-ink-2 ring-1 ring-line">Sample</span>
                )}
                <span>{formatSize(doc.size_bytes)}</span>
                <span aria-hidden="true">·</span>
                {doc.chunks > 0 ? (
                  <span>{doc.chunks.toLocaleString()} chunks</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber" title="This file isn't searchable. Try re-uploading it or rebuilding the index.">
                    <IconAlert size={11} /> Not indexed
                  </span>
                )}
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">{formatDate(doc.uploaded_at)}</span>
              </span>
            </span>
            </button>
            {doc.origin === "sample" ? (
              // Samples are shared with every user, so they can't be deleted
              <span className="w-7" />
            ) : deleting.has(doc.name) ? (
              <Spinner className="text-ink-3" />
            ) : (
              <button
                onClick={() => setConfirming(doc.name)}
                className={`rounded-md p-1.5 text-ink-3 transition-opacity hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 ${
                  alwaysShowDelete ? "" : "lg:opacity-0 lg:group-hover:opacity-100"
                }`}
                aria-label={`Delete ${doc.name}`}
                title="Delete"
              >
                <IconTrash size={14} />
              </button>
            )}
          </li>
        ),
      )}
    </>
  );
}

function PendingRow({ upload, onDismiss }: { upload: PendingUpload; onDismiss: () => void }) {
  const failed = upload.status === "error";
  return (
    <li className={`flex items-center gap-2.5 rounded-lg px-2 py-2 ${failed ? "bg-danger-soft" : "bg-brand-soft/60"}`}>
      <TypeBadge name={upload.name} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium" title={upload.name}>{upload.name}</span>
        <span className={`block truncate text-[11px] ${failed ? "text-danger" : "text-brand"}`} title={upload.error}>
          {failed ? upload.error : "Uploading and indexing…"}
        </span>
      </span>
      {failed ? (
        <button onClick={onDismiss} className="rounded-md p-1 text-danger hover:bg-white/60" aria-label="Dismiss">
          <IconX size={13} />
        </button>
      ) : (
        <Spinner className="text-brand" />
      )}
    </li>
  );
}
