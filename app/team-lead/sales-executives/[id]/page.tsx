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
import { ApiClientError } from "@/lib/api/client";
import { salesJourney, type SalesProfile } from "@/lib/api/sales-executives";
import { useAuth } from "@/providers/auth-provider";

const TABS = [
  { id: "courses", label: "Courses" },
  { id: "assessments", label: "Quizzes & exams" },
  { id: "assignments", label: "Assignments" },
  { id: "swot", label: "SWOT" },
  { id: "audits", label: "Audits" },
  { id: "timeline", label: "Timeline" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function quizStatus(row: SalesProfile["quizzes"][number]): string {
  if (row.passed === true) return "PASSED";
  if (row.passed === false) return "FAILED";
  if (row.score === null) return "PENDING_REVIEW";
  return "COMPLETED";
}

function assignmentStatus(row: SalesProfile["assignments"][number]): string {
  const value = row.status.toUpperCase();
  if (value.includes("PENDING") || value.includes("REVIEW")) return "PENDING_REVIEW";
  if (value.includes("FAIL")) return "FAILED";
  if (value.includes("PASS") || value.includes("GRADE") || value.includes("COMPLETE")) return "COMPLETED";
  if (value.includes("SUBMIT")) return "SUBMITTED";
  return row.status || "SUBMITTED";
}

function SalesProfileDetail() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [batchId, setBatchId] = useState(search.get("batchId") ?? "");
  const [section, setSection] = useState<TabId>(() => {
    const tab = search.get("tab");
    return TABS.some((item) => item.id === tab) ? (tab as TabId) : "courses";
  });
  const [profile, setProfile] = useState<SalesProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    salesJourney(params.id, batchId || undefined)
      .then((payload) => {
        if (cancelled) return;
        setProfile(payload);
        setError(null);
        if (payload.batch && !batchId) setBatchId(payload.batch.id);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load this profile.");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, batchId]);

  const assessmentRows: ProfileRecordRow[] = useMemo(
    () =>
      (profile?.quizzes ?? []).map((row) => ({
        key: row.id,
        title: row.quiz.title,
        kindLabel: kindLabel(row.quiz.kind),
        courseTitle: row.programTitle,
        where: "—",
        status: quizStatus(row),
        scoreLabel: row.score === null ? "—" : `${Math.round(row.score)}%`,
        lastActivity: row.submittedAt,
      })),
    [profile?.quizzes],
  );

  const assignmentRows: ProfileRecordRow[] = useMemo(
    () =>
      (profile?.assignments ?? []).map((row) => ({
        key: `${row.kind}-${row.id}`,
        title: row.title,
        kindLabel: row.kind === "trainer" ? "Trainer assignment" : "Course assignment",
        where: row.isLate ? "Late" : "—",
        status: assignmentStatus(row),
        scoreLabel: row.score === null ? "—" : `${row.score} pts`,
        lastActivity: row.submittedAt,
      })),
    [profile?.assignments],
  );

  const stats = useMemo(() => {
    if (!profile) {
      return { progress: null, avg: null, passed: 0, failedCount: 0, submitted: 0 };
    }
    const progress =
      profile.courses.length === 0
        ? profile.summary.overallProgress
        : Math.round(profile.courses.reduce((sum, row) => sum + row.progress, 0) / profile.courses.length);
    const scored = profile.quizzes.filter((row) => row.score !== null);
    const avg = scored.length === 0 ? null : Math.round(scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length);
    const passed = profile.quizzes.filter((row) => row.passed === true).length;
    const failedCount = profile.quizzes.filter((row) => row.passed === false).length;
    const submitted = profile.assignments.filter((row) => Boolean(row.submittedAt)).length;
    return { progress, avg, passed, failedCount, submitted };
  }, [profile]);

  if (!user) return null;

  const multiCourse = (profile?.courses.length ?? 0) > 1;
  const tabs = TABS.map((item) => ({
    id: item.id,
    label: item.label,
    count:
      item.id === "assessments"
        ? profile?.quizzes.length
        : item.id === "assignments"
          ? profile?.assignments.length
          : item.id === "audits"
            ? profile?.audits.length
            : item.id === "courses"
              ? profile?.courses.length
              : item.id === "swot"
                ? profile?.swot.length
                : undefined,
  }));

  return (
    <TeamLeadShell title={profile?.person.name ?? "Profile"} user={user} crumbLabel={profile?.person.name ?? "Profile"}>
      <Link
        href="/team-lead/sales-executives"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Sales Executives
      </Link>

      {error ? <ErrorState message={error} /> : null}
      {!profile && !error ? <LoadingState label="Loading profile…" /> : null}

      {profile ? (
        <div className="space-y-5">
          <ProfileHeader
            name={profile.person.name}
            email={profile.person.email}
            roleLabel="Sales Executive"
            roleTone="sky"
            scopeLine={
              profile.batch
                ? `${profile.batch.name}${profile.batch.code ? ` · ${profile.batch.code}` : ""}${
                    profile.handover ? ` · handed over ${shortDate(profile.handover.handedOverAt)}` : ""
                  }`
                : profile.source === "HANDOVER"
                  ? "Handed over"
                  : "Direct enrollment"
            }
            batches={profile.batches.map((batch) => ({
              id: batch.id,
              title: batch.name,
              subtitle: batch.id === profile.batch?.id ? "Current batch" : undefined,
            }))}
            batchId={batchId || profile.batch?.id || profile.batches[0]?.id || ""}
            onBatchChange={setBatchId}
            stats={{
              progress: stats.progress,
              progressHint: multiCourse
                ? `Average across ${profile.courses.length} courses`
                : profile.courses[0]?.title,
              avg: stats.avg,
              passed: stats.passed,
              assessmentsTotal: profile.quizzes.length,
              failedCount: stats.failedCount,
              submitted: stats.submitted,
              assignmentsTotal: profile.assignments.length,
              auditsHint:
                profile.audits.length > 0
                  ? `${profile.audits.length} audit${profile.audits.length === 1 ? "" : "s"}`
                  : undefined,
            }}
          />

          <ProfileTabs tabs={tabs} section={section} onChange={(id) => setSection(id as TabId)} />

          {section === "courses" ? (
            <Section id="courses" title="Courses" description="Progress and outcome for each enrolled course.">
              {profile.courses.length === 0 ? (
                <EmptyNote>No courses yet.</EmptyNote>
              ) : (
                <ul className="grid gap-4 lg:grid-cols-2">
                  {profile.courses.map((course) => (
                    <li key={course.programId} className="flex flex-col rounded-xl p-4 ring-1 ring-slate-200">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{course.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {course.joinedAt ? `Joined ${shortDate(course.joinedAt)}` : "Enrolled"}
                            {(course.trainers ?? []).length > 0
                              ? ` · ${(course.trainers ?? []).map((row) => row.name).join(", ")}`
                              : ""}
                          </p>
                        </div>
                        <StatusPill status={course.outcome || course.status || "IN_PROGRESS"} />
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
                          <dd className="font-medium text-slate-900">
                            {course.completedItems ?? course.lessons.filter((row) => row.status === "COMPLETED").length}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Certificate</dt>
                          <dd className="font-medium text-slate-900">
                            {course.certificate ? course.certificate.certificateId : "Not issued"}
                          </dd>
                        </div>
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
            <Section id="swot" title="SWOT" description="Read-only SWOT history for this person.">
              <ReadonlySwot history={profile.swot} />
            </Section>
          ) : null}

          {section === "audits" ? (
            <Section
              id="audits"
              title="Audits"
              description="Call and chat audits recorded by trainers."
              aside={
                profile.audits.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <Headphones className="h-3.5 w-3.5" />
                    {profile.audits.length} total
                  </span>
                ) : null
              }
            >
              {profile.audits.length === 0 ? (
                <EmptyNote>No audits recorded yet.</EmptyNote>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {profile.audits.map((row) => (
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

          {section === "timeline" ? (
            <Section id="timeline" title="Timeline" description="Key moments from this profile.">
              {profile.timeline.length === 0 ? (
                <EmptyNote>No timeline events yet.</EmptyNote>
              ) : (
                <ol className="space-y-3">
                  {profile.timeline.map((row, index) => (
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

export default function SalesProfilePage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading profile…</p>}>
      <SalesProfileDetail />
    </Suspense>
  );
}
