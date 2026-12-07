import Link from "next/link";
import type { ReactNode } from "react";
import { IconLogo, IconCheck, IconFile, IconShield } from "./icons";

const POINTS = [
  "Answers drawn only from your own documents",
  "Every answer checked against its sources",
  "Personal data redacted before it's shown",
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[1fr_1.1fr]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:flex-col">
        <div className="grain pointer-events-none absolute inset-0 opacity-30 invert" />
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-sky/30 blur-3xl" />

        <Link href="/" className="relative flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <IconLogo size={18} />
          </span>
          <span className="text-sm font-semibold tracking-tight">AI Knowledge Assistant</span>
        </Link>

        <div className="relative my-auto max-w-md">
          <h2 className="font-display text-5xl leading-[1.05] tracking-tight">
            Answers you can <em>trace back</em> to the page.
          </h2>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-sm text-white/85">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <IconCheck size={13} />
                </span>
                {p}
              </li>
            ))}
          </ul>

          {/* Mini answer card */}
          <div className="mt-10 rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur">
            <p className="text-sm leading-6">
              Employees get <strong>20 paid leaves a year</strong> and can work from home twice a week.
            </p>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-white/80">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
                <IconFile size={11} /> hr_policy.json
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5">
                <IconShield size={11} /> Verified
              </span>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-white/60">Next.js · FastAPI · ChromaDB · Groq</p>
      </aside>

      {/* Form */}
      <main className="flex flex-col items-center justify-center px-4 py-12 sm:px-6">
        <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-gradient text-white">
            <IconLogo size={18} />
          </span>
          <span className="text-sm font-semibold tracking-tight">AI Knowledge Assistant</span>
        </Link>
        {children}
      </main>
    </div>
  );
}
