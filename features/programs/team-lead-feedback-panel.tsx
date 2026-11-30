"use client";

import { useEffect, useState } from "react";
import { TeamLeadFeedbackActions } from "@/features/engagement/team-lead-feedback-actions";
import { listTrainerTeamLeadFeedback, type TeamLeadFeedbackItem } from "@/lib/api/team-lead";

export function TeamLeadFeedbackPanel({ programId }: { programId: string }) {
  const [rows, setRows] = useState<TeamLeadFeedbackItem[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    listTrainerTeamLeadFeedback(programId).then((payload) => setRows(payload.feedback)).catch(() => setRows([]));
  }, [programId, reloadKey]);

  if (!rows || rows.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5">
      <h2 className="text-base font-semibold text-slate-900">Team Lead feedback</h2>
      <p className="mt-1 text-sm text-slate-500">Comments from Team Leads who reviewed this course. Trainees cannot see them.</p>
      <ul className="mt-4 divide-y divide-slate-100">
        {rows.map((row) => (
          <li key={row.id} className="py-4 first:pt-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-900">
                {row.author?.name ?? "Team Lead"}
                {row.rating ? ` · ${row.rating}/5` : ""}
                {row.lesson?.title || row.quiz?.title ? ` · ${row.lesson?.title ?? row.quiz?.title}` : ""}
              </p>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{row.status.toLowerCase()}</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-700">{row.comment}</p>
            {row.reply ? <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">Reply: {row.reply}</p> : null}
            <TeamLeadFeedbackActions item={row} audience="trainer" onChanged={() => setReloadKey((value) => value + 1)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
