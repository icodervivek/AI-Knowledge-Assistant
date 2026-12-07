import { IconMenu, IconPlus } from "./icons";

type ChatHeaderProps = {
  online: boolean | null;
  onOpenSidebar: () => void;
  onNewChat: () => void;
  hasMessages: boolean;
  title: string;
};

export function ChatHeader({ online, onOpenSidebar, onNewChat, hasMessages, title }: ChatHeaderProps) {
  const status =
    online === null
      ? { label: "Connecting…", dot: "bg-ink-3" }
      : online
        ? { label: "Server online", dot: "bg-emerald-500" }
        : { label: "Server offline", dot: "bg-danger" };

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line bg-canvas/85 px-4 py-3 backdrop-blur sm:px-6">
      <button
        onClick={onOpenSidebar}
        className="rounded-lg p-2 text-ink-2 hover:bg-subtle lg:hidden"
        aria-label="Open sidebar"
      >
        <IconMenu size={18} />
      </button>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold tracking-tight" title={title}>{title}</h1>
        <p className="flex items-center gap-1.5 text-xs text-ink-3">
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${status.dot}`}>
            {online && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500 opacity-60" />}
          </span>
          {status.label}
        </p>
      </div>

      <button
        onClick={onNewChat}
        disabled={!hasMessages}
        className="ml-auto flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line disabled:hover:text-ink-2"
      >
        <IconPlus size={14} /> New chat
      </button>
    </header>
  );
}
