"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { StoredDoc } from "../types";
import { fetchDocumentFile, getErrorMessage, locatePdfPages, triggerDownload } from "../lib/api";
import { highlightPassages, setActivePassage } from "../lib/highlight";
import { MarkdownContent } from "./MarkdownContent";
import { TypeBadge, extOf, formatSize } from "./docFormat";
import { IconAlert, IconCheck, IconCopy, IconDownload, IconArrowRight, IconX, Spinner } from "./icons";

const MAX_CSV_ROWS = 2000;

type Loaded = { blob: Blob; text?: string; url?: string };

type DocumentViewerProps = {
  name: string;
  // Size, chunks and origin, when the document is in the list
  doc?: StoredDoc;
  // Passages to highlight (from an answer's sources) and which one to show first
  passages?: string[];
  focus?: number;
  onClose: () => void;
};

export function DocumentViewer({ name, doc, passages, focus = 0, onClose }: DocumentViewerProps) {
  const ext = extOf(name);
  const isText = ["md", "json", "csv", "txt"].includes(ext);
  const hasPassages = !!passages?.length;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Highlighting: where each passage was found, and which one is selected
  const contentRef = useRef<HTMLDivElement>(null);
  const marksRef = useRef<(HTMLElement | null)[]>([]);
  const [found, setFound] = useState<boolean[] | null>(null);
  const [pages, setPages] = useState<(number | null)[] | null>(null);
  const [active, setActive] = useState<number | null>(hasPassages ? focus : null);

  // Fetch the file with auth, then prepare it for the matching renderer
  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;

    fetchDocumentFile(name)
      .then(async (blob) => {
        if (ext === "pdf") {
          url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
          if (!cancelled) setLoaded({ blob, url });
          if (passages?.length) {
            const located = await locatePdfPages(name, passages).catch(() => passages.map(() => null));
            if (!cancelled) {
              setPages(located);
              setFound(located.map((p) => p !== null));
            }
          }
        } else {
          const text = isText ? await blob.text() : undefined;
          if (!cancelled) setLoaded({ blob, text });
        }
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Couldn't open this document."));
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [name, ext, isText, passages]);

  const select = useCallback((index: number) => {
    setActive(index);
    const root = contentRef.current;
    if (!root) return;
    setActivePassage(root, index);
    marksRef.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  // Called once the document's DOM exists (Word renders asynchronously)
  const handleRendered = useCallback(() => {
    const root = contentRef.current;
    if (!root || !passages?.length) return;
    // Development mode renders twice; don't wrap the same text again
    marksRef.current = root.querySelector("mark.passage-mark")
      ? passages.map((_, i) => root.querySelector<HTMLElement>(`mark[data-passage="${i}"]`))
      : highlightPassages(root, passages, ext === "csv");
    setFound(marksRef.current.map(Boolean));
    const first = marksRef.current[focus] ? focus : marksRef.current.findIndex(Boolean);
    if (first >= 0) select(first);
  }, [passages, ext, focus, select]);

  // Esc closes the viewer only, even when it sits on top of another modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function copy() {
    if (!loaded?.text) return;
    try {
      await navigator.clipboard.writeText(loaded.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  const meta = [
    ext.toUpperCase(),
    doc && formatSize(doc.size_bytes),
    doc && (doc.chunks > 0 ? `${doc.chunks.toLocaleString()} chunks` : "Not indexed"),
    doc?.origin === "sample" ? "Shared sample" : null,
  ].filter(Boolean);

  // PDFs jump to the selected passage's page
  const pdfPage = active !== null ? pages?.[active] : null;
  const pdfSrc = loaded?.url ? `${loaded.url}#page=${pdfPage ?? 1}` : undefined;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-2 backdrop-blur-sm animate-fade-up [animation-duration:200ms] sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview of ${name}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[92dvh] w-full max-w-[1280px] flex-col overflow-hidden rounded-3xl border border-white/60 bg-card/80 shadow-[0_40px_100px_-30px_rgba(15,23,42,0.55)] backdrop-blur-xl sm:h-[86dvh]"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3 sm:px-5">
          <TypeBadge name={name} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold tracking-tight sm:text-base" title={name}>{name}</h2>
            <p className="truncate text-xs text-ink-3">{meta.join(" · ")}</p>
          </div>

          <div className="flex items-center gap-1">
            {isText && loaded?.text !== undefined && (
              <ToolbarButton onClick={copy} label={copied ? "Copied" : "Copy"}>
                {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
              </ToolbarButton>
            )}
            {pdfSrc && (
              <ToolbarButton onClick={() => window.open(pdfSrc, "_blank", "noopener")} label="Open in new tab">
                <IconArrowRight size={15} className="-rotate-45" />
              </ToolbarButton>
            )}
            {loaded && (
              <ToolbarButton onClick={() => triggerDownload(loaded.blob, name)} label="Download">
                <IconDownload size={15} />
              </ToolbarButton>
            )}
            <span className="mx-1 h-6 w-px bg-line" />
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-ink-3 hover:bg-subtle hover:text-ink"
              aria-label="Close preview"
            >
              <IconX size={18} />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Document */}
          <div ref={contentRef} className="relative min-h-0 flex-1 bg-subtle/50">
            {error ? (
              <Centered>
                <span className="text-danger"><IconAlert size={22} /></span>
                <p className="mt-2 text-sm font-medium text-ink">Couldn&apos;t open this document</p>
                <p className="mt-1 text-xs text-ink-3">{error}</p>
              </Centered>
            ) : !loaded ? (
              <Centered>
                <Spinner className="text-brand" />
                <p className="mt-3 text-xs text-ink-3">Loading {name}…</p>
              </Centered>
            ) : ext === "pdf" ? (
              <iframe key={pdfSrc} src={pdfSrc} title={name} className="h-full w-full border-0 bg-white" />
            ) : (
              <Content ext={ext} loaded={loaded} onRendered={handleRendered} />
            )}
          </div>

          {/* Cited passages */}
          {hasPassages && (
            <aside className="flex max-h-[38%] shrink-0 flex-col border-t border-line/70 bg-card/60 lg:max-h-none lg:w-[340px] lg:border-t-0 lg:border-l">
              <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
                  Cited passages · {passages.length}
                </p>
                {found && (
                  <span className="text-[11px] text-ink-3">
                    {found.filter(Boolean).length} {ext === "pdf" ? "located" : "highlighted"}
                  </span>
                )}
              </div>
              <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-4">
                {passages.map((passage, i) => (
                  <li key={i}>
                    <button
                      onClick={() => select(i)}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        active === i
                          ? "border-brand/50 bg-brand-soft shadow-[0_0_0_3px_rgba(79,70,229,0.08)]"
                          : "border-line bg-card hover:border-brand/40"
                      }`}
                    >
                      <span className="mb-1 flex items-center gap-2 text-[11px]">
                        <span className={`font-mono font-semibold ${active === i ? "text-brand" : "text-ink-3"}`}>
                          #{i + 1}
                        </span>
                        {ext === "pdf" && pages?.[i] != null && (
                          <span className="rounded bg-subtle px-1.5 py-px font-medium text-ink-2 ring-1 ring-line">
                            Page {pages[i]}
                          </span>
                        )}
                        {found && !found[i] && <span className="text-amber">Not found in preview</span>}
                      </span>
                      <span className="line-clamp-4 block text-xs leading-5 text-ink-2">{passage}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </aside>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Memoised so highlighting (which edits the DOM directly) isn't undone by re-renders
const Content = memo(function Content({
  ext, loaded, onRendered,
}: { ext: string; loaded: Loaded; onRendered: () => void }) {
  useEffect(() => {
    if (ext !== "docx") onRendered();
  }, [ext, onRendered]);

  if (ext === "docx") return <DocxView blob={loaded.blob} onRendered={onRendered} />;
  if (ext === "csv") return <CsvView text={loaded.text ?? ""} />;
  if (ext === "json") return <JsonView text={loaded.text ?? ""} />;
  if (ext === "md") {
    return (
      <Scroll>
        <article className="mx-auto max-w-3xl rounded-2xl border border-line bg-card px-6 py-8 text-sm text-ink shadow-sm sm:px-10">
          <MarkdownContent>{loaded.text ?? ""}</MarkdownContent>
        </article>
      </Scroll>
    );
  }
  return <TextView text={loaded.text ?? ""} />;
});

function ToolbarButton({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-ink-2 hover:bg-subtle hover:text-ink"
    >
      {children}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center px-6 text-center">{children}</div>;
}

function Scroll({ children }: { children: ReactNode }) {
  return <div className="h-full overflow-auto p-4 sm:p-8">{children}</div>;
}

function DocxView({ blob, onRendered }: { blob: Blob; onRendered: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    import("docx-preview")
      .then(({ renderAsync }) =>
        renderAsync(blob, el, undefined, { className: "docx", inWrapper: true, breakPages: true }),
      )
      .then(() => {
        if (!cancelled) onRendered();
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      el.innerHTML = "";
    };
  }, [blob, onRendered]);

  if (failed) {
    return (
      <Centered>
        <p className="text-sm text-ink-2">This Word document couldn&apos;t be displayed. Use Download to open it.</p>
      </Centered>
    );
  }
  return <div ref={ref} className="docx-viewer h-full overflow-auto" />;
}

function TextView({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <Scroll>
      <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <pre className="grid grid-cols-[auto_1fr] font-mono text-[12.5px] leading-6">
          {lines.map((line, i) => (
            <LineRow key={i} n={i + 1}>{line || " "}</LineRow>
          ))}
        </pre>
      </div>
    </Scroll>
  );
}

function LineRow({ n, children }: { n: number; children: ReactNode }) {
  return (
    <>
      <span data-nohl className="border-r border-line-soft bg-subtle/60 px-3 text-right text-ink-3 select-none">{n}</span>
      <span className="px-4 break-words whitespace-pre-wrap text-ink">{children}</span>
    </>
  );
}

// Tokens: strings (keys end with a colon), literals, numbers
const JSON_TOKEN = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlightJson(line: string) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of line.matchAll(JSON_TOKEN)) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > last) parts.push(line.slice(last, index));
    const cls = token.startsWith('"')
      ? match[2] ? "text-brand font-medium" : "text-emerald-700"
      : /true|false|null/.test(token) ? "text-violet-600" : "text-amber";
    parts.push(<span key={index} className={cls}>{token}</span>);
    last = index + token.length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

function JsonView({ text }: { text: string }) {
  const pretty = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return null;
    }
  }, [text]);

  if (pretty === null) return <TextView text={text} />;

  return (
    <Scroll>
      <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
        <pre className="grid grid-cols-[auto_1fr] font-mono text-[12.5px] leading-6">
          {pretty.split("\n").map((line, i) => (
            <LineRow key={i} n={i + 1}>{highlightJson(line)}</LineRow>
          ))}
        </pre>
      </div>
    </Scroll>
  );
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function CsvView({ text }: { text: string }) {
  const rows = useMemo(() => parseCsv(text), [text]);
  if (rows.length === 0) return <Centered><p className="text-sm text-ink-3">This file is empty.</p></Centered>;

  const [header, ...body] = rows;
  const shown = body.slice(0, MAX_CSV_ROWS);

  return (
    <div className="flex h-full flex-col p-4 sm:p-6">
      <p className="mb-2 text-xs text-ink-3">
        {body.length.toLocaleString()} rows · {header.length} columns
        {body.length > MAX_CSV_ROWS && ` · showing the first ${MAX_CSV_ROWS.toLocaleString()}`}
      </p>
      <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-line bg-card shadow-sm">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-subtle">
            <tr>
              <th data-nohl className="border-b border-line px-3 py-2.5 text-right font-medium text-ink-3">#</th>
              {header.map((cell, i) => (
                <th key={i} className="border-b border-line px-3 py-2.5 font-semibold whitespace-nowrap text-ink">{cell}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, r) => (
              <tr key={r} className="odd:bg-card even:bg-canvas/70 hover:bg-brand-soft/50">
                <td data-nohl className="border-b border-line-soft px-3 py-2 text-right text-ink-3 tabular-nums">{r + 1}</td>
                {header.map((_, c) => (
                  <td key={c} className="max-w-[28rem] border-b border-line-soft px-3 py-2 align-top text-ink-2">{row[c] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
