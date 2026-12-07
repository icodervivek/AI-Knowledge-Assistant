"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { AccessToken, McpInfo } from "../types";
import { createToken, getErrorMessage, listTokens, revokeToken } from "../lib/api";
import { IconAlert, IconCheck, IconCopy, IconKey, IconPlug, IconX, Spinner } from "./icons";

const CLIENTS = ["Claude Desktop", "Claude Code", "Cursor"] as const;
type Client = (typeof CLIENTS)[number];

const TOOLS = [
  ["search_knowledge_base", "Find relevant passages with hybrid search and reranking"],
  ["list_documents", "See which documents you have"],
  ["read_document", "Read a document's full text, PDFs and Word files included"],
  ["ask_knowledge_base", "Get a fact-checked answer from this app's pipeline"],
];

function formatDate(iso: string | null) {
  if (!iso) return "Never";
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function configFor(client: Client, mcp: McpInfo, token: string) {
  if (client === "Claude Code") {
    const quote = (s: string) => `"${s}"`;
    // One line, so it works in PowerShell, cmd and bash alike
    return [
      "claude mcp add knowledge-base",
      `-e AKA_TOKEN=${token}`,
      `-e AKA_API_URL=${mcp.api_url}`,
      `-- ${quote(mcp.command)} ${quote(mcp.script)}`,
    ].join(" ");
  }
  return JSON.stringify(
    {
      mcpServers: {
        "knowledge-base": {
          command: mcp.command,
          args: [mcp.script],
          env: { AKA_TOKEN: token, AKA_API_URL: mcp.api_url },
        },
      },
    },
    null,
    2,
  );
}

const WHERE: Record<Client, string> = {
  "Claude Desktop": "Settings → Developer → Edit Config, then add this to claude_desktop_config.json and restart Claude.",
  "Claude Code": "Run this in a terminal. Add --scope user to make it available in every project.",
  Cursor: "Settings → MCP → Add new MCP server, or add this to ~/.cursor/mcp.json.",
};

export function ConnectToolsModal({ onClose }: { onClose: () => void }) {
  const [tokens, setTokens] = useState<AccessToken[] | null>(null);
  const [mcp, setMcp] = useState<McpInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newToken, setNewToken] = useState<string | null>(null);

  const [client, setClient] = useState<Client>("Claude Desktop");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listTokens()
      .then((data) => {
        if (cancelled) return;
        setTokens(data.tokens);
        setMcp(data.mcp);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(getErrorMessage(error, "Couldn't load your access tokens."));
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function create() {
    setCreating(true);
    setCreateError(null);
    try {
      const { token, record } = await createToken(name || `${client} on this computer`);
      setNewToken(token);
      setTokens((prev) => [record, ...(prev ?? [])]);
      setName("");
    } catch (error) {
      setCreateError(getErrorMessage(error, "Couldn't create a token."));
    } finally {
      setCreating(false);
    }
  }

  async function revoke(id: string) {
    setConfirming(null);
    setRevoking(id);
    try {
      await revokeToken(id);
      setTokens((prev) => prev?.filter((t) => t.id !== id) ?? prev);
    } catch (error) {
      setLoadError(getErrorMessage(error, "Couldn't revoke that token."));
    } finally {
      setRevoking(null);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 backdrop-blur-sm animate-fade-up [animation-duration:200ms] sm:items-center sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-card/90 shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] backdrop-blur-xl sm:max-w-2xl sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 border-b border-line/70 px-5 pt-5 pb-4 sm:px-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white">
            <IconPlug size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="connect-title" className="font-display text-2xl tracking-tight">Connect AI tools</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
              Let Claude Desktop, Claude Code or Cursor search your knowledge base over MCP. Tools connect with a
              personal access token and see exactly what you see: your documents plus the shared samples.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {loadError && (
            <p className="flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
              <IconAlert size={14} /> {loadError}
            </p>
          )}

          {/* Step 1 */}
          <Step n={1} title="Create an access token">
            {newToken ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs font-semibold text-emerald-800">Token created. Copy it now; it won&apos;t be shown again.</p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 font-mono text-xs ring-1 ring-emerald-200">
                    {newToken}
                  </code>
                  <CopyButton text={newToken} />
                </div>
                <button onClick={() => setNewToken(null)} className="mt-2 text-[11px] font-medium text-emerald-800 underline underline-offset-2">
                  Create another
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !creating) create(); }}
                  placeholder={`Name, e.g. "${client} on my laptop"`}
                  maxLength={60}
                  className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none placeholder:text-ink-3 focus:border-brand/60 focus:shadow-[0_0_0_4px_rgba(79,70,229,0.08)] focus-visible:outline-none"
                />
                <button
                  onClick={create}
                  disabled={creating}
                  className="flex items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 py-2 text-sm font-medium text-white shadow-[0_6px_18px_rgba(79,70,229,0.25)] hover:brightness-110 disabled:opacity-60"
                >
                  {creating ? <Spinner /> : <IconKey size={15} />} Create token
                </button>
              </div>
            )}
            {createError && <p className="mt-2 text-xs text-danger">{createError}</p>}
          </Step>

          {/* Step 2 */}
          <Step n={2} title="Add it to your AI tool">
            <div className="mb-2 flex gap-1 rounded-xl bg-subtle p-1">
              {CLIENTS.map((c) => (
                <button
                  key={c}
                  onClick={() => setClient(c)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                    client === c ? "bg-white text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <p className="mb-2 text-xs text-ink-2">{WHERE[client]}</p>
            {mcp ? (
              <div className="relative">
                <pre className="max-h-56 overflow-auto rounded-xl whitespace-pre-wrap break-all bg-ink px-4 py-3 font-mono text-[11.5px] leading-5 text-slate-100">
                  {configFor(client, mcp, newToken ?? "<your token>")}
                </pre>
                <div className="absolute top-2 right-2">
                  <CopyButton text={configFor(client, mcp, newToken ?? "<your token>")} dark />
                </div>
              </div>
            ) : (
              !loadError && <div className="h-28 animate-pulse rounded-xl bg-line-soft" />
            )}
            {!newToken && <p className="mt-2 text-[11px] text-ink-3">Create a token above and it&apos;s filled in here automatically.</p>}
            <p className="mt-2 text-[11px] text-ink-3">
              The backend must be running for tools to connect. Paths point at this computer.
            </p>
          </Step>

          {/* What the tools can do */}
          <Step n={3} title="Ask away">
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {TOOLS.map(([tool, description]) => (
                <li key={tool} className="rounded-lg border border-line bg-white/70 px-3 py-2">
                  <code className="font-mono text-[11px] font-semibold text-brand">{tool}</code>
                  <p className="mt-0.5 text-[11px] text-ink-3">{description}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-ink-3">
              Try: &ldquo;Search my knowledge base for our code review rules and check this file against them.&rdquo;
            </p>
          </Step>

          {/* Existing tokens */}
          <section>
            <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
              Your tokens{tokens ? ` · ${tokens.length}` : ""}
            </p>
            {tokens === null && !loadError && <div className="h-12 animate-pulse rounded-xl bg-line-soft" />}
            {tokens?.length === 0 && <p className="text-xs text-ink-3">No tokens yet.</p>}
            <ul className="space-y-1.5">
              {tokens?.map((token) => (
                <li key={token.id} className="flex items-center gap-3 rounded-xl border border-line bg-white/70 px-3 py-2.5">
                  <span className="text-ink-3"><IconKey size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{token.name}</span>
                    <span className="block text-[11px] text-ink-3">
                      <span className="font-mono">aka_pat_…{token.hint}</span> · created {formatDate(token.created_at)} · last
                      used {formatDate(token.last_used_at)}
                    </span>
                  </span>
                  {revoking === token.id ? (
                    <Spinner className="text-ink-3" />
                  ) : confirming === token.id ? (
                    <span className="flex shrink-0 gap-1">
                      <button onClick={() => revoke(token.id)} className="rounded-md bg-danger px-2 py-1 text-[11px] font-semibold text-white hover:brightness-110">
                        Revoke
                      </button>
                      <button onClick={() => setConfirming(null)} className="rounded-md px-2 py-1 text-[11px] font-medium text-ink-2 hover:bg-subtle">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirming(token.id)}
                      className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-ink-3 hover:bg-danger-soft hover:text-danger"
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-ink-3">Revoking a token disconnects any tool using it immediately.</p>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function CopyButton({ text, dark = false }: { text: string; dark?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable */
        }
      }}
      className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
        dark ? "bg-white/10 text-slate-100 hover:bg-white/20" : "bg-white text-ink-2 ring-1 ring-line hover:text-ink"
      }`}
    >
      {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
