"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Headphones } from "lucide-react";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { SwotEditor } from "@/components/swot/swot-editor";
import { TrainerShell } from "@/components/trainer-shell";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { ProfileHeader } from "@/features/trainee-profile/profile-header";
import {
  ASSESSMENT_KINDS,
  EmptyNote,
  PROFILE_SECTIONS,
  ProfileTabs,
  RecordTable,
  Section,
  StatusPill,
  isProfileSection,
  kindLabel,
  shortDate,
  type ProfileRecordRow,
  type ProfileSectionId,
} from "@/features/trainee-profile/profile-ui";
import { getTraineeAudits } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { getEnrollmentProgress } from "@/lib/api/enrollments";
import { getTrainerSwot } from "@/lib/api/swot";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { AuditTraineeSummary } from "@/types/audit";
import type { ProgressView } from "@/types/progress";
import type { SwotBatchOption, TrainerSwotView } from "@/types/swot";

type EnrollmentProgress = {
  enrollmentId: string;
  enrolledAt: string;
  trainee: { id: string; name: string; email: string };
  batch: { id: string; name: string } | null;
  progress: ProgressView;
};

type ProgressItem = ProgressView["items"][number];

function where(item: ProgressItem): string {
  return item.dayTitle ? `${item.weekTitle} · ${item.dayTitle}` : item.weekTitle;
}

function TraineeDetail() {
  const { user } = useAuth();
  const params = useParams<{ traineeId: string }>();
  const searchParams = useSearchParams();
  const [section, setSection] = useState<ProfileSectionId>(() =>
    isProfileSection(searchParams.get("tab")) ? (searchParams.get("tab") as ProfileSectionId) : "courses",
  );
  const [view, setView] = useState<TrainerSwotView | null>(null);
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [courseState, setCourseState] = useState<{ key: string; rows: EnrollmentProgress[] } | null>(null);
  const [auditState, setAuditState] = useState<{ key: string; data: AuditTraineeSummary | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.traineeId) return;
    let cancelled = false;
    getTrainerSwot(params.traineeId, batchId || undefined)
      .then((payload) => {
        if (cancelled) return;
        setView(payload);
        setError(null);
        if (payload.batchId !== batchId) setBatchId(payload.batchId);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load trainee");
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, params.traineeId]);

  const families = useMemo(() => {
    const map = new Map<string, { id: string; name: string; swotBatchId: string; direct: boolean; courses: SwotBatchOption[] }>();
    for (const row of view?.batches ?? []) {
      const id = row.rootBatchId || row.id;
      const current = map.get(id);
      if (current) {
        current.courses.push(row);
        if (row.id === id) current.swotBatchId = row.id;
      } else {
        map.set(id, {
          id,
          name: row.rootBatchName || row.name,
          swotBatchId: row.id,
          direct: row.kind === "direct",
          courses: [row],
        });
      }
    }
    return [...map.values()];
  }, [view?.batches]);

  const activeId = batchId || view?.batchId || "";
  const active =
    families.find((family) => family.swotBatchId === activeId || family.courses.some((row) => row.id === activeId)) ??
    families[0];
  const courseKey = active?.courses.map((row) => row.enrollmentId).join(",") ?? "";

  useEffect(() => {
    if (!courseKey) return;
    let cancelled = false;
    Promise.all(courseKey.split(",").map((id) => getEnrollmentProgress(id).catch(() => null))).then((rows) => {
      if (!cancelled) {
        setCourseState({ key: courseKey, rows: rows.filter((row): row is EnrollmentProgress => row !== null) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [courseKey]);

  const auditScope = active?.swotBatchId ?? "";
  useEffect(() => {
    if (!params.traineeId || !auditScope) return;
    let cancelled = false;
    getTraineeAudits(params.traineeId, auditScope)
      .then((payload) => {
        if (!cancelled) setAuditState({ key: auditScope, data: payload });
      })
      .catch(() => {
        if (!cancelled) setAuditState({ key: auditScope, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [auditScope, params.traineeId]);

  const courses = courseState?.key === courseKey ? courseState.rows : null;
  const auditsReady = auditState?.key === auditScope;
  const audits = auditsReady ? auditState.data : null;

  const records = useMemo(() => {
    const rows: Array<ProgressItem & { key: string; courseTitle: string; programId: string; enrollmentId: string }> = [];
    for (const option of active?.courses ?? []) {
      const record = courses?.find((row) => row.enrollmentId === option.enrollmentId);
      for (const item of record?.progress.items ?? []) {
        rows.push({
          ...item,
          key: `${option.enrollmentId}:${item.id}`,
          courseTitle: option.programTitle,
          programId: option.programId,
          enrollmentId: option.enrollmentId,
        });
      }
    }
    return {
      assessments: rows.filter((row) => ASSESSMENT_KINDS.has(row.kind)),
      assignments: rows.filter((row) => row.kind === "ASSIGNMENT"),
    };
  }, [active?.courses, courses]);

  const assessmentRows: ProfileRecordRow[] = records.assessments.map((row) => ({
    key: row.key,
    title: row.title,
    kindLabel: kindLabel(row.kind),
    courseTitle: row.courseTitle,
    where: where(row),
    status: row.status,
    scoreLabel: row.score === null ? "—" : `${Math.round(row.score)}%`,
    lastActivity: row.completedAt,
  }));

  const assignmentRows: ProfileRecordRow[] = records.assignments.map((row) => ({
    key: row.key,
    title: row.title,
    courseTitle: row.courseTitle,
    where: where(row),
    status: row.status,
    scoreLabel: row.score === null ? "—" : `${row.score} pts`,
    lastActivity: row.completedAt,
  }));

  const stats = useMemo(() => {
    const loaded = courses ?? [];
    const progress =
      loaded.length === 0 ? null : Math.round(loaded.reduce((sum, row) => sum + row.progress.overall.percent, 0) / loaded.length);
    const scored = records.assessments.filter((row) => row.score !== null);
    const avg = scored.length === 0 ? null : Math.round(scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length);
    const passed = records.assessments.filter((row) => row.status === "PASSED" || row.status === "COMPLETED").length;
    const failed = records.assessments.filter((row) => row.status === "FAILED");
    const awaiting = [...records.assessments, ...records.assignments].filter((row) => row.status === "PENDING_REVIEW");
    const submitted = records.assignments.filter(
      (row) => row.status === "COMPLETED" || row.status === "PASSED" || row.status === "PENDING_REVIEW" || row.status === "FAILED",
    ).length;
    return { progress, avg, passed, failed, awaiting, submitted };
  }, [courses, records]);

  if (!user) return null;

  const multiCourse = (active?.courses.length ?? 0) > 1;
  const primaryCourse = active?.courses[0];
  const giveAssignmentHref =
    view && active && !active.direct && primaryCourse
      ? `/trainer/given-assignments/new?batchId=${active.swotBatchId}&traineeId=${view.trainee.id}&programId=${primaryCourse.programId}`
      : view && active?.direct
        ? `/trainer/given-assignments/new?scope=sales&traineeId=${view.trainee.id}`
        : null;

  const tabs = PROFILE_SECTIONS.map((item) => ({
    id: item.id,
    label: item.label,
    count:
      item.id === "assessments"
        ? records.assessments.length
        : item.id === "assignments"
          ? records.assignments.length
          : item.id === "audits"
            ? audits?.summary.total
            : item.id === "courses"
              ? active?.courses.length
              : undefined,
  }));

  return (
    <TrainerShell title={view?.trainee.name ?? "Trainee"} user={user} crumbLabel={view?.trainee.name}>
      <Link
        href="/trainer/trainees"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All trainees
      </Link>

      {error ? <ErrorState message={error} /> : null}
      {!view && !error ? <LoadingState label="Loading profile…" /> : null}

      {view && !active ? <EmptyNote>This person isn&apos;t enrolled in any course you train yet.</EmptyNote> : null}

      {view && active ? (
        <div className="space-y-5">
          <ProfileHeader
            name={view.trainee.name}
            email={view.trainee.email}
            roleLabel={active.direct ? "Sales Executive" : "Batch trainee"}
            roleTone={active.direct ? "sky" : "violet"}
            scopeLine={`${active.direct ? "Direct enrollment" : active.name} · ${active.courses.length} course${
              active.courses.length === 1 ? "" : "s"
            }`}
            batches={families.map((family) => ({
              id: family.swotBatchId,
              title: family.direct ? family.courses[0]?.programTitle ?? family.name : family.name,
              subtitle: family.direct
                ? "Direct enrollment"
                : `${family.courses.length} course${family.courses.length === 1 ? "" : "s"}`,
            }))}
            batchId={active.swotBatchId}
            onBatchChange={setBatchId}
            actions={
              <>
                <button type="button" className={secondaryButtonClass} onClick={() => setSection("swot")}>
                  Update SWOT
                </button>
                {giveAssignmentHref ? (
                  <Link href={giveAssignmentHref} className={primaryButtonClass}>
                    Give assignment
                  </Link>
                ) : null}
              </>
            }
            stats={{
              progress: stats.progress,
              progressHint: multiCourse ? `Average across ${active.courses.length} courses` : primaryCourse?.programTitle,
              avg: stats.avg,
              passed: stats.passed,
              assessmentsTotal: records.assessments.length,
              failedCount: stats.failed.length,
              submitted: stats.submitted,
              assignmentsTotal: records.assignments.length,
              auditsHint:
                audits && audits.summary.total > 0
                  ? `${audits.summary.total} audit${audits.summary.total === 1 ? "" : "s"}${
                      audits.summary.averageScore === null ? "" : ` · avg ${Math.round(audits.summary.averageScore)}%`
                    }`
                  : undefined,
            }}
          />

          {stats.failed.length > 0 || stats.awaiting.length > 0 ? (
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">Needs attention</p>
                {stats.awaiting.length > 0 ? (
                  <p>
                    {stats.awaiting.length} submission{stats.awaiting.length === 1 ? " is" : "s are"} waiting for your grade.{" "}
                    <Link href="/trainer/grading" className="font-medium underline underline-offset-2">
                      Open grading
                    </Link>
                  </p>
                ) : null}
                {stats.failed.length > 0 ? <p>Not passed: {stats.failed.map((row) => row.title).join(", ")}.</p> : null}
              </div>
            </div>
          ) : null}

          <ProfileTabs tabs={tabs} section={section} onChange={(id) => setSection(id as ProfileSectionId)} />

          {section === "courses" ? (
            <Section id="courses" title="Courses" description="Progress, current position, and outcome for each course.">
              {courses === null ? <LoadingState label="Loading courses…" /> : null}
              {courses !== null ? (
                <ul className="grid gap-4 lg:grid-cols-2">
                  {active.courses.map((option) => {
                    const record = courses.find((row) => row.enrollmentId === option.enrollmentId);
                    const progress = record?.progress;
                    const percent = progress ? Math.round(progress.overall.percent) : null;
                    const weeksDone =
                      progress?.weekProgress.filter((week) => week.status === "COMPLETED" || week.percent >= 100).length ?? 0;
                    return (
                      <li key={option.enrollmentId} className="flex flex-col rounded-xl p-4 ring-1 ring-slate-200">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{option.programTitle}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Enrolled {shortDate(record?.enrolledAt)}
                              {progress?.course.lastActivityAt ? ` · last active ${shortDate(progress.course.lastActivityAt)}` : ""}
                            </p>
                          </div>
                          {progress ? <CourseOutcomeBadge course={progress.course} progress={percent ?? 0} /> : null}
                        </div>
                        <div className="mt-4 flex items-center gap-3">
                          <div className="h-2 flex-1">
                            <ProgressBar value={percent ?? 0} tone="violet" size="md" />
                          </div>
                          <span className="w-12 text-right text-sm font-semibold text-slate-900 tabular-nums">
                            {percent === null ? "—" : `${percent}%`}
                          </span>
                        </div>
                        {progress ? (
                          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                            <div>
                              <dt className="text-xs text-slate-500">Weeks completed</dt>
                              <dd className="font-medium text-slate-900">
                                {weeksDone} of {progress.weekProgress.length}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-slate-500">Items completed</dt>
                              <dd className="font-medium text-slate-900">
                                {progress.overall.completedItems} of {progress.overall.completedItems + progress.overall.remainingItems}
                              </dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-xs text-slate-500">Currently on</dt>
                              <dd className="font-medium text-slate-900">
                                {progress.currentActivity
                                  ? `${progress.currentActivity.title} · ${progress.currentActivity.dayTitle ?? progress.currentActivity.weekTitle}`
                                  : progress.course.courseStatus === "FINISHED"
                                    ? "Course finished"
                                    : "Not started yet"}
                              </dd>
                            </div>
                            {progress.finalExam.configured ? (
                              <div className="col-span-2">
                                <dt className="text-xs text-slate-500">Final exam</dt>
                                <dd className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                                  <StatusPill status={progress.finalExam.status} />
                                  {progress.finalExam.score !== null && progress.finalExam.score !== undefined
                                    ? `${progress.finalExam.score}%`
                                    : progress.finalExam.eligible
                                      ? "Eligible to take"
                                      : (progress.finalExam.reason ?? "Not eligible yet")}
                                </dd>
                              </div>
                            ) : null}
                          </dl>
                        ) : (
                          <p className="mt-4 text-sm text-slate-500">Course details aren&apos;t available.</p>
                        )}
                        <Link
                          href={`/trainer/programs/${option.programId}/trainees/${option.enrollmentId}`}
                          className="mt-4 self-start text-sm font-medium text-violet-700 hover:text-violet-900"
                        >
                          Open course record →
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </Section>
          ) : null}

          {section === "assessments" ? (
            <Section
              id="assessments"
              title="Quizzes & exams"
              description="Best score and status for every quiz and exam."
              aside={<span className="text-sm text-slate-500">{assessmentRows.length} total</span>}
            >
              {courses === null ? (
                <LoadingState label="Loading results…" />
              ) : (
                <RecordTable rows={assessmentRows} showCourse={multiCourse} empty="No quizzes or exams on these courses yet." />
              )}
            </Section>
          ) : null}

          {section === "assignments" ? (
            <Section
              id="assignments"
              title="Assignments"
              description="Course assignment submissions and the points awarded."
              aside={<span className="text-sm text-slate-500">{assignmentRows.length} total</span>}
            >
              {courses === null ? (
                <LoadingState label="Loading assignments…" />
              ) : (
                <RecordTable rows={assignmentRows} showCourse={multiCourse} empty="No assignments on these courses yet." />
              )}
            </Section>
          ) : null}

          {section === "swot" ? (
            <Section
              id="swot"
              title="SWOT"
              description="One SWOT for this trainee across all batches and courses. Only trainers and admins can see it; each save keeps a version."
            >
              <SwotEditor
                key={`${view.trainee.id}:${view.latest?.id ?? "new"}`}
                traineeId={view.trainee.id}
                batchId={view.batchId}
                latest={view.latest}
                history={view.history}
                onSaved={() => {
                  void getTrainerSwot(view.trainee.id, view.batchId).then(setView);
                }}
              />
            </Section>
          ) : null}

          {section === "audits" ? (
            <Section
              id="audits"
              title="Audits"
              description="Call and chat audits with scores and feedback."
              aside={
                audits && audits.summary.total > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <Headphones className="h-3.5 w-3.5" />
                    {audits.summary.callCount} call · {audits.summary.chatCount} chat
                  </span>
                ) : null
              }
            >
              {!auditsReady ? <LoadingState label="Loading audits…" /> : null}
              {auditsReady && audits ? (
                <AuditHistoryPanel
                  key={`${view.trainee.id}:${active.swotBatchId}:${audits.summary.total}`}
                  traineeId={view.trainee.id}
                  traineeName={view.trainee.name}
                  batchId={active.swotBatchId}
                  batchName={active.name}
                  initial={audits}
                />
              ) : null}
              {auditsReady && !audits ? <EmptyNote>Audits aren&apos;t available for this enrollment.</EmptyNote> : null}
            </Section>
          ) : null}
        </div>
      ) : null}
    </TrainerShell>
  );
}

export default function TrainerTraineeDetailPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading profile…</p>}>
      <TraineeDetail />
    </Suspense>
  );
}
