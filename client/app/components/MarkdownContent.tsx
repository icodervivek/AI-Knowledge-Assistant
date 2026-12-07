import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function MarkdownContent({ children }: { children: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-7">{children}</p>,
        h1: ({ children }) => <h1 className="mt-4 mb-2 text-lg font-semibold tracking-tight">{children}</h1>,
        h2: ({ children }) => <h2 className="mt-4 mb-2 text-base font-semibold tracking-tight">{children}</h2>,
        h3: ({ children }) => <h3 className="mt-3 mb-1.5 text-sm font-semibold text-ink-2">{children}</h3>,
        ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 marker:text-ink-3">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 marker:text-ink-3">{children}</ol>,
        li: ({ children }) => <li className="leading-7 text-ink-2">{children}</li>,
        strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
        em: ({ children }) => <em className="text-brand">{children}</em>,
        a: ({ children, href }) => (
          <a href={href} target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
            {children}
          </a>
        ),
        pre: ({ children }) => (
          <pre className="mb-3 overflow-x-auto rounded-lg border border-line bg-canvas px-4 py-3 text-[0.8rem] leading-6">
            {children}
          </pre>
        ),
        code: ({ children, className }) =>
          className?.includes("language-") ? (
            <code className="font-mono text-brand">{children}</code>
          ) : (
            <code className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[0.8rem] text-brand">
              {children}
            </code>
          ),
        blockquote: ({ children }) => (
          <blockquote className="my-3 border-l-2 border-brand pl-4 text-ink-2 italic">{children}</blockquote>
        ),
        hr: () => <hr className="my-4 border-line" />,
        table: ({ children }) => (
          <div className="mb-3 overflow-x-auto rounded-lg border border-line">
            <table className="w-full border-collapse text-[0.85rem]">{children}</table>
          </div>
        ),
        th: ({ children }) => (
          <th className="border-b border-line bg-canvas px-3 py-2 text-left font-semibold">{children}</th>
        ),
        td: ({ children }) => <td className="border-b border-line-soft px-3 py-2 text-ink-2">{children}</td>,
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
