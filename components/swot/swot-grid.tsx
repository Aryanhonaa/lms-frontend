import type { SwotFields } from "@/types/swot";

const CELLS = [
  {
    key: "strengths" as const,
    mark: "S",
    label: "Strengths",
    hint: "What does this trainee do well?",
    badge: "bg-emerald-600",
    dot: "bg-emerald-500",
    card: "bg-white ring-emerald-100",
    labelTone: "text-emerald-900",
    hintTone: "text-emerald-700/80",
  },
  {
    key: "weaknesses" as const,
    mark: "W",
    label: "Weaknesses",
    hint: "Where do they struggle?",
    badge: "bg-rose-600",
    dot: "bg-rose-500",
    card: "bg-white ring-rose-100",
    labelTone: "text-rose-900",
    hintTone: "text-rose-700/80",
  },
  {
    key: "opportunities" as const,
    mark: "O",
    label: "Opportunities",
    hint: "What could help them grow?",
    badge: "bg-sky-600",
    dot: "bg-sky-500",
    card: "bg-white ring-sky-100",
    labelTone: "text-sky-900",
    hintTone: "text-sky-700/80",
  },
  {
    key: "threats" as const,
    mark: "T",
    label: "Threats",
    hint: "What could hold them back?",
    badge: "bg-amber-500",
    dot: "bg-amber-500",
    card: "bg-white ring-amber-100",
    labelTone: "text-amber-950",
    hintTone: "text-amber-800/80",
  },
];

export function swotPoints(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[•·▪\-–—*]\s*/, "").trim())
    .filter(Boolean);
}

export function SwotReadGrid({
  value,
  hideNotes = false,
  notesLabel = "Notes",
  emptyLabel = "No SWOT yet.",
}: {
  value: Pick<SwotFields, "strengths" | "weaknesses" | "opportunities" | "threats" | "notes">;
  hideNotes?: boolean;
  notesLabel?: string;
  emptyLabel?: string;
}) {
  const empty = CELLS.every((cell) => !value[cell.key].trim()) && (hideNotes || !value.notes.trim());
  if (empty) {
    return <p className="text-sm text-slate-500">{emptyLabel}</p>;
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {CELLS.map((cell) => (
          <section key={cell.key} className={`rounded-2xl p-4 ring-1 ${cell.card}`}>
            <div className="flex items-center gap-2">
              <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-semibold text-white ${cell.badge}`}>
                {cell.mark}
              </span>
              <p className={`text-sm font-semibold ${cell.labelTone}`}>{cell.label}</p>
            </div>
            {swotPoints(value[cell.key]).length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No points yet</p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {swotPoints(value[cell.key]).map((point, index) => (
                  <li key={`${cell.key}-${index}`} className="flex gap-2 text-sm leading-6 text-slate-700">
                    <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${cell.dot}`} />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {!hideNotes && value.notes.trim() ? (
        <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
          <span className="font-medium text-slate-800">{notesLabel}. </span>
          {value.notes}
        </p>
      ) : null}
    </div>
  );
}

export function relativeSwotTime(iso: string): string {
  const delta = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.round(hours / 24);
  if (days < 30) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }
  return new Date(iso).toLocaleDateString();
}

export { CELLS as SWOT_CELLS };
