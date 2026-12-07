"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage, transcribeAudio } from "../lib/api";
import { IconCheck, IconMic, IconSend, IconStop, IconX, Spinner } from "./icons";
import { useVoiceRecorder } from "./useVoiceRecorder";

type ChatInputProps = {
  question: string;
  onChange: (value: string) => void;
  onAsk: () => void;
  onStop: () => void;
  loading: boolean;
};

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function ChatInput({ question, onChange, onAsk, onStop, loading }: ChatInputProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Put the transcript in the box so it can be checked before sending
  const questionRef = useRef(question);
  useEffect(() => { questionRef.current = question; }, [question]);
  const handleRecorded = useCallback(async (audio: Blob, filename: string) => {
    try {
      const text = await transcribeAudio(audio, filename);
      // Silence often comes back as just punctuation
      if (!/[\p{L}\p{N}]/u.test(text)) {
        setVoiceError("Didn't catch anything. Try speaking a little closer to the mic.");
        return;
      }
      const current = questionRef.current.trim();
      onChange(current ? `${current} ${text}` : text);
      requestAnimationFrame(() => ref.current?.focus());
    } catch (error) {
      setVoiceError(getErrorMessage(error, "Couldn't transcribe the recording."));
    }
  }, [onChange]);

  const voice = useVoiceRecorder(handleRecorded);
  const recording = voice.state === "recording";
  const transcribing = voice.state === "processing";

  // Grow the textarea with its content, up to a cap
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [question]);

  // Return focus to the box once an answer finishes
  useEffect(() => {
    if (!loading) ref.current?.focus();
  }, [loading]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!loading && question.trim()) onAsk();
    }
  }

  const canSend = !loading && !transcribing && question.trim().length > 0;
  const error = voiceError ?? voice.error;

  return (
    <div className="shrink-0 px-4 pt-2 pb-4 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div
          className={`flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-[0_6px_24px_rgba(15,23,42,0.06)] transition-shadow ${
            recording
              ? "border-danger/40 shadow-[0_0_0_4px_rgba(220,38,38,0.08)]"
              : "border-line focus-within:border-brand/60 focus-within:shadow-[0_0_0_4px_rgba(79,70,229,0.08)]"
          }`}
        >
          {recording ? (
            <div className="flex h-10 flex-1 items-center gap-3 px-3" aria-live="polite">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inset-0 animate-ping rounded-full bg-danger opacity-60" />
                <span className="relative h-2.5 w-2.5 rounded-full bg-danger" />
              </span>
              <span className="w-10 shrink-0 font-mono text-xs text-ink-2 tabular-nums">{formatTime(voice.seconds)}</span>
              <span className="flex h-7 flex-1 items-center gap-[3px] overflow-hidden" aria-hidden="true">
                {voice.levels.map((level, i) => (
                  <span
                    key={i}
                    className="w-[3px] flex-1 rounded-full bg-brand/70 transition-[height] duration-100"
                    style={{ height: `${Math.max(12, level * 100)}%` }}
                  />
                ))}
              </span>
              <span className="hidden shrink-0 text-[11px] text-ink-3 sm:inline">
                Listening… max {formatTime(voice.maxSeconds)}
              </span>
            </div>
          ) : (
            <textarea
              ref={ref}
              value={question}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={transcribing ? "Transcribing your question…" : "Ask anything about your documents…"}
              disabled={transcribing}
              rows={1}
              aria-label="Your question"
              data-gramm="false"
              data-gramm_editor="false"
              data-enable-grammarly="false"
              className="max-h-[200px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-6 outline-none placeholder:text-ink-3 focus-visible:outline-none disabled:opacity-60"
            />
          )}

          {recording ? (
            <>
              <button
                onClick={voice.cancel}
                aria-label="Cancel recording"
                title="Cancel"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:bg-subtle hover:text-ink"
              >
                <IconX size={18} />
              </button>
              <button
                onClick={voice.stop}
                aria-label="Finish recording"
                title="Done"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger text-white transition-all hover:brightness-110"
              >
                <IconCheck size={18} />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => { setVoiceError(null); voice.clearError(); voice.start(); }}
                disabled={loading || transcribing}
                aria-label="Ask with your voice"
                title="Ask with your voice"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-3 transition-colors hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-3"
              >
                {transcribing ? <Spinner className="text-brand" /> : <IconMic size={18} />}
              </button>
              {loading ? (
                <button
                  onClick={onStop}
                  aria-label="Stop answering"
                  title="Stop"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-white transition-all hover:bg-ink-2"
                >
                  <IconStop size={16} />
                </button>
              ) : (
                <button
                  onClick={onAsk}
                  disabled={!canSend}
                  aria-label="Send question"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-none disabled:bg-subtle disabled:ring-1 disabled:ring-line disabled:text-ink-3"
                >
                  <IconSend size={18} />
                </button>
              )}
            </>
          )}
        </div>

        {error ? (
          <p className="mt-2 flex items-center justify-center gap-2 text-center text-[11px] text-danger">
            {error}
            <button
              onClick={() => { setVoiceError(null); voice.clearError(); }}
              className="font-semibold underline underline-offset-2"
            >
              Dismiss
            </button>
          </p>
        ) : (
          <p className="mt-2 text-center text-[11px] text-ink-3">
            <kbd className="font-sans">Enter</kbd> to send · <kbd className="font-sans">Shift + Enter</kbd> for a new line · mic to speak
          </p>
        )}
      </div>
    </div>
  );
}
