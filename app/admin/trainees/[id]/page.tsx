"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { courseOutcomeLabel, courseOutcomeTone } from "@/lib/learning/course-outcome";
import { AdminPageHeader } from "@/features/admin/page-header";
import {
  DeleteUserDialog,
  USER_DELETED_NOTICE_KEY,
  deleteUserButtonClass,
  type DeletableUser,
} from "@/features/admin/delete-user-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { AdminSwotDrawer } from "@/components/swot/admin-swot-drawer";
import { SwotReadGrid, relativeSwotTime } from "@/components/swot/swot-grid";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { getAdminTrainee, type AdminTraineeProgram } from "@/lib/api/admin";
import { getTraineeAudits, listAuditBatches } from "@/lib/api/audits";
import { getAdminTraineeSwot } from "@/lib/api/swot";
import type { AuditBatchOption, AuditTraineeSummary } from "@/types/audit";
import type { AdminSwotView, SwotVersion } from "@/types/swot";
import { ApiClientError } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { canDeleteRole } from "@/lib/auth/create-user-schema";
import type { AdminDirectoryUser } from "@/types/admin";
import { ResultDialog } from "@/components/ui/result-dialog";
import { TeamLeadHandoverDialog } from "@/features/batch-tracker/team-lead-handover-dialog";
import { ReassignHandoverDialog, RevokeHandoverDialog } from "@/features/batch-tracker/handover-manage-dialogs";
import { listTraineeHandovers, type TeamLeadHandover } from "@/lib/api/team-lead";
type TraineePanel = "courses" | "audits" | "swot" | "handover";

const PANELS: Array<{ id: TraineePanel; label: string }> = [
  { id: "courses", label: "Courses" },
  { id: "audits", label: "Audits" },
  { id: "swot", label: "SWOT" },
  { id: "handover", label: "Handover" },
];

type BatchGroup = {
  id: string;
  name: string;
  courses: AdminTraineeProgram[];
  percent: number;
};

function groupByBatch(programs: AdminTraineeProgram[]): BatchGroup[] {
  const groups = new Map<string, BatchGroup>();
  for (const row of programs) {
    const id = row.batch?.id ?? "none";
    const existing = groups.get(id);
    if (existing) {
      existing.courses.push(row);
    } else {
      groups.set(id, { id, name: row.batch?.name ?? "No batch", courses: [row], percent: 0 });
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    percent: Math.round(group.courses.reduce((sum, row) => sum + row.progress.overall.percent, 0) / group.courses.length),
  }));
}

function batchCourseLine(group: BatchGroup): string {
  const titles = [...new Set(group.courses.map((row) => row.progress.program.title))];
  if (titles.length <= 2) {
    return titles.join(", ");
  }
  return `${titles[0]} +${titles.length - 1} more`;
}

function batchStatus(group: BatchGroup): { label: string; tone: string } {
  if (group.courses.length === 1 && group.courses[0].progress.course) {
    const course = group.courses[0].progress.course;
    const percent = Math.round(group.courses[0].progress.overall.percent);
    return { label: courseOutcomeLabel(course.outcome, percent), tone: courseOutcomeTone(course.outcome, percent) };
  }
  if (group.percent >= 100) {
    return { label: "Completed", tone: "bg-emerald-50 text-emerald-800" };
  }
  if (group.percent <= 0) {
    return { label: "Not started", tone: "bg-slate-100 text-slate-600" };
  }
  return { label: "In progress", tone: "bg-amber-50 text-amber-800" };
}

export default function AdminTraineeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [trainee, setTrainee] = useState<AdminDirectoryUser | null>(null);
  const [programs, setPrograms] = useState<AdminTraineeProgram[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swot, setSwot] = useState<AdminSwotView | null>(null);
  const [swotReady, setSwotReady] = useState(false);
  const [swotBatchId, setSwotBatchId] = useState<string | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [panel, setPanel] = useState<TraineePanel>("courses");
  const [swotVersionId, setSwotVersionId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DeletableUser | null>(null);
  const [auditBatches, setAuditBatches] = useState<AuditBatchOption[]>([]);
  const [auditBatchId, setAuditBatchId] = useState("");
  const [audits, setAudits] = useState<AuditTraineeSummary | null>(null);
  const [auditsFor, setAuditsFor] = useState<string | null>(null);
  const [handovers, setHandovers] = useState<TeamLeadHandover[]>([]);
  const [leadHandover, setLeadHandover] = useState(false);
  const [handoverNotice, setHandoverNotice] = useState<string | null>(null);
  const [manageHandover, setManageHandover] = useState<{ action: "revoke" | "reassign"; row: TeamLeadHandover } | null>(null);
  const [handoverReload, setHandoverReload] = useState(0);

  useEffect(() => {
    if (!params.id) {
      return;
    }
    listTraineeHandovers(params.id).then((payload) => setHandovers(payload.handovers)).catch(() => setHandovers([]));
  }, [params.id, leadHandover, handoverReload]);

  useEffect(() => {
    if (!params.id) {
      return;
    }
    let cancelled = false;
    getAdminTrainee(params.id)
      .then((payload) => {
        if (!cancelled) {
          setTrainee(payload.trainee);
          setPrograms(payload.programs);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainee.");
        }
      });
    setSwotReady(false);
    getAdminTraineeSwot(params.id)
      .then((payload) => {
        if (!cancelled) {
          setSwot(payload);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSwot(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSwotReady(true);
        }
      });
    listAuditBatches("admin")
      .then((payload) => {
        if (!cancelled) {
          setAuditBatches(payload.batches);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuditBatches([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const batches = useMemo(() => groupByBatch(programs ?? []), [programs]);
  const selectedBatch = batches.find((group) => group.id === selectedBatchId) ?? batches[0] ?? null;

  useEffect(() => {
    if (batches.length === 0) {
      return;
    }
    setSelectedBatchId((current) => {
      if (current && batches.some((group) => group.id === current)) {
        return current;
      }
      const active = batches.find((group) => group.courses.some((row) => row.status === "ACTIVE"));
      return (active ?? batches[0]).id;
    });
  }, [batches]);

  useEffect(() => {
    if (!selectedBatch || selectedBatch.id === "none") {
      return;
    }
    setAuditBatchId(selectedBatch.id);
    setSwotVersionId(null);
  }, [selectedBatch?.id]);

  useEffect(() => {
    if (!params.id || !auditBatchId || !programs?.some((row) => row.batch?.id === auditBatchId)) {
      return;
    }
    let cancelled = false;
    setAuditsFor(null);
    getTraineeAudits(params.id, auditBatchId, "admin")
      .then((payload) => {
        if (!cancelled) {
          setAudits(payload);
          setAuditsFor(auditBatchId);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAudits(null);
          setAuditsFor(auditBatchId);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [auditBatchId, params.id, programs]);

  const visibleAudits = auditBatchId ? audits : null;

  const overall =
    programs && programs.length > 0
      ? Math.round(programs.reduce((sum, row) => sum + row.progress.overall.percent, 0) / programs.length)
      : 0;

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
      {error ? <ErrorState message={error} /> : null}
      {programs === null && !error ? <LoadingState label="Loading trainee..." /> : null}
      {trainee && programs ? (
        programs.length === 0 ? (
          <EmptyState title="No batches yet" description="Trainers enroll this trainee into a batch before courses, audits, and SWOT appear here." />
        ) : selectedBatch ? (
          <TraineeWorkspace
            traineeId={trainee.id}
            traineeName={trainee.name}
            batches={batches}
            selected={selectedBatch}
            overall={overall}
            courseCount={programs.length}
            panel={panel}
            onSelectBatch={setSelectedBatchId}
            onSelectPanel={setPanel}
            swot={swot}
            swotReady={swotReady}
            swotVersionId={swotVersionId}
            onSelectSwotVersion={setSwotVersionId}
            onOpenSwot={(batchId) => setSwotBatchId(batchId)}
            audits={auditsFor === selectedBatch.id ? visibleAudits : null}
            auditsLoading={Boolean(selectedBatch.id !== "none" && auditsFor !== selectedBatch.id)}
            auditBatchId={auditBatchId}
            auditBatches={auditBatches}
            handovers={handovers.filter((row) => selectedBatch.id === "none" || row.batch.id === selectedBatch.id)}
            canManageHandover={user?.role === "SUPER_ADMIN"}
            onHandOver={() => setLeadHandover(true)}
            onManageHandover={setManageHandover}
          />
        ) : null
      ) : null}
      <AdminSwotDrawer
        traineeId={swotBatchId && trainee ? trainee.id : null}
        traineeName={trainee?.name}
        batchId={swotBatchId}
        onClose={() => setSwotBatchId(null)}
      />
      {leadHandover && trainee && auditBatchId ? (
        <TeamLeadHandoverDialog
          batchId={auditBatchId}
          batchName={batches.find((group) => group.id === auditBatchId)?.name ?? "Batch"}
          preselected={[trainee.id]}
          enrollmentIds={(programs ?? []).filter((row) => row.batch?.id === auditBatchId).map((row) => row.enrollmentId)}
          candidates={[
            {
              traineeId: trainee.id,
              name: trainee.name,
              email: trainee.email,
              eligible: (programs ?? []).filter((row) => row.batch?.id === auditBatchId).every((row) => row.progress.course?.outcome === "PASSED"),
              reason: (programs ?? []).filter((row) => row.batch?.id === auditBatchId).every((row) => row.progress.course?.outcome === "PASSED")
                ? "Completed assigned courses."
                : "Training is not complete for every assigned course.",
              activeHandover: (() => {
                const active = handovers.find((row) => row.status === "ACTIVE" && row.batch.id === auditBatchId);
                return active ? { id: active.id, teamLeadName: active.teamLead.name } : null;
              })(),
            },
          ]}
          onClose={() => setLeadHandover(false)}
          onDone={(message) => {
            setLeadHandover(false);
            setHandoverNotice(message);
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
      <DeleteUserDialog
        user={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          sessionStorage.setItem(USER_DELETED_NOTICE_KEY, "1");
          router.push(user?.role === "SUPER_ADMIN" ? "/admin/users?role=TRAINEE" : "/admin/trainees");
        }}
      />
    </>
  );
}

function TraineeWorkspace({
  traineeId,
  traineeName,
  batches,
  selected,
  overall,
  courseCount,
  panel,
  onSelectBatch,
  onSelectPanel,
  swot,
  swotReady,
  swotVersionId,
  onSelectSwotVersion,
  onOpenSwot,
  audits,
  auditsLoading,
  auditBatchId,
  auditBatches,
  handovers,
  canManageHandover,
  onHandOver,
  onManageHandover,
}: {
  traineeId: string;
  traineeName: string;
  batches: BatchGroup[];
  selected: BatchGroup;
  overall: number;
  courseCount: number;
  panel: TraineePanel;
  onSelectBatch: (id: string) => void;
  onSelectPanel: (panel: TraineePanel) => void;
  swot: AdminSwotView | null;
  swotReady: boolean;
  swotVersionId: string | null;
  onSelectSwotVersion: (id: string) => void;
  onOpenSwot: (batchId: string) => void;
  audits: AuditTraineeSummary | null;
  auditsLoading: boolean;
  auditBatchId: string;
  auditBatches: AuditBatchOption[];
  handovers: TeamLeadHandover[];
  canManageHandover: boolean;
  onHandOver: () => void;
  onManageHandover: (value: { action: "revoke" | "reassign"; row: TeamLeadHandover }) => void;
}) {
  const swotBatch = swot?.batches.find((batch) => batch.batchId === selected.id) ?? null;
  const swotVersion: SwotVersion | null =
    swotBatch?.history.find((version) => version.id === swotVersionId) ?? swotBatch?.latest ?? null;
  const auditMeta = auditBatches.find((batch) => batch.id === selected.id);
  const inBatch = selected.id !== "none";

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <div className="flex items-baseline justify-between gap-3 px-1 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">Batches</h2>
          <p className="text-xs text-slate-500">
            {batches.length} {batches.length === 1 ? "batch" : "batches"} · {overall}% across {courseCount}{" "}
            {courseCount === 1 ? "course" : "courses"}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {batches.map((group) => {
            const active = group.id === selected.id;
            const status = batchStatus(group);
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => onSelectBatch(group.id)}
                aria-pressed={active}
                className={`rounded-xl px-3.5 py-3 text-left ring-1 transition ${
                  active ? "bg-violet-50 ring-violet-400" : "bg-slate-50 ring-transparent hover:bg-white hover:ring-slate-200"
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{group.name}</span>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${active ? "text-violet-700" : "text-slate-800"}`}>
                    {group.percent}%
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">{batchCourseLine(group)}</span>
                <span className="mt-3 flex items-center gap-2">
                  <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white ring-1 ring-slate-200/80">
                    <span
                      className={`block h-1 rounded-full ${active ? "bg-violet-600" : group.percent >= 100 ? "bg-emerald-500" : "bg-slate-400"}`}
                      style={{ width: `${Math.min(100, group.percent)}%` }}
                    />
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${status.tone}`}>{status.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-100 px-2 py-2">
          {PANELS.map((item) => {
            const active = panel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPanel(item.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
                  active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {panel === "courses" ? (
          <ul className="divide-y divide-slate-100">
            {selected.courses.map((row) => {
              const percent = Math.round(row.progress.overall.percent);
              return (
                <li key={row.enrollmentId} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{row.progress.program.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {row.enrolledBy ? `Enrolled by ${row.enrolledBy.name}` : "Enrolled"}
                      {row.progress.currentWeek ? ` · ${row.progress.currentWeek.title}` : ""}
                    </p>
                  </div>
                  <div className="w-full max-w-[220px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700">{percent}%</span>
                      {row.progress.course ? <CourseOutcomeBadge course={row.progress.course} progress={percent} /> : null}
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-1.5 rounded-full bg-violet-600" style={{ width: `${Math.min(100, percent)}%` }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}

        {panel === "audits" ? (
          <div className="p-5">
            {auditsLoading ? (
              <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
            ) : inBatch && audits && auditBatchId === selected.id ? (
              <AuditHistoryPanel
                key={`${selected.id}:${audits.summary.total}`}
                traineeId={traineeId}
                traineeName={traineeName}
                batchId={selected.id}
                batchName={auditMeta ? `${auditMeta.name} · ${auditMeta.programTitle}` : selected.name}
                initial={audits}
                role="admin"
                readOnly
              />
            ) : (
              <EmptyState
                title={inBatch ? "No audits for this batch" : "No batch selected"}
                description={inBatch ? "Audit history for this trainee will show here once a trainer records one." : "Audits belong to a batch."}
              />
            )}
          </div>
        ) : null}

        {panel === "swot" ? (
          <div className="space-y-4 p-5">
            {!swotReady ? (
              <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
            ) : swotVersion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{swotVersion.author.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {relativeSwotTime(swotVersion.createdAt)} · {swotVersion.sharedWithTrainee ? "Shared with trainee" : "Trainers and admins only"}
                    </p>
                  </div>
                  <button type="button" className="text-sm font-medium text-violet-700" onClick={() => onOpenSwot(selected.id)}>
                    Open full view
                  </button>
                </div>
                {swotBatch && swotBatch.history.length > 1 ? (
                  <div className="flex gap-2 overflow-x-auto">
                    {swotBatch.history.map((version, index) => {
                      const active = version.id === swotVersion.id;
                      return (
                        <button
                          key={version.id}
                          type="button"
                          onClick={() => onSelectSwotVersion(version.id)}
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                            active ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {index === 0 ? "Current" : relativeSwotTime(version.createdAt)}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                <SwotReadGrid value={swotVersion} notesLabel="Notes for the next trainer" />
              </>
            ) : (
              <EmptyState title="No SWOT for this batch" description="A trainer can add one from the batch tracker." />
            )}
          </div>
        ) : null}

        {panel === "handover" ? (
          <div className="p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-slate-500">{inBatch ? selected.name : "This enrollment is not in a batch."}</p>
              <button
                type="button"
                className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={!inBatch}
                onClick={onHandOver}
              >
                Hand over
              </button>
            </div>
            <ul className="mt-4 space-y-2">
              {handovers.map((row) => (
                <li key={row.id} className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                  <p>
                    {row.status} · {row.teamLead.name} · {new Date(row.handedOverAt).toLocaleDateString()}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Handed over by {row.handedOverBy?.name ?? "Unknown"}
                    {row.overrideReason ? ` · Override: ${row.overrideReason}` : ""}
                    {row.notes ? ` · ${row.notes}` : ""}
                  </p>
                  {canManageHandover && row.status === "ACTIVE" ? (
                    <div className="mt-2 flex gap-3">
                      <button type="button" className="text-sm font-medium text-violet-700" onClick={() => onManageHandover({ action: "reassign", row })}>
                        Reassign
                      </button>
                      <button type="button" className="text-sm font-medium text-red-700" onClick={() => onManageHandover({ action: "revoke", row })}>
                        Revoke
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
              {handovers.length === 0 ? <li className="text-sm text-slate-500">No Team Lead handover for this batch.</li> : null}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
