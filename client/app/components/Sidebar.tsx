"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { UserButton, useUser } from "@clerk/nextjs";
import type { ChatSummary, PendingUpload, StoredDoc } from "../types";
import { ChatList } from "./ChatList";
import { ConnectToolsModal } from "./ConnectToolsModal";
import { DocumentList } from "./DocumentList";
import {
  IconLogo, IconUpload, IconRefresh, IconDocx, IconExcel, IconX, IconPlus, IconPlug, Spinner,
} from "./icons";

const ACCEPT = ".pdf,.docx,.txt,.csv,.json,.md";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
  docs: StoredDoc[] | null;
  docsError: string | null;
  onReloadDocs: () => void;
  pending: PendingUpload[];
  onDismissPending: (id: string) => void;
  deleting: Set<string>;
  onDelete: (name: string) => void;
  onOpenDoc: (doc: StoredDoc) => void;
  chats: ChatSummary[] | null;
  chatsError: string | null;
  onReloadChats: () => void;
  activeChatId: string;
  openingChat: boolean;
  deletingChats: Set<string>;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onNewChat: () => void;
  onUpload: (files: File[]) => void;
  reindexing: boolean;
  onReindex: () => void;
  exporting: "docx" | "excel" | null;
  onExport: (kind: "docx" | "excel") => void;
  hasMessages: boolean;
};

export function Sidebar({
  open, onClose, docs, docsError, onReloadDocs, pending, onDismissPending, deleting, onDelete, onOpenDoc,
  chats, chatsError, onReloadChats, activeChatId, openingChat, deletingChats, onOpenChat, onDeleteChat, onNewChat,
  onUpload, reindexing, onReindex, exporting, onExport, hasMessages,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(list: FileList | null) {
    if (list && list.length) onUpload(Array.from(list));
  }

  return (
    <>
      {/* Mobile overlay */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-ink/30 backdrop-blur-[2px] transition-opacity lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[288px] shrink-0 flex-col border-r border-line bg-card transition-transform duration-300 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-4">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-sm">
              <IconLogo />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold tracking-tight">AI Knowledge Assistant</span>
              <span className="block text-xs text-ink-3">Grounded answers, cited</span>
            </span>
          </Link>
          <button
            onClick={onClose}
            className="ml-auto rounded-lg p-1.5 text-ink-3 hover:bg-line-soft hover:text-ink lg:hidden"
            aria-label="Close sidebar"
          >
            <IconX />
          </button>
        </div>

        <div className="px-5 pb-3">
          <button
            onClick={onNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 py-2.5 text-sm font-medium text-white shadow-[0_6px_18px_rgba(79,70,229,0.28)] transition-all hover:brightness-110"
          >
            <IconPlus size={16} /> New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-4">
          {/* Documents */}
          <SectionLabel>Knowledge base</SectionLabel>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
            className={`group flex w-full flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed px-3 py-5 text-center transition-colors ${
              dragging
                ? "border-brand bg-brand-soft"
                : "border-line bg-subtle hover:border-brand hover:bg-brand-soft/60"
            }`}
          >
            <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-card text-ink-3 shadow-sm transition-colors group-hover:text-brand">
              <IconUpload />
            </span>
            <span className="text-xs font-medium text-ink-2">
              {dragging ? "Drop to upload" : "Drop files or click to upload"}
            </span>
            <span className="mt-0.5 text-[11px] text-ink-3">PDF, DOCX, TXT, CSV, JSON, MD</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
          />

          {/* Chats */}
          <div className="mt-5">
            <ChatList
              chats={chats}
              loadError={chatsError}
              onReload={onReloadChats}
              activeId={activeChatId}
              opening={openingChat}
              deleting={deletingChats}
              onOpen={onOpenChat}
              onDelete={onDeleteChat}
            />
          </div>

          <DocumentList
            docs={docs}
            loadError={docsError}
            onReload={onReloadDocs}
            pending={pending}
            onDismissPending={onDismissPending}
            deleting={deleting}
            onDelete={onDelete}
            onOpen={onOpenDoc}
          />

          <button
            onClick={onReindex}
            disabled={reindexing}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line px-4 py-2.5 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-60"
          >
            {reindexing ? <><Spinner /> Rebuilding index…</> : <><IconRefresh size={14} /> Rebuild index</>}
          </button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-3">
            Re-reads your uploaded documents. Use it if one shows as not indexed.
          </p>

          {/* Export */}
          <div className="mt-7">
            <SectionLabel>Export conversation</SectionLabel>
            <div className="grid grid-cols-2 gap-2">
              <ExportButton
                label="Word"
                icon={<IconDocx size={14} />}
                busy={exporting === "docx"}
                disabled={!hasMessages || exporting !== null}
                onClick={() => onExport("docx")}
              />
              <ExportButton
                label="Excel"
                icon={<IconExcel size={14} />}
                busy={exporting === "excel"}
                disabled={!hasMessages || exporting !== null}
                onClick={() => onExport("excel")}
              />
            </div>
            {!hasMessages && <p className="mt-1.5 text-[11px] text-ink-3">Ask a question first to enable export.</p>}
          </div>
        </div>

        {/* Ethical AI */}
        <div className="border-t border-line px-5 py-4">
          <p className="text-[11px] leading-relaxed text-ink-3">
            <span className="font-semibold text-ink-2">Answers come only from your documents.</span>{" "}
            Verify critical information, and avoid uploading confidential or personal data.
          </p>
        </div>

        <AccountRow />
      </aside>
    </>
  );
}

function AccountRow() {
  const { user, isLoaded } = useUser();
  const [connecting, setConnecting] = useState(false);

  return (
    <div className="flex items-center gap-3 border-t border-line bg-subtle/60 px-5 py-3.5">
      <UserButton />
      <div className="min-w-0 flex-1">
        {isLoaded && user ? (
          <>
            <p className="truncate text-xs font-semibold">{user.fullName || user.username || "Your account"}</p>
            <p className="truncate text-[11px] text-ink-3">{user.primaryEmailAddress?.emailAddress}</p>
          </>
        ) : (
          <>
            <span className="block h-2.5 w-24 animate-pulse rounded bg-line" />
            <span className="mt-1.5 block h-2 w-32 animate-pulse rounded bg-line-soft" />
          </>
        )}
      </div>
      <button
        onClick={() => setConnecting(true)}
        className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-brand-soft hover:text-brand"
        aria-label="Connect AI tools"
        title="Connect AI tools (MCP)"
      >
        <IconPlug size={16} />
      </button>
      {connecting && <ConnectToolsModal onClose={() => setConnecting(false)} />}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2.5 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{children}</p>;
}

function ExportButton({
  label, icon, busy, disabled, onClick,
}: { label: string; icon: React.ReactNode; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex items-center justify-center gap-2 rounded-xl bg-card px-3 py-2.5 text-xs font-medium text-ink shadow-sm ring-1 ring-line transition-colors hover:ring-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:ring-line disabled:hover:text-ink"
    >
      {busy ? <Spinner /> : icon}
      {label}
    </button>
  );
}
