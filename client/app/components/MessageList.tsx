"use client";

import { useState, type RefObject } from "react";
import type { Message } from "../types";
import {
  IconLogo, IconCopy, IconCheck, IconAlert, IconClock, IconChevron, IconFile, IconRefresh, IconArrowRight, IconSearch,
} from "./icons";
import { MarkdownContent } from "./MarkdownContent";

const SUGGESTIONS = [
  "Summarize the company overview in three bullet points",
  "What are the steps in the code review process?",
  "How do I set up my development environment?",
  "How many paid leaves do employees get?",
];

type MessageListProps = {
  messages: Message[];
  onSuggest: (question: string) => void;
  onRetry: (message: Message) => void;
  onOpenSource: OpenSource;
  bottomRef: RefObject<HTMLDivElement | null>;
};

// Opens a file in the viewer with the answer's passages from it highlighted
type OpenSource = (name: string, passages?: string[], focus?: number) => void;

export function MessageList({ messages, onSuggest, onRetry, onOpenSource, bottomRef }: MessageListProps) {
  if (messages.length === 0) return <EmptyState onSuggest={onSuggest} />;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-6" aria-live="polite">
      <div className="mx-auto max-w-3xl space-y-8">
        {messages.map((message) => (
          <div key={message.id} className="space-y-3">
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-gradient px-4 py-2.5 text-sm leading-6 whitespace-pre-wrap text-white shadow-[0_4px_14px_rgba(79,70,229,0.25)] sm:max-w-[75%]">
                {message.question}
              </div>
            </div>
            <AnswerCard message={message} onRetry={onRetry} onOpenSource={onOpenSource} />
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

function AnswerCard({
  message, onRetry, onOpenSource,
}: { message: Message; onRetry: (m: Message) => void; onOpenSource: OpenSource }) {
  const [copied, setCopied] = useState(false);
  const [showPassages, setShowPassages] = useState(false);

  // Passages grouped by file; older saved answers don't have them
  function passagesFrom(source: string) {
    return message.passages?.filter((p) => p.source === source).map((p) => p.text);
  }

  function openPassage(index: number) {
    const passage = message.passages?.[index];
    if (!passage) return;
    const same = message.passages!.filter((p) => p.source === passage.source);
    onOpenSource(passage.source, same.map((p) => p.text), same.indexOf(passage));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand ring-1 ring-line">
        <IconLogo size={16} />
      </span>

      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line bg-card px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {message.standaloneQuestion && isRewritten(message) && (
          <p className="mb-3 flex items-start gap-1.5 text-xs text-ink-3">
            <IconSearch size={12} className="mt-0.5 shrink-0" />
            <span>
              Searched for <span className="font-medium text-ink-2">&ldquo;{message.standaloneQuestion}&rdquo;</span>
            </span>
          </p>
        )}

        {message.status === "pending" && <ThinkingSteps stage={message.stage} />}

        {message.status === "error" && (
          <div className="flex items-start gap-3 text-sm">
            <span className="mt-0.5 text-danger"><IconAlert /></span>
            <div className="flex-1">
              <p className="font-medium text-danger">Couldn&apos;t get an answer</p>
              <p className="mt-0.5 text-ink-2">{message.error}</p>
              <button
                onClick={() => onRetry(message)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-2 hover:border-brand hover:text-brand"
              >
                <IconRefresh size={13} /> Try again
              </button>
            </div>
          </div>
        )}

        {(message.status === "streaming" || message.status === "done") && (
          <div className="text-sm text-ink">
            <MarkdownContent>{message.answer}</MarkdownContent>
            {message.status === "streaming" && (
              <span className="ml-0.5 inline-block h-4 w-[3px] translate-y-0.5 animate-blink bg-brand" />
            )}
          </div>
        )}

        {message.status === "done" && (
          <>
            {message.citations.length > 0 && (
              <div className="mt-4 border-t border-line-soft pt-3">
                <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Sources</p>
                <div className="flex flex-wrap gap-1.5">
                  {message.citations.map((c) => {
                    const count = passagesFrom(c)?.length ?? 0;
                    return (
                      <button
                        key={c}
                        onClick={() => onOpenSource(c, passagesFrom(c), 0)}
                        className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs text-ink-2 transition-colors hover:border-brand/50 hover:bg-brand-soft hover:text-brand"
                        title={count ? `Open ${c} with ${count} highlighted passage${count > 1 ? "s" : ""}` : `Open ${c}`}
                      >
                        <IconFile size={12} />
                        <span className="truncate">{c}</span>
                        {count > 0 && (
                          <span className="rounded-full bg-white px-1.5 text-[10px] font-semibold text-ink-3 ring-1 ring-line group-hover:text-brand">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showPassages && message.retrievedChunks && (
              <ol className="mt-3 space-y-2">
                {message.retrievedChunks.map((chunk, i) => {
                  const source = message.passages?.[i]?.source;
                  const body = (
                    <>
                      <span className="mb-1 flex items-center gap-2">
                        <span className="font-mono text-[11px] text-brand">#{i + 1}</span>
                        {source && (
                          <span className="inline-flex min-w-0 items-center gap-1 text-[11px] text-ink-3 group-hover:text-brand">
                            <IconFile size={11} />
                            <span className="truncate">{source}</span>
                          </span>
                        )}
                      </span>
                      {chunk.length > 420 ? `${chunk.slice(0, 420)}…` : chunk}
                    </>
                  );
                  return (
                    <li key={i}>
                      {source ? (
                        <button
                          onClick={() => openPassage(i)}
                          className="group block w-full rounded-lg border border-line-soft bg-canvas px-3 py-2.5 text-left text-xs leading-5 text-ink-2 transition-colors hover:border-brand/40 hover:bg-brand-soft/40"
                          title={`Show this passage in ${source}`}
                        >
                          {body}
                        </button>
                      ) : (
                        <div className="rounded-lg border border-line-soft bg-canvas px-3 py-2.5 text-xs leading-5 text-ink-2">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
              <button onClick={copy} className="inline-flex items-center gap-1.5 hover:text-brand">
                {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
                {copied ? "Copied" : "Copy"}
              </button>
              {!!message.retrievedChunks?.length && (
                <button
                  onClick={() => setShowPassages((v) => !v)}
                  className="inline-flex items-center gap-1 hover:text-brand"
                  aria-expanded={showPassages}
                >
                  <IconChevron size={13} open={showPassages} />
                  {showPassages ? "Hide" : "Show"} {message.retrievedChunks.length} passages
                </button>
              )}
              {message.stopped && (
                <span className="rounded bg-subtle px-1.5 py-0.5 font-medium text-ink-2 ring-1 ring-line">Stopped</span>
              )}
              {message.latencyMs !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  <IconClock size={13} />
                  {(message.latencyMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const STEPS = [
  { stage: "rewriting", label: "Understanding your follow-up" },
  { stage: "searching", label: "Searching your documents" },
  { stage: "drafting", label: "Drafting an answer" },
  { stage: "verifying", label: "Checking it against the sources" },
] as const;

function isRewritten(message: Message) {
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return norm(message.standaloneQuestion ?? "") !== norm(message.question);
}

function ThinkingSteps({ stage }: { stage?: Message["stage"] }) {
  // The rewrite step only happens for follow-ups
  const steps = stage === "rewriting" ? STEPS : STEPS.slice(1);
  const current = Math.max(0, steps.findIndex((s) => s.stage === stage));

  return (
    <ol className="space-y-2 text-sm" aria-live="polite">
      {steps.map((step, i) => (
        <li
          key={step.stage}
          className={`flex items-center gap-2.5 transition-colors ${
            i < current ? "text-ink-3" : i === current ? "text-ink" : "text-ink-3/60"
          }`}
        >
          <span className="flex h-4 w-4 items-center justify-center">
            {i < current ? (
              <IconCheck size={14} className="text-emerald-600" />
            ) : i === current ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-brand border-t-transparent" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-line" />
            )}
          </span>
          {step.label}
          {i === current && "…"}
        </li>
      ))}
    </ol>
  );
}

function EmptyState({ onSuggest }: { onSuggest: (q: string) => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10 sm:px-6">
      <div className="w-full max-w-2xl animate-fade-up text-center">
        <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-[0_8px_24px_rgba(79,70,229,0.25)]">
          <IconLogo size={22} />
        </span>
        <h2 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          What would you like to <em className="text-brand-gradient pr-1">know?</em>
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-ink-2">
          Ask in plain language. Every answer is drawn from your uploaded documents and lists its sources.
        </p>

        <div className="mt-8 grid gap-2 text-left sm:grid-cols-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => onSuggest(s)}
              className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm text-ink-2 transition-all hover:-translate-y-0.5 hover:border-brand hover:text-ink hover:shadow-[0_6px_20px_rgba(15,23,42,0.06)]"
            >
              <span>{s}</span>
              <span className="shrink-0 text-ink-3 transition-colors group-hover:text-brand">
                <IconArrowRight size={14} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
