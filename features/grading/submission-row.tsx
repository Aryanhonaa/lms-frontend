import { UserAvatar } from "@/components/user-avatar";
import { StatusChip } from "@/features/grading/status-chip";

export function formatExact(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelative(value: string | null): string {
  if (!value) return "—";
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatExact(value);
}

const reviewButtonClass =
  "inline-flex items-center justify-center rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition duration-150 hover:bg-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600";

const viewButtonClass =
  "inline-flex items-center justify-center rounded-xl border border-[#e8e4f2] bg-white px-3.5 py-2 text-sm font-semibold text-[#1b1630] transition duration-150 hover:border-violet-300 hover:bg-violet-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600";

export function SubmissionRow({
  name,
  avatarUrl,
  title,
  meta,
  batch,
  when,
  late,
  pending,
  statusLabel,
  statusTone,
  onReview,
}: {
  name: string;
  avatarUrl?: string | null;
  title: string;
  meta?: string;
  batch: string;
  when: string | null;
  late?: boolean;
  pending: boolean;
  statusLabel: string;
  statusTone: "pending" | "graded" | "partial";
  onReview: () => void;
}) {
  return (
    <article className="rounded-2xl border border-[#e8e4f2] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(40,20,90,0.06)] transition duration-150 hover:border-violet-400">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onReview}>
          <UserAvatar name={name} avatarUrl={avatarUrl} size="row" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#1b1630]">{name}</p>
            <p className="truncate text-sm text-[#6d6785] underline-offset-2 group-hover:underline">{title}</p>
          </div>
        </button>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">{batch}</span>
          <div className="min-w-24 text-sm">
            <p className="font-medium text-[#1b1630]">{formatRelative(when)}</p>
            <p className="text-xs text-[#6d6785]">{formatExact(when)}{late ? " · late" : ""}</p>
          </div>
          {!pending ? <StatusChip label={statusLabel} tone={statusTone} /> : null}
          <button type="button" className={pending ? reviewButtonClass : viewButtonClass} onClick={onReview}>
            {pending ? "Review" : "View answers"}
          </button>
        </div>
      </div>
      {meta ? <p className="mt-2 pl-[52px] text-xs text-[#6d6785]">{meta}</p> : null}
    </article>
  );
}
