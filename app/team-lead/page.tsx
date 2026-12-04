"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, MessageSquare, Users } from "lucide-react";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { ErrorState } from "@/components/ui/empty-state";
import { listMyTeamLeadFeedback, listMyTrainees, type MyTraineesPage } from "@/lib/api/team-lead";
import { cardClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";

export default function TeamLeadDashboardPage() {
  const { user } = useAuth();
  const [roster, setRoster] = useState<MyTraineesPage | null>(null);
  const [feedbackCount, setFeedbackCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listMyTrainees({})
      .then((payload) => {
        setRoster(payload);
        setError(null);
      })
      .catch(() => setError("Unable to load your trainees."));
    listMyTeamLeadFeedback().then((payload) => setFeedbackCount(payload.feedback.length)).catch(() => setFeedbackCount(0));
  }, []);

  if (!user) return null;

  const completed = roster?.trainees.filter((row) => row.outcome === "PASSED" || row.completion >= 100).length ?? 0;

  return (
    <TeamLeadShell title="Dashboard" user={user} hideHeader>
      <div className="mb-6">
        <p className="text-sm text-slate-500">Welcome back{user.teamName?.trim() ? ` · ${user.teamName.trim()}` : ""}</p>
        <h1 className="mt-1 text-[1.65rem] font-semibold tracking-tight text-slate-900">{user.name.split(" ")[0]}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
          Trainees appear here after training hands them over. You can read their full journey and approved course materials. Nothing here can be graded or edited.
        </p>
      </div>
      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/team-lead/trainees" className={`${cardClass} p-5 transition hover:-translate-y-0.5`}>
          <Users className="h-5 w-5 text-violet-600" />
          <p className="mt-3 text-sm text-slate-500">On your team</p>
          <p className="mt-1 text-3xl font-semibold">{roster ? roster.total : "…"}</p>
        </Link>
        <div className={`${cardClass} p-5`}>
          <p className="text-sm text-slate-500">Completed journeys</p>
          <p className="mt-1 text-3xl font-semibold">{roster ? completed : "…"}</p>
          <p className="mt-2 text-xs text-slate-400">Passed or at 100% in the handed-over batch</p>
        </div>
        <Link href="/team-lead/feedback" className={`${cardClass} p-5 transition hover:-translate-y-0.5`}>
          <MessageSquare className="h-5 w-5 text-violet-600" />
          <p className="mt-3 text-sm text-slate-500">Feedback you sent</p>
          <p className="mt-1 text-3xl font-semibold">{feedbackCount ?? "…"}</p>
        </Link>
      </div>
      <section className={`${cardClass} mt-6 overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Recent handovers</h2>
          <Link href="/team-lead/trainees" className="inline-flex items-center gap-1 text-sm font-medium text-violet-700">
            All trainees <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <ul className="divide-y divide-slate-100">
          {roster?.trainees.slice(0, 5).map((row) => (
            <li key={row.handoverId}>
              <Link href={`/team-lead/trainees/${row.trainee.id}?batchId=${row.batch.id}`} className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                <div>
                  <p className="font-medium text-slate-900">{row.trainee.name}</p>
                  <p className="text-sm text-slate-500">{row.batch.name} · {row.programs.join(", ")}</p>
                </div>
                <span className="text-sm font-medium text-slate-700">{Math.round(row.completion)}%</span>
              </Link>
            </li>
          ))}
          {roster && roster.trainees.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-slate-500">No trainees have been handed over yet.</li>
          ) : null}
        </ul>
      </section>
      <Link href="/team-lead/courses" className={`${cardClass} mt-4 flex items-center justify-between p-5`}>
        <span className="flex items-center gap-3">
          <BookOpen className="h-5 w-5 text-violet-600" />
          <span>
            <span className="block font-medium">Browse approved courses</span>
            <span className="text-sm text-slate-500">Lessons, videos, and files. Quizzes stay hidden. Read only.</span>
          </span>
        </span>
        <ArrowRight className="h-4 w-4 text-slate-400" />
      </Link>
    </TeamLeadShell>
  );
}
