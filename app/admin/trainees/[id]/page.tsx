"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { AdminPageHeader } from "@/features/admin/page-header";
import {
  DeleteUserDialog,
  USER_DELETED_NOTICE_KEY,
  deleteUserButtonClass,
  type DeletableUser,
} from "@/features/admin/delete-user-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { SwotReadGrid, relativeSwotTime } from "@/components/swot/swot-grid";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { getAdminTrainee, type AdminTraineeProgram } from "@/lib/api/admin";
import { getTraineeAudits, listAuditBatches } from "@/lib/api/audits";
import { getAdminTraineeSwot } from "@/lib/api/swot";
import type { AuditBatchOption, AuditTraineeSummary } from "@/types/audit";
import type { AdminSwotView } from "@/types/swot";
import { ApiClientError } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { canDeleteRole } from "@/lib/auth/create-user-schema";
import type { AdminDirectoryUser } from "@/types/admin";
import { fieldClass } from "@/lib/ui/form-classes";
import { ResultDialog } from "@/components/ui/result-dialog";
import { TeamLeadHandoverDialog } from "@/features/batch-tracker/team-lead-handover-dialog";
import { ReassignHandoverDialog, RevokeHandoverDialog } from "@/features/batch-tracker/handover-manage-dialogs";
import { listTraineeHandovers, type TeamLeadHandover } from "@/lib/api/team-lead";
function ProgramCard({ row }: { row: AdminTraineeProgram }) {
  const percent = Math.round(row.progress.overall.percent);
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{row.progress.program.title}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {row.enrolledBy ? `Enrolled by ${row.enrolledBy.name}` : "Enrolled"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-slate-700">{percent}%</p>
          {row.progress.course ? <div className="mt-1"><CourseOutcomeBadge course={row.progress.course} progress={percent} /></div> : null}
        </div>
      </div>
      <div className="h-2 bg-slate-100">
        <div className="h-2 bg-violet-600" style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
    </section>
  );
}

export default function AdminTraineeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [trainee, setTrainee] = useState<AdminDirectoryUser | null>(null);
  const [programs, setPrograms] = useState<AdminTraineeProgram[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swot, setSwot] = useState<AdminSwotView | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DeletableUser | null>(null);
  const [auditBatches, setAuditBatches] = useState<AuditBatchOption[]>([]);
  const [auditBatchId, setAuditBatchId] = useState("");
  const [audits, setAudits] = useState<AuditTraineeSummary | null>(null);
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

  const traineeBatchOptions = (programs ?? [])
    .filter((row): row is typeof row & { batch: { id: string; name: string } } => Boolean(row.batch))
    .filter((row, index, list) => list.findIndex((item) => item.batch.id === row.batch.id) === index);

  useEffect(() => {
    if (traineeBatchOptions.length === 0) {
      return;
    }
    const active = traineeBatchOptions.find((row) => row.status === "ACTIVE") ?? traineeBatchOptions[0];
    setAuditBatchId((current) => (traineeBatchOptions.some((row) => row.batch.id === current) ? current : active.batch.id));
  }, [programs]);

  useEffect(() => {
    if (!params.id || !auditBatchId || !programs?.some((row) => row.batch?.id === auditBatchId)) {
      return;
    }
    let cancelled = false;
    getTraineeAudits(params.id, auditBatchId, "admin")
      .then((payload) => {
        if (!cancelled) {
          setAudits(payload);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAudits(null);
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
        <div className="space-y-6">
          <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5">
            <p className="text-sm text-slate-500">Overall Progress</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">{overall}%</p>
            <p className="mt-1 text-sm text-slate-500">
              {programs.length === 0 ? "Not enrolled in any programs yet." : `${programs.length} enrolled programs`}
            </p>
          </section>
          {programs.length === 0 ? (
            <EmptyState title="No enrolled programs yet" description="Trainers enroll trainees into approved programs." />
          ) : (
            programs.map((row) => <ProgramCard key={row.enrollmentId} row={row} />)
          )}
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Handover</h2>
              <span title={auditBatchId ? undefined : "This trainee is not in a batch, so there is nothing to hand over."} className="inline-flex">
                <button type="button" className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={!auditBatchId} onClick={() => setLeadHandover(true)}>
                  Hand over
                </button>
              </span>
            </div>
            <ul className="mt-3 space-y-3 text-sm text-slate-600">
              {handovers.map((row) => (
                <li key={row.id} className="rounded-xl bg-slate-50 px-3 py-2">
                  <p>
                    {row.status} · {row.batch.name} · {row.teamLead.name} · {new Date(row.handedOverAt).toLocaleDateString()}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Handed over by {row.handedOverBy?.name ?? "Unknown"}
                    {row.overrideReason ? ` · Override: ${row.overrideReason}` : ""}
                    {row.notes ? ` · ${row.notes}` : ""}
                  </p>
                  {user?.role === "SUPER_ADMIN" && row.status === "ACTIVE" ? (
                    <div className="mt-2 flex gap-2">
                      <button type="button" className="text-sm font-medium text-violet-700" onClick={() => setManageHandover({ action: "reassign", row })}>
                        Reassign
                      </button>
                      <button type="button" className="text-sm font-medium text-red-700" onClick={() => setManageHandover({ action: "revoke", row })}>
                        Revoke
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
              {handovers.length === 0 ? <li>No Team Lead handover yet.</li> : null}
            </ul>
          </section>
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Audits</h2>
              {traineeBatchOptions.length > 0 ? (
                <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Batch
                  <select
                    value={auditBatchId}
                    onChange={(event) => setAuditBatchId(event.target.value)}
                    className={`${fieldClass} mt-1 font-normal normal-case`}
                  >
                    {traineeBatchOptions.map((row) => (
                      <option key={row.batch.id} value={row.batch.id}>
                        {row.batch.name}
                        {auditBatches.find((batch) => batch.id === row.batch.id)?.programTitle
                          ? ` · ${auditBatches.find((batch) => batch.id === row.batch.id)!.programTitle}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {visibleAudits && trainee && auditBatchId ? (
              <AuditHistoryPanel
                key={`${trainee.id}:${auditBatchId}:${visibleAudits.summary.total}`}
                traineeId={trainee.id}
                traineeName={trainee.name}
                batchId={auditBatchId}
                batchName={
                  auditBatches.find((batch) => batch.id === auditBatchId)
                    ? `${auditBatches.find((batch) => batch.id === auditBatchId)!.name} · ${
                        auditBatches.find((batch) => batch.id === auditBatchId)!.programTitle
                      }`
                    : "Batch"
                }
                initial={visibleAudits}
                role="admin"
                readOnly
              />
            ) : (
              <EmptyState title="No audits to show" description="Pick a batch with audit history for this trainee." />
            )}
          </section>
          {swot && swot.batches.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">SWOT</h2>
              {swot.batches.map((batch) => (
                <article key={batch.batchId} className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">
                      {batch.batchName} · {batch.programTitle}
                    </p>
                    <p className="text-xs text-slate-500">
                      {batch.latest.author.name} · {relativeSwotTime(batch.latest.createdAt)}
                    </p>
                  </div>
                  <div className="mt-3">
                    <SwotReadGrid value={batch.latest} />
                  </div>
                  <button
                    type="button"
                    className="mt-3 text-sm font-medium text-violet-700"
                    onClick={() => setHistoryFor((current) => (current === batch.batchId ? null : batch.batchId))}
                  >
                    History ({batch.history.length})
                  </button>
                  {historyFor === batch.batchId ? (
                    <ul className="mt-2 space-y-2">
                      {batch.history.map((version) => (
                        <li key={version.id} className="rounded-xl bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">
                            {version.author.name} · {relativeSwotTime(version.createdAt)}
                          </p>
                          <div className="mt-2">
                            <SwotReadGrid value={version} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}
      {leadHandover && trainee && auditBatchId ? (
        <TeamLeadHandoverDialog
          batchId={auditBatchId}
          batchName={traineeBatchOptions.find((row) => row.batch.id === auditBatchId)?.batch.name ?? "Batch"}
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
          router.push("/admin/trainees");
        }}
      />
    </>
  );
}
