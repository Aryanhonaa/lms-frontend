"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Headphones } from "lucide-react";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ProfileHeader } from "@/features/trainee-profile/profile-header";
import {
  EmptyNote,
  ProfileTabs,
  RecordTable,
  Section,
  StatusPill,
  kindLabel,
  shortDate,
  type ProfileRecordRow,
} from "@/features/trainee-profile/profile-ui";
import { ReadonlySwot } from "@/features/trainee-profile/readonly-swot";
import { getTraineeJourney, type TraineeJourney } from "@/lib/api/team-lead";
import { useAuth } from "@/providers/auth-provider";

const TABS = [
  { id: "courses", label: "Courses" },
  { id: "assessments", label: "Quizzes & exams" },
  { id: "assignments", label: "Assignments" },
  { id: "swot", label: "SWOT" },
  { id: "audits", label: "Audits" },
  { id: "attendance", label: "Attendance" },
  { id: "timeline", label: "Timeline" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function quizStatus(row: TraineeJourney["quizzes"][number]): string {
  if (row.passed === true) return "PASSED";
  if (row.passed === false) return "FAILED";
  if (row.score === null) return "PENDING_REVIEW";
  return "COMPLETED";
}

function assignmentStatus(row: TraineeJourney["assignments"][number]): string {
  const value = row.status.toUpperCase();
  if (value.includes("PENDING") || value.includes("REVIEW")) return "PENDING_REVIEW";
  if (value.includes("FAIL")) return "FAILED";
  if (value.includes("PASS") || value.includes("GRADE") || value.includes("COMPLETE")) return "COMPLETED";
  if (value.includes("SUBMIT")) return "SUBMITTED";
  return row.status || "SUBMITTED";
}

function minutes(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}

function TraineeJourneyDetail() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [batchId, setBatchId] = useState(search.get("batchId") ?? "");
  const [section, setSection] = useState<TabId>(() => {
    const tab = search.get("tab");
    return TABS.some((item) => item.id === tab) ? (tab as TabId) : "courses";
  });
  const [journey, setJourney] = useState<TraineeJourney | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    getTraineeJourney(params.id, batchId || undefined)
      .then((payload) => {
        if (cancelled) return;
        setJourney(payload);
        setError(null);
        if (!batchId) setBatchId(payload.batch.id);
      })
      .catch(() => {
        if (!cancelled) setError("This trainee is not on your team for that batch.");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, batchId]);

  const assessmentRows: ProfileRecordRow[] = useMemo(
    () =>
      (journey?.quizzes ?? []).map((row) => ({
        key: row.id,
        title: row.quiz.title,
        kindLabel: kindLabel(row.quiz.kind),
        courseTitle: row.programTitle,
        where: "—",
        status: quizStatus(row),
        scoreLabel: row.score === null ? "—" : `${Math.round(row.score)}%`,
        lastActivity: row.submittedAt,
      })),
    [journey?.quizzes],
  );

  const assignmentRows: ProfileRecordRow[] = useMemo(
    () =>
      (journey?.assignments ?? []).map((row) => ({
        key: `${row.kind}-${row.id}`,
        title: row.title,
        kindLabel: row.kind === "trainer" ? "Trainer assignment" : "Course assignment",
        courseTitle: undefined,
        where: row.isLate ? "Late" : "—",
        status: assignmentStatus(row),
        scoreLabel: row.score === null ? "—" : `${row.score} pts`,
        lastActivity: row.submittedAt,
      })),
    [journey?.assignments],
  );

  const stats = useMemo(() => {
    if (!journey) {
      return { progress: null, avg: null, passed: 0, failedCount: 0, submitted: 0 };
    }
    const progress =
      journey.courses.length === 0
        ? null
        : Math.round(journey.courses.reduce((sum, row) => sum + row.progress, 0) / journey.courses.length);
    const scored = journey.quizzes.filter((row) => row.score !== null);
    const avg = scored.length === 0 ? null : Math.round(scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length);
    const passed = journey.quizzes.filter((row) => row.passed === true).length;
    const failedCount = journey.quizzes.filter((row) => row.passed === false).length;
    const submitted = journey.assignments.filter((row) => Boolean(row.submittedAt)).length;
    return { progress, avg, passed, failedCount, submitted };
  }, [journey]);

  if (!user) return null;

  const multiCourse = (journey?.courses.length ?? 0) > 1;
  const tabs = TABS.map((item) => ({
    id: item.id,
    label: item.label,
    count:
      item.id === "assessments"
        ? journey?.quizzes.length
        : item.id === "assignments"
          ? journey?.assignments.length
          : item.id === "audits"
            ? journey?.audits.length
            : item.id === "courses"
              ? journey?.courses.length
              : item.id === "swot"
                ? journey?.swot.length
                : undefined,
  }));

  return (
    <TeamLeadShell title={journey?.trainee.name ?? "Trainee"} user={user} crumbLabel={journey?.trainee.name ?? "Journey"}>
      <Link
        href="/team-lead/trainees"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All trainees
      </Link>

      {error ? <ErrorState message={error} /> : null}
      {!journey && !error ? <LoadingState label="Loading profile…" /> : null}

      {journey ? (
        <div className="space-y-5">
          <ProfileHeader
            name={journey.trainee.name}
            email={journey.trainee.email}
            roleLabel="Batch trainee"
            scopeLine={`${journey.batch.name}${journey.batch.code ? ` · ${journey.batch.code}` : ""} · handed over ${shortDate(journey.handover.handedOverAt)}`}
            batches={journey.batches.map((batch) => ({
              id: batch.id,
              title: batch.name,
              subtitle: batch.id === journey.batch.id ? "Current batch" : undefined,
            }))}
            batchId={batchId || journey.batch.id}
            onBatchChange={setBatchId}
            stats={{
              progress: stats.progress,
              progressHint: multiCourse
                ? `Average across ${journey.courses.length} courses`
                : journey.courses[0]?.program.title,
              avg: stats.avg,
              passed: stats.passed,
              assessmentsTotal: journey.quizzes.length,
              failedCount: stats.failedCount,
              submitted: stats.submitted,
              assignmentsTotal: journey.assignments.length,
              auditsHint:
                journey.audits.length > 0
                  ? `${journey.audits.length} audit${journey.audits.length === 1 ? "" : "s"}`
                  : undefined,
            }}
          />

          <ProfileTabs tabs={tabs} section={section} onChange={(id) => setSection(id as TabId)} />

          {section === "courses" ? (
            <Section id="courses" title="Courses" description="Progress and outcome for each course on this handover.">
              {journey.courses.length === 0 ? (
                <EmptyNote>No courses on this handover.</EmptyNote>
              ) : (
                <ul className="grid gap-4 lg:grid-cols-2">
                  {journey.courses.map((course) => (
                    <li key={course.program.id} className="flex flex-col rounded-xl p-4 ring-1 ring-slate-200">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{course.program.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">Joined {shortDate(course.joinedAt)}</p>
                        </div>
                        <StatusPill status={course.outcome || course.status} />
                      </div>
                      <div className="mt-4 flex items-center gap-3">
                        <div className="h-2 flex-1">
                          <ProgressBar value={Math.round(course.progress)} tone="violet" size="md" />
                        </div>
                        <span className="w-12 text-right text-sm font-semibold text-slate-900 tabular-nums">
                          {Math.round(course.progress)}%
                        </span>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <div>
                          <dt className="text-xs text-slate-500">Items completed</dt>
                          <dd className="font-medium text-slate-900">{course.completedItems}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Certificate</dt>
                          <dd className="font-medium text-slate-900">
                            {course.certificate ? course.certificate.certificateId : "Not issued"}
                          </dd>
                        </div>
                        {course.certificate ? (
                          <div className="col-span-2">
                            <dt className="text-xs text-slate-500">Final score</dt>
                            <dd className="font-medium text-slate-900">
                              {course.certificate.finalScore}% · issued {shortDate(course.certificate.issuedAt)}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          ) : null}

          {section === "assessments" ? (
            <Section
              id="assessments"
              title="Quizzes & exams"
              description="Submitted quiz and exam results."
              aside={<span className="text-sm text-slate-500">{assessmentRows.length} total</span>}
            >
              <RecordTable rows={assessmentRows} showCourse={multiCourse} empty="No quizzes or exams submitted yet." />
            </Section>
          ) : null}

          {section === "assignments" ? (
            <Section
              id="assignments"
              title="Assignments"
              description="Course and trainer assignment submissions."
              aside={<span className="text-sm text-slate-500">{assignmentRows.length} total</span>}
            >
              <RecordTable rows={assignmentRows} showCourse={false} empty="No assignments submitted yet." />
            </Section>
          ) : null}

          {section === "swot" ? (
            <Section id="swot" title="SWOT" description="Read-only SWOT history for this trainee.">
              <ReadonlySwot history={journey.swot} />
            </Section>
          ) : null}

          {section === "audits" ? (
            <Section
              id="audits"
              title="Audits"
              description="Call and chat audits recorded by trainers."
              aside={
                journey.audits.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <Headphones className="h-3.5 w-3.5" />
                    {journey.audits.length} total
                  </span>
                ) : null
              }
            >
              {journey.audits.length === 0 ? (
                <EmptyNote>No audits recorded yet.</EmptyNote>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {journey.audits.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">
                          {row.type} · {row.trainer.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">{shortDate(row.date)}</p>
                        {row.feedback ? <p className="mt-2 text-sm text-slate-600">{row.feedback}</p> : null}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 tabular-nums">
                        {row.score === null ? "—" : `${row.score}${row.maxScore ? ` / ${row.maxScore}` : ""}`}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          ) : null}

          {section === "attendance" ? (
            <Section id="attendance" title="Attendance" description="Session attendance and sign-in activity.">
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Sessions</h3>
                  {journey.attendance.tracked ? (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {journey.attendance.records.map((row) => (
                        <li
                          key={`${row.title}-${row.startsAt}`}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <span className="font-medium text-slate-900">{row.title}</span>
                          <span className="text-sm text-slate-500">{shortDate(row.startsAt)}</span>
                          <StatusPill status={row.status} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-slate-500">Attendance is not tracked for this batch yet.</p>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Sign-in activity</h3>
                  {journey.attendance.usage.filter((row) => row.durationSeconds >= 60).length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No sign-ins longer than a minute.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100 text-sm">
                      {journey.attendance.usage
                        .filter((row) => row.durationSeconds >= 60)
                        .map((row) => (
                          <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                            <span className="text-slate-800">{shortDate(row.startedAt)}</span>
                            <span className="text-slate-600">{minutes(row.durationSeconds)}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            </Section>
          ) : null}

          {section === "timeline" ? (
            <Section id="timeline" title="Timeline" description="Key moments from this trainee's journey.">
              {journey.timeline.length === 0 ? (
                <EmptyNote>No timeline events yet.</EmptyNote>
              ) : (
                <ol className="space-y-3">
                  {journey.timeline.map((row, index) => (
                    <li key={`${row.at}-${index}`} className="flex gap-3 text-sm">
                      <span className="w-28 shrink-0 text-slate-500">{shortDate(row.at)}</span>
                      <span className="font-medium text-slate-900">{row.label}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          ) : null}
        </div>
      ) : null}
    </TeamLeadShell>
  );
}

export default function TraineeJourneyPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading profile…</p>}>
      <TraineeJourneyDetail />
    </Suspense>
  );
}
