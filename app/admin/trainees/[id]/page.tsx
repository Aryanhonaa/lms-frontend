"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Headphones } from "lucide-react";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ResultDialog } from "@/components/ui/result-dialog";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { AdminPageHeader } from "@/features/admin/page-header";
import {
  DeleteUserDialog,
  USER_DELETED_NOTICE_KEY,
  deleteUserButtonClass,
  type DeletableUser,
} from "@/features/admin/delete-user-dialog";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { TeamLeadHandoverDialog } from "@/features/batch-tracker/team-lead-handover-dialog";
import { ReassignHandoverDialog, RevokeHandoverDialog } from "@/features/batch-tracker/handover-manage-dialogs";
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
import { ReadonlySwot } from "@/features/trainee-profile/readonly-swot";
import { getAdminTrainee, type AdminTraineeProgram } from "@/lib/api/admin";
import { getTraineeAudits } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { getAdminTraineeSwot } from "@/lib/api/swot";
import { listTraineeHandovers, type TeamLeadHandover } from "@/lib/api/team-lead";
import { canDeleteRole } from "@/lib/auth/create-user-schema";
import { primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { AdminDirectoryUser } from "@/types/admin";
import type { AuditTraineeSummary } from "@/types/audit";
import type { ProgressView } from "@/types/progress";
import type { AdminSwotView } from "@/types/swot";

type BatchGroup = {
  id: string;
  name: string;
  courses: AdminTraineeProgram[];
  percent: number;
};

type SectionId = ProfileSectionId | "handover";

function groupByBatch(programs: AdminTraineeProgram[]): BatchGroup[] {
  const groups = new Map<string, BatchGroup>();
  for (const row of programs) {
    const id = row.batch?.id ?? "none";
    const existing = groups.get(id);
    if (existing) {
      existing.courses.push(row);
    } else {
      groups.set(id, { id, name: row.batch?.name ?? "Direct enrollment", courses: [row], percent: 0 });
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    percent: Math.round(group.courses.reduce((sum, row) => sum + row.progress.overall.percent, 0) / group.courses.length),
  }));
}

function where(item: ProgressView["items"][number]): string {
  return item.dayTitle ? `${item.weekTitle} · ${item.dayTitle}` : item.weekTitle;
}

function initialSection(value: string | null): SectionId {
  if (value === "handover") return "handover";
  return isProfileSection(value) ? value : "courses";
}

function AdminTraineeDetail() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [section, setSection] = useState<SectionId>(() => initialSection(searchParams.get("tab")));
  const [trainee, setTrainee] = useState<AdminDirectoryUser | null>(null);
  const [programs, setPrograms] = useState<AdminTraineeProgram[] | null>(null);
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [swot, setSwot] = useState<AdminSwotView | null>(null);
  const [auditState, setAuditState] = useState<{ key: string; data: AuditTraineeSummary | null } | null>(null);
  const [handovers, setHandovers] = useState<TeamLeadHandover[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DeletableUser | null>(null);
  const [leadHandover, setLeadHandover] = useState(false);
  const [manageHandover, setManageHandover] = useState<{ action: "revoke" | "reassign"; row: TeamLeadHandover } | null>(null);
  const [handoverReload, setHandoverReload] = useState(0);
  const [handoverNotice, setHandoverNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    getAdminTrainee(params.id)
      .then((payload) => {
        if (cancelled) return;
        setTrainee(payload.trainee);
        setPrograms(payload.programs);
        setError(null);
        const first = payload.programs.find((row) => row.batch)?.batch?.id ?? payload.programs[0]?.batch?.id ?? "none";
        setBatchId((current) => current || first);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load trainee.");
      });
    getAdminTraineeSwot(params.id)
      .then((payload) => {
        if (!cancelled) setSwot(payload);
      })
      .catch(() => {
        if (!cancelled) setSwot(null);
      });
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  useEffect(() => {
    if (!params.id) return;
    listTraineeHandovers(params.id)
      .then((payload) => setHandovers(payload.handovers))
      .catch(() => setHandovers([]));
  }, [params.id, leadHandover, handoverReload]);

  const batches = useMemo(() => groupByBatch(programs ?? []), [programs]);
  const active = batches.find((group) => group.id === batchId) ?? batches[0] ?? null;
  const auditScope = active && active.id !== "none" ? active.id : "";

  useEffect(() => {
    if (!params.id || !auditScope) {
      return;
    }
    let cancelled = false;
    getTraineeAudits(params.id, auditScope, "admin")
      .then((payload) => {
        if (!cancelled) setAuditState({ key: auditScope, data: payload });
      })
      .catch(() => {
        if (!cancelled) setAuditState({ key: auditScope, data: null });
      });
    return () => {
      cancelled = true;
    };
  }, [auditScope, params.id]);

  const auditsReady = !auditScope || auditState?.key === auditScope;
  const audits = auditScope && auditState?.key === auditScope ? auditState.data : null;

  const records = useMemo(() => {
    const rows: Array<ProgressView["items"][number] & { key: string; courseTitle: string }> = [];
    for (const course of active?.courses ?? []) {
      for (const item of course.progress.items) {
        rows.push({
          ...item,
          key: `${course.enrollmentId}:${item.id}`,
          courseTitle: course.progress.program.title,
        });
      }
    }
    const assessments = rows.filter((row) => ASSESSMENT_KINDS.has(row.kind));
    const assignments = rows.filter((row) => row.kind === "ASSIGNMENT");
    return { assessments, assignments };
  }, [active?.courses]);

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
    const loaded = active?.courses ?? [];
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
  }, [active?.courses, records]);

  const batchHandovers = handovers.filter((row) => !active || active.id === "none" || row.batch.id === active.id);
  const multiCourse = (active?.courses.length ?? 0) > 1;
  const primaryCourse = active?.courses[0];

  const tabs = [
    ...PROFILE_SECTIONS.map((item) => ({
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
                : item.id === "swot"
                  ? swot?.history.length
                  : undefined,
    })),
    { id: "handover", label: "Handover", count: batchHandovers.length || undefined },
  ];

  if (!user) return null;

  return (
    <>
      <AdminPageHeader
        title={trainee?.name ?? "Trainee"}
        subtitle={trainee?.email}
        crumbLabel={trainee?.name}
        actions={
          user && trainee && canDeleteRole(user.role, trainee.role) && user.id !== trainee.id ? (
            <button type="button" className={deleteUserButtonClass} onClick={() => setPendingDelete(trainee)}>
              Delete User
            </button>
          ) : null
        }
      />

      <Link href="/admin/trainees" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900">
        <ArrowLeft className="h-4 w-4" />
        All trainees
      </Link>

      {error ? <ErrorState message={error} /> : null}
      {programs === null && !error ? <LoadingState label="Loading profile…" /> : null}

      {trainee && programs && programs.length === 0 ? (
        <EmptyNote>This trainee is not enrolled in any course yet.</EmptyNote>
      ) : null}

      {trainee && programs && active ? (
        <div className="space-y-5">
          <ProfileHeader
            name={trainee.name}
            email={trainee.email}
            roleLabel={active.id === "none" ? "Sales Executive" : "Batch trainee"}
            roleTone={active.id === "none" ? "sky" : "violet"}
            scopeLine={`${active.name} · ${active.courses.length} course${active.courses.length === 1 ? "" : "s"}`}
            batches={batches.map((group) => ({
              id: group.id,
              title: group.name,
              subtitle: `${group.courses.length} course${group.courses.length === 1 ? "" : "s"} · ${group.percent}%`,
            }))}
            batchId={active.id}
            onBatchChange={setBatchId}
            stats={{
              progress: stats.progress,
              progressHint: multiCourse ? `Average across ${active.courses.length} courses` : primaryCourse?.progress.program.title,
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
                  <p>{stats.awaiting.length} submission{stats.awaiting.length === 1 ? " is" : "s are"} waiting for a grade.</p>
                ) : null}
                {stats.failed.length > 0 ? <p>Not passed: {stats.failed.map((row) => row.title).join(", ")}.</p> : null}
              </div>
            </div>
          ) : null}

          <ProfileTabs tabs={tabs} section={section} onChange={(id) => setSection(id as SectionId)} />

          {section === "courses" ? (
            <Section id="courses" title="Courses" description="Progress, current position, and outcome for each course.">
              <ul className="grid gap-4 lg:grid-cols-2">
                {active.courses.map((course) => {
                  const progress = course.progress;
                  const percent = Math.round(progress.overall.percent);
                  const weeksDone = progress.weekProgress.filter((week) => week.status === "COMPLETED" || week.percent >= 100).length;
                  return (
                    <li key={course.enrollmentId} className="flex flex-col rounded-xl p-4 ring-1 ring-slate-200">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{progress.program.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Enrolled {shortDate(course.enrolledAt)}
                            {progress.course.lastActivityAt ? ` · last active ${shortDate(progress.course.lastActivityAt)}` : ""}
                          </p>
                        </div>
                        <CourseOutcomeBadge course={progress.course} progress={percent} />
                      </div>
                      <div className="mt-4 flex items-center gap-3">
                        <div className="h-2 flex-1">
                          <ProgressBar value={percent} tone="violet" size="md" />
                        </div>
                        <span className="w-12 text-right text-sm font-semibold text-slate-900 tabular-nums">{percent}%</span>
                      </div>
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
                    </li>
                  );
                })}
              </ul>
            </Section>
          ) : null}

          {section === "assessments" ? (
            <Section
              id="assessments"
              title="Quizzes & exams"
              description="Best score and status for every quiz and exam."
              aside={<span className="text-sm text-slate-500">{assessmentRows.length} total</span>}
            >
              <RecordTable rows={assessmentRows} showCourse={multiCourse} empty="No quizzes or exams on these courses yet." />
            </Section>
          ) : null}

          {section === "assignments" ? (
            <Section
              id="assignments"
              title="Assignments"
              description="Course assignment submissions and the points awarded."
              aside={<span className="text-sm text-slate-500">{assignmentRows.length} total</span>}
            >
              <RecordTable rows={assignmentRows} showCourse={multiCourse} empty="No assignments on these courses yet." />
            </Section>
          ) : null}

          {section === "swot" ? (
            <Section
              id="swot"
              title="SWOT"
              description="One SWOT for this trainee across all batches and courses. Read only."
            >
              <ReadonlySwot history={swot?.history ?? []} />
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
              {auditsReady && audits && auditScope ? (
                <AuditHistoryPanel
                  key={`${trainee.id}:${auditScope}:${audits.summary.total}`}
                  traineeId={trainee.id}
                  traineeName={trainee.name}
                  batchId={auditScope}
                  batchName={active.name}
                  initial={audits}
                  role="admin"
                  readOnly
                />
              ) : null}
              {auditsReady && (!audits || !auditScope) ? (
                <EmptyNote>{auditScope ? "No audits for this batch yet." : "Audits belong to a batch enrollment."}</EmptyNote>
              ) : null}
            </Section>
          ) : null}

          {section === "handover" ? (
            <Section id="handover" title="Handover" description="Team Lead handovers for this batch.">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-500">
                  {active.id === "none" ? "Direct enrollments are not handed over." : active.name}
                </p>
                <button
                  type="button"
                  className={primaryButtonClass}
                  disabled={active.id === "none"}
                  onClick={() => setLeadHandover(true)}
                >
                  Hand over
                </button>
              </div>
              <ul className="mt-4 space-y-2">
                {batchHandovers.map((row) => (
                  <li key={row.id} className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                    <p>
                      {row.status} · {row.teamLead.name} · {shortDate(row.handedOverAt)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Handed over by {row.handedOverBy?.name ?? "Unknown"}
                      {row.overrideReason ? ` · Override: ${row.overrideReason}` : ""}
                      {row.notes ? ` · ${row.notes}` : ""}
                    </p>
                    {user.role === "SUPER_ADMIN" && row.status === "ACTIVE" ? (
                      <div className="mt-2 flex gap-3">
                        <button
                          type="button"
                          className="text-sm font-medium text-violet-700"
                          onClick={() => setManageHandover({ action: "reassign", row })}
                        >
                          Reassign
                        </button>
                        <button
                          type="button"
                          className="text-sm font-medium text-red-700"
                          onClick={() => setManageHandover({ action: "revoke", row })}
                        >
                          Revoke
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
                {batchHandovers.length === 0 ? <li className="text-sm text-slate-500">No Team Lead handover for this batch.</li> : null}
              </ul>
            </Section>
          ) : null}
        </div>
      ) : null}

      <DeleteUserDialog
        user={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          sessionStorage.setItem(USER_DELETED_NOTICE_KEY, "1");
          router.push("/admin/trainees");
        }}
      />

      {leadHandover && trainee && active && active.id !== "none" ? (
        <TeamLeadHandoverDialog
          batchId={active.id}
          batchName={active.name}
          preselected={[trainee.id]}
          enrollmentIds={active.courses.map((row) => row.enrollmentId)}
          candidates={[
            {
              traineeId: trainee.id,
              name: trainee.name,
              email: trainee.email,
              eligible: active.courses.every((row) => row.progress.course?.outcome === "PASSED"),
              reason: active.courses.every((row) => row.progress.course?.outcome === "PASSED")
                ? "Completed assigned courses."
                : "Training is not complete for every assigned course.",
            },
          ]}
          onClose={() => setLeadHandover(false)}
          onDone={(message) => {
            setLeadHandover(false);
            setHandoverNotice(message);
            setHandoverReload((value) => value + 1);
          }}
        />
      ) : null}

      {manageHandover?.action === "revoke" ? (
        <RevokeHandoverDialog
          handoverId={manageHandover.row.id}
          traineeName={trainee?.name ?? "Trainee"}
          teamLeadName={manageHandover.row.teamLead.name}
          onClose={() => setManageHandover(null)}
          onDone={(message) => {
            setManageHandover(null);
            setHandoverNotice(message);
            setHandoverReload((value) => value + 1);
          }}
        />
      ) : null}

      {manageHandover?.action === "reassign" ? (
        <ReassignHandoverDialog
          handoverId={manageHandover.row.id}
          traineeName={trainee?.name ?? "Trainee"}
          teamLeadName={manageHandover.row.teamLead.name}
          onClose={() => setManageHandover(null)}
          onDone={(message) => {
            setManageHandover(null);
            setHandoverNotice(message);
            setHandoverReload((value) => value + 1);
          }}
        />
      ) : null}

      <ResultDialog
        open={Boolean(handoverNotice)}
        tone="success"
        title="Saved"
        description={handoverNotice ?? ""}
        onPrimary={() => setHandoverNotice(null)}
      />
    </>
  );
}

export default function AdminTraineeDetailPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading profile…</p>}>
      <AdminTraineeDetail />
    </Suspense>
  );
}
