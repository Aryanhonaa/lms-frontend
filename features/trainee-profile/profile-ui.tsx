import type { ReactNode } from "react";

export const ASSESSMENT_KINDS = new Set(["PRACTICE_QUIZ", "WEEKLY_QUIZ", "WEEKLY_EXAM", "FINAL_EXAM"]);

export const PROFILE_SECTIONS = [
  { id: "courses", label: "Courses" },
  { id: "assessments", label: "Quizzes & exams" },
  { id: "assignments", label: "Assignments" },
  { id: "swot", label: "SWOT" },
  { id: "audits", label: "Audits" },
] as const;

export type ProfileSectionId = (typeof PROFILE_SECTIONS)[number]["id"];

export function isProfileSection(value: string | null): value is ProfileSectionId {
  return PROFILE_SECTIONS.some((section) => section.id === value);
}

const STATUS: Record<string, { label: string; tone: string }> = {
  LOCKED: { label: "Locked", tone: "bg-slate-100 text-slate-500" },
  AVAILABLE: { label: "Not started", tone: "bg-slate-100 text-slate-600" },
  IN_PROGRESS: { label: "In progress", tone: "bg-sky-50 text-sky-800" },
  COMPLETED: { label: "Completed", tone: "bg-emerald-50 text-emerald-800" },
  PASSED: { label: "Passed", tone: "bg-emerald-50 text-emerald-800" },
  FAILED: { label: "Not passed", tone: "bg-red-50 text-red-700" },
  PENDING_REVIEW: { label: "Awaiting grade", tone: "bg-amber-50 text-amber-800" },
  SUBMITTED: { label: "Submitted", tone: "bg-sky-50 text-sky-800" },
  GRADED: { label: "Graded", tone: "bg-emerald-50 text-emerald-800" },
  PRESENT: { label: "Present", tone: "bg-emerald-50 text-emerald-800" },
  ABSENT: { label: "Absent", tone: "bg-red-50 text-red-700" },
  LATE: { label: "Late", tone: "bg-amber-50 text-amber-800" },
};

export function StatusPill({ status }: { status: string }) {
  const meta = STATUS[status] ?? {
    label: status.replaceAll("_", " ").toLowerCase(),
    tone: "bg-slate-100 text-slate-600",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.tone}`}>
      {meta.label}
    </span>
  );
}

export function kindLabel(kind: string): string {
  if (kind === "FINAL_EXAM") return "Final exam";
  if (kind === "WEEKLY_EXAM") return "Exam";
  if (kind === "PRACTICE_QUIZ") return "Practice quiz";
  if (kind === "WEEKLY_QUIZ") return "Quiz";
  return kind.replaceAll("_", " ").toLowerCase();
}

export function shortDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function Kpi({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/70">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Section({
  id,
  title,
  description,
  aside,
  children,
}: {
  id: string;
  title: string;
  description: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} role="tabpanel" className="rounded-2xl bg-white ring-1 ring-slate-950/5">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
        {aside}
      </header>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
}

export type ProfileRecordRow = {
  key: string;
  title: string;
  kindLabel?: string;
  courseTitle?: string;
  where?: string;
  status: string;
  scoreLabel: string;
  lastActivity?: string | null;
};

export function RecordTable({
  rows,
  showCourse,
  empty,
}: {
  rows: ProfileRecordRow[];
  showCourse: boolean;
  empty: string;
}) {
  if (rows.length === 0) {
    return <EmptyNote>{empty}</EmptyNote>;
  }
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          <tr className="border-b border-slate-100">
            <th className="px-5 pb-2 font-medium">Title</th>
            {showCourse ? <th className="px-3 pb-2 font-medium">Course</th> : null}
            <th className="px-3 pb-2 font-medium">Where</th>
            <th className="px-3 pb-2 font-medium">Status</th>
            <th className="px-3 pb-2 text-right font-medium">Score</th>
            <th className="px-5 pb-2 text-right font-medium">Last activity</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.key} className="align-top">
              <td className="px-5 py-3">
                <p className="font-medium text-slate-900">{row.title}</p>
                {row.kindLabel ? <p className="text-xs text-slate-500">{row.kindLabel}</p> : null}
              </td>
              {showCourse ? <td className="px-3 py-3 text-slate-600">{row.courseTitle ?? "—"}</td> : null}
              <td className="px-3 py-3 text-slate-600">{row.where ?? "—"}</td>
              <td className="px-3 py-3">
                <StatusPill status={row.status} />
              </td>
              <td className="px-3 py-3 text-right font-medium text-slate-900 tabular-nums">{row.scoreLabel}</td>
              <td className="px-5 py-3 text-right text-slate-500 whitespace-nowrap">{shortDate(row.lastActivity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type ProfileTab = {
  id: string;
  label: string;
  count?: number;
};

export function ProfileTabs({
  tabs,
  section,
  onChange,
}: {
  tabs: ProfileTab[];
  section: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Profile sections"
      className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-slate-950/5"
    >
      {tabs.map((item) => {
        const selected = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={item.id}
            onClick={() => onChange(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              selected ? "bg-violet-600 text-white shadow-sm" : "text-slate-600 hover:bg-violet-50 hover:text-violet-800"
            }`}
          >
            {item.label}
            {item.count !== undefined && item.count > 0 ? (
              <span
                className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                  selected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
