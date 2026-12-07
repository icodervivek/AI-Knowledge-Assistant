"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MAX_SECONDS = 120;
const LEVEL_BARS = 28;

export type RecorderState = "idle" | "recording" | "processing";

// Records from the microphone, reporting elapsed time and a rolling input level
export function useVoiceRecorder(onRecorded: (audio: Blob, filename: string) => Promise<void>) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(LEVEL_BARS).fill(0));
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelledRef = useRef(false);
  const cleanupRef = useRef<() => void>(() => {});

  const teardown = useCallback(() => {
    cleanupRef.current();
    cleanupRef.current = () => {};
    recorderRef.current = null;
  }, []);

  useEffect(() => teardown, [teardown]);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice input isn't supported in this browser.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Microphone access was blocked. Allow it in your browser's site settings.");
      return;
    }

    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

    // Live input level for the waveform
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 512;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let frame = 0;
    let raf = 0;
    const tick = () => {
      if (frame++ % 4 === 0) {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const v of samples) sum += ((v - 128) / 128) ** 2;
        const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
        setLevels((prev) => [...prev.slice(1), level]);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS && recorder.state === "recording") recorder.stop();
    }, 250);

    cleanupRef.current = () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      audioContext.close().catch(() => {});
    };

    recorder.onstop = async () => {
      teardown();
      setLevels(Array(LEVEL_BARS).fill(0));
      if (cancelledRef.current || !chunks.length) {
        setState("idle");
        return;
      }
      setState("processing");
      const type = recorder.mimeType || "audio/webm";
      const ext = type.includes("mp4") ? "m4a" : "webm";
      try {
        await onRecorded(new Blob(chunks, { type }), `question.${ext}`);
      } finally {
        setState("idle");
      }
    };

    cancelledRef.current = false;
    recorderRef.current = recorder;
    setSeconds(0);
    setState("recording");
    recorder.start();
  }, [onRecorded, teardown]);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
  }, [stop]);

  return { state, seconds, levels, error, clearError: () => setError(null), start, stop, cancel, maxSeconds: MAX_SECONDS };
}
