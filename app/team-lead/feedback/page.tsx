"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { listMyTeamLeadFeedback, type TeamLeadFeedbackItem } from "@/lib/api/team-lead";
import { useAuth } from "@/providers/auth-provider";

function statusClass(status: TeamLeadFeedbackItem["status"]): string {
  if (status === "RESOLVED") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  if (status === "ACKNOWLEDGED") return "bg-sky-50 text-sky-800 ring-sky-200";
  return "bg-amber-50 text-amber-800 ring-amber-200";
}

export default function MyFeedbackPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<TeamLeadFeedbackItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listMyTeamLeadFeedback()
      .then((payload) => setRows(payload.feedback))
      .catch(() => {
        setRows([]);
        setError("Unable to load your feedback.");
      });
  }, []);

  if (!user) return null;

  return (
    <TeamLeadShell title="My Feedback" user={user}>
      <p className="mb-4 max-w-2xl text-sm text-slate-500">
        Comments you left on courses. Trainers and admins can acknowledge them and reply. Trainees never see this.
      </p>
      {error ? <ErrorState message={error} /> : null}
      {rows === null && !error ? <LoadingState label="Loading feedback…" /> : null}
      {rows && rows.length === 0 ? <EmptyState title="No feedback yet" description="Open a course and leave a comment for the trainers who own it." /> : null}
      <ul className="space-y-3">
        {rows?.map((row) => (
          <li key={row.id} className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={row.course ? `/team-lead/courses/${row.course.id}` : "/team-lead/courses"} className="font-semibold text-slate-900 hover:text-violet-700">
                  {row.course?.title ?? "Course"}
                </Link>
                <p className="mt-1 text-sm leading-6 text-slate-700">{row.comment}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${statusClass(row.status)}`}>{row.status.toLowerCase()}</span>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {row.rating ? `${row.rating}/5 · ` : ""}
              {row.lesson?.title ?? row.quiz?.title ?? "Whole course"} · {new Date(row.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
            {row.reply ? (
              <p className="mt-3 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                {row.repliedBy ? `${row.repliedBy.name}: ` : ""}{row.reply}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </TeamLeadShell>
  );
}
