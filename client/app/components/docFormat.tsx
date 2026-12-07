// Shared helpers for showing documents by type

const TYPE_STYLES: Record<string, string> = {
  pdf: "bg-red-50 text-red-600 ring-red-100",
  docx: "bg-blue-50 text-blue-600 ring-blue-100",
  csv: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  json: "bg-amber-50 text-amber-600 ring-amber-100",
  md: "bg-violet-50 text-violet-600 ring-violet-100",
  txt: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function extOf(name: string) {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TypeBadge({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  const ext = extOf(name);
  const box = size === "lg" ? "h-10 w-10 rounded-xl text-[10px]" : "h-8 w-8 rounded-lg text-[9px]";
  return (
    <span
      className={`flex shrink-0 items-center justify-center font-bold tracking-wide uppercase ring-1 ${box} ${
        TYPE_STYLES[ext] ?? TYPE_STYLES.txt
      }`}
    >
      {ext.slice(0, 4)}
    </span>
  );
}
