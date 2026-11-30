const KATHMANDU = "Asia/Kathmandu";

export function formatKathmandu(value: string | null): string {
  if (!value) {
    return "No due date";
  }
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: KATHMANDU,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function dueBadge(value: string | null, done: boolean): { label: string; className: string } | null {
  if (!value || done) {
    return null;
  }
  const due = new Date(value).getTime();
  const now = Date.now();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: KATHMANDU, year: "numeric", month: "2-digit", day: "2-digit" });
  if (day.format(new Date(value)) === day.format(new Date())) {
    return { label: "Due today", className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200" };
  }
  if (due < now) {
    return { label: "Overdue", className: "bg-red-50 text-red-700 ring-1 ring-red-200" };
  }
  return null;
}
