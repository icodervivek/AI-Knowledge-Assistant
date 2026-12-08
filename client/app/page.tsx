import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import {
  IconLogo, IconArrowRight, IconSearch, IconLayers, IconShield, IconQuote, IconChart, IconDownload,
  IconFile, IconCheck, IconUpload,
} from "./components/icons";

const PIPELINE = [
  {
    n: "01",
    title: "Ingest",
    body: "Documents are parsed, cleaned and split into overlapping chunks, then embedded with all-MiniLM-L6-v2.",
  },
  {
    n: "02",
    title: "Hybrid search",
    body: "Vector search in ChromaDB and BM25 keyword search each pull their top 20 candidates.",
  },
  {
    n: "03",
    title: "Fuse",
    body: "Reciprocal Rank Fusion merges both lists so exact terms and meaning both count.",
  },
  {
    n: "04",
    title: "Rerank",
    body: "A cross-encoder reads each question–passage pair and keeps the 5 most relevant.",
  },
  {
    n: "05",
    title: "Answer & verify",
    body: "The LLM drafts an answer from those passages, then a second pass checks it against them.",
  },
];

const FEATURES = [
  {
    icon: <IconSearch size={18} />,
    title: "Hybrid retrieval",
    body: "Meaning-based and keyword search together, so acronyms, IDs and paraphrases all land.",
  },
  {
    icon: <IconShield size={18} />,
    title: "Faithfulness check",
    body: "Every answer gets a second pass that strips claims the sources don't support.",
  },
  {
    icon: <IconQuote size={18} />,
    title: "Sources on every answer",
    body: "See which files an answer came from, and open the exact passages it was built on.",
  },
  {
    icon: <IconLayers size={18} />,
    title: "PII redaction",
    body: "Emails, phone numbers and other personal data are masked before an answer is shown.",
  },
  {
    icon: <IconDownload size={18} />,
    title: "Export to Word or Excel",
    body: "Turn a conversation into a .docx report or an .xlsx sheet in one click.",
  },
  {
    icon: <IconChart size={18} />,
    title: "Built-in evaluation",
    body: "Measure Recall@K and citation coverage from the logs to see how retrieval holds up.",
  },
];

const FORMATS = ["PDF", "DOCX", "TXT", "CSV", "JSON", "MD"];

export default function Home() {
  return (
    <div className="relative overflow-x-hidden bg-canvas text-ink">
      <Nav />
      <Hero />
      <Formats />
      <Pipeline />
      <Features />
      <Numbers />
      <Cta />
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-gradient text-white shadow-sm">
            <IconLogo size={16} />
          </span>
          <span className="text-sm font-semibold tracking-tight">AI Knowledge Assistant</span>
        </Link>
        <div className="ml-auto hidden items-center gap-6 text-sm text-ink-2 md:flex">
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#features" className="hover:text-ink">Features</a>
          <a href="#formats" className="hover:text-ink">Formats</a>
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Show when="signed-out">
            <Link
              href="/sign-up"
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas transition-colors hover:bg-brand"
            >
              Get started <IconArrowRight size={14} />
            </Link>
          </Show>
          <Show when="signed-in">
            <Link
              href="/chat"
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas transition-colors hover:bg-brand"
            >
              Open app <IconArrowRight size={14} />
            </Link>
            <UserButton />
          </Show>
        </div>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative">
      <div className="grain pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
      <div className="pointer-events-none absolute -top-32 left-[8%] h-[420px] w-[420px] rounded-full bg-brand/20 blur-3xl" />
      <div className="pointer-events-none absolute -top-20 right-[6%] h-[380px] w-[380px] rounded-full bg-violet/20 blur-3xl" />
      <div className="pointer-events-none absolute top-[45%] left-[40%] h-[300px] w-[300px] rounded-full bg-sky/15 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-24 lg:pb-28">
        <div className="animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card/70 px-3 py-1 text-xs font-medium text-ink-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" />
            Retrieval-augmented Q&amp;A over your own files
          </p>
          <h1 className="mt-6 font-display text-[3.2rem] leading-[1.02] tracking-tight sm:text-7xl">
            Answers you can <em className="text-brand-gradient pr-1">trace back</em> to the page.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-ink-2 sm:text-lg">
            Upload policies, manuals, notes or reports. Ask questions in plain language and get grounded answers,
            checked against the source and cited every time.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/chat"
              className="group inline-flex items-center gap-2 rounded-full bg-brand-gradient px-6 py-3 text-sm font-medium text-white shadow-[0_10px_30px_rgba(79,70,229,0.35)] transition-all hover:brightness-110"
            >
              Start asking
              <IconArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#how"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-6 py-3 text-sm font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
            >
              See how it works
            </a>
          </div>
        </div>

        <HeroMock />
      </div>
    </section>
  );
}

function HeroMock() {
  return (
    <div className="relative animate-fade-up [animation-delay:150ms]">
      <div className="absolute -inset-4 -z-10 rotate-2 rounded-[28px] bg-linear-to-br from-brand/15 via-violet/10 to-sky/15" />
      <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-[0_30px_80px_-20px_rgba(15,23,42,0.25)]">
        {/* Window chrome */}
        <div className="flex items-center gap-2 border-b border-line-soft px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="ml-3 flex items-center gap-1.5 text-[11px] text-ink-3">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> 7 documents indexed
          </span>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex justify-end">
            <p className="max-w-[80%] rounded-2xl rounded-br-md bg-brand-gradient px-4 py-2.5 text-sm text-white">
              What&apos;s our leave and work-from-home policy?
            </p>
          </div>

          <div className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <IconLogo size={14} />
            </span>
            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line-soft bg-canvas/60 px-4 py-3 text-sm leading-6">
              <p>
                Employees get <strong>20 paid leaves a year</strong> and can work from home{" "}
                <strong>twice a week</strong>.
              </p>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink-2 marker:text-ink-3">
                <li>Sick leave is applied for through the HR portal</li>
                <li>Emergency leave needs manager approval</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["hr_policy.json"].map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-2 py-0.5 text-[11px] text-ink-2"
                  >
                    <IconFile size={11} /> {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas/60 px-3 py-2.5 text-sm text-ink-3">
            <span className="flex-1">Ask a follow-up…</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-gradient text-white shadow-sm">
              <IconArrowRight size={13} className="-rotate-90" />
            </span>
          </div>
        </div>
      </div>

      {/* Floating chips */}
      <div className="absolute -left-3 top-24 hidden items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-lg sm:flex lg:-left-10">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-soft text-brand">
          <IconCheck size={13} />
        </span>
        <span>
          <span className="block font-medium">Verified</span>
          <span className="block text-ink-3">against 5 passages</span>
        </span>
      </div>
      <div className="absolute -right-3 bottom-20 hidden items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-xs shadow-lg sm:flex lg:-right-8">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-soft text-amber">
          <IconShield size={13} />
        </span>
        <span>
          <span className="block font-medium">PII redacted</span>
          <span className="block text-ink-3">before display</span>
        </span>
      </div>
    </div>
  );
}

function Formats() {
  return (
    <section id="formats" className="border-y border-line bg-subtle/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-8 sm:flex-row sm:px-6">
        <p className="shrink-0 text-xs font-semibold tracking-[0.12em] text-ink-3 uppercase">Works with</p>
        <ul className="flex flex-wrap items-center justify-center gap-2 sm:ml-auto sm:justify-end">
          {FORMATS.map((f) => (
            <li
              key={f}
              className="flex items-center gap-2 rounded-lg border border-line bg-card px-3.5 py-2 font-mono text-xs text-ink-2"
            >
              <IconFile size={13} className="text-brand" /> .{f.toLowerCase()}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Pipeline() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold tracking-[0.12em] text-brand uppercase">How it works</p>
        <h2 className="mt-3 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          Five stages between your question and a <em>grounded</em> answer.
        </h2>
        <p className="mt-4 text-ink-2">
          Most chatbots search once and hope. This pipeline casts a wide net, narrows it twice, then checks its own work.
        </p>
      </div>

      <div className="relative mt-14">
        {/* Animated connector on large screens */}
        <svg
          className="absolute top-6 right-[10%] left-[10%] hidden h-2 w-[80%] lg:block"
          preserveAspectRatio="none"
          viewBox="0 0 100 2"
          aria-hidden="true"
        >
          <line
            x1="0" y1="1" x2="100" y2="1"
            stroke="var(--color-brand)"
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeDasharray="4 8"
            vectorEffect="non-scaling-stroke"
            className="animate-flow"
          />
        </svg>

        <ol className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PIPELINE.map((step, i) => (
            <li key={step.n} className="relative flex flex-col">
              <span
                className={`relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border font-mono text-sm lg:mx-auto ${
                  i === PIPELINE.length - 1
                    ? "border-transparent bg-brand-gradient text-white shadow-[0_8px_20px_rgba(79,70,229,0.3)]"
                    : "border-line bg-card text-brand"
                }`}
              >
                {step.n}
              </span>
              <div className="mt-4 flex-1 rounded-2xl border border-line bg-card p-5">
                <h3 className="font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-2">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-ink text-canvas">
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <div className="flex flex-col gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#a5b4fc] uppercase">Features</p>
            <h2 className="mt-3 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
              Built to be <em className="text-[#a5b4fc]">trusted</em>, not just impressive.
            </h2>
          </div>
          <Link
            href="/chat"
            className="inline-flex items-center gap-2 self-start text-sm font-medium text-[#a5b4fc] hover:text-canvas md:ml-auto md:self-auto"
          >
            Try it on your files <IconArrowRight size={14} />
          </Link>
        </div>

        <div className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-ink p-7 transition-colors hover:bg-[#1e293b]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.06] text-[#a5b4fc] ring-1 ring-white/10">
                {f.icon}
              </span>
              <h3 className="mt-5 font-semibold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-canvas/65">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Numbers() {
  const stats = [
    { value: "20 → 5", label: "candidates narrowed to the passages that matter" },
    { value: "2", label: "LLM passes per answer: draft, then verify" },
    { value: "6", label: "file formats ingested out of the box" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
      <div className="grid gap-10 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.value} className="border-t border-ink pt-5">
            <p className="font-display text-6xl tracking-tight">{s.value}</p>
            <p className="mt-2 max-w-[16rem] text-sm text-ink-2">{s.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="px-4 pb-24 sm:px-6">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-brand-gradient px-6 py-16 text-center text-canvas sm:px-12 sm:py-20">
        <div className="grain pointer-events-none absolute inset-0 opacity-40 invert" />
        <div className="relative">
          <span className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas/10 ring-1 ring-canvas/20">
            <IconUpload size={20} />
          </span>
          <h2 className="mx-auto max-w-2xl font-display text-4xl leading-tight tracking-tight sm:text-5xl">
            Drop in a document. Ask your first question.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-canvas/75">
            Indexing takes seconds. Answers come with their sources attached.
          </p>
          <Link
            href="/chat"
            className="group mt-9 inline-flex items-center gap-2 rounded-full bg-canvas px-7 py-3.5 text-sm font-semibold text-brand transition-transform hover:-translate-y-0.5"
          >
            Open the assistant
            <IconArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-xs text-ink-3 sm:flex-row sm:px-6">
        <span className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-gradient text-white">
            <IconLogo size={12} />
          </span>
          AI Knowledge Assistant
        </span>
        <span className="sm:ml-auto">Next.js · FastAPI · ChromaDB · Groq</span>
      </div>
    </footer>
  );
}
