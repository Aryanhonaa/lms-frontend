"use client";

import { useMemo, useState } from "react";
import { ClipboardCheck, Plus, Search } from "lucide-react";
import { AuditFormDialog } from "@/features/audits/audit-form-dialog";
import { AuditScoreTrend } from "@/features/audits/audit-score-trend";
import { AuditDetailDialog } from "@/features/audits/audit-detail-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { auditAttachmentUrl, deleteAudit, formatDuration, getTraineeAudits } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { AuditTraineeSummary, AuditType, TraineeAudit } from "@/types/audit";

type Props = {
  traineeId: string;
  traineeName: string;
  batchId: string;
  batchName: string;
  initial: AuditTraineeSummary;
  role?: "trainer" | "admin";
  readOnly?: boolean;
};

export function AuditHistoryPanel({
  traineeId,
  traineeName,
  batchId,
  batchName,
  initial,
  role = "trainer",
  readOnly = false,
}: Props) {
  const { user } = useAuth();
  const [data, setData] = useState(initial);
  const [typeFilter, setTypeFilter] = useState<"ALL" | AuditType>("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TraineeAudit | null>(null);
  const [detail, setDetail] = useState<TraineeAudit | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TraineeAudit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const visible = useMemo(() => {
    return data.audits.filter((audit) => {
      if (typeFilter !== "ALL" && audit.auditType !== typeFilter) return false;
      if (from && audit.auditDate < from) return false;
      if (to && audit.auditDate > to) return false;
      if (query.trim()) {
        const needle = query.trim().toLowerCase();
        if (!`${audit.feedback} ${audit.trainer.name}`.toLowerCase().includes(needle)) return false;
      }
      return true;
    });
  }, [data.audits, from, query, to, typeFilter]);

  async function refresh() {
    const next = await getTraineeAudits(traineeId, batchId, role);
    setData(next);
  }

  async function confirmDelete() {
    if (!pendingDelete || deleting) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await deleteAudit(pendingDelete.id);
      setDetail(null);
      setPendingDelete(null);
      await refresh();
      setToast("Audit deleted");
      window.setTimeout(() => setToast(null), 2500);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to delete audit");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Audits</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">{traineeName}</h2>
            <p className="mt-1 text-sm text-slate-500">{batchName}</p>
          </div>
          {!readOnly ? (
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New audit
            </button>
          ) : null}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total audits" value={String(data.summary.total)} />
          <Stat label="Call" value={String(data.summary.callCount)} />
          <Stat label="Chat" value={String(data.summary.chatCount)} />
          <Stat
            label="Average score"
            value={data.summary.averageScore == null ? "—" : String(data.summary.averageScore)}
          />
        </div>
        <div className="mt-4">
          <AuditScoreTrend trend={data.summary.trend} />
        </div>
      </section>

      <section className="rounded-2xl bg-white ring-1 ring-slate-950/5">
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4">
          <label className="relative min-w-[12rem] flex-1 text-xs font-medium tracking-wide text-slate-500 uppercase">
            Search
            <Search className="pointer-events-none absolute top-8 left-3 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Feedback or trainer"
              className={`${fieldClass} mt-1 pl-9 font-normal normal-case`}
            />
          </label>
          <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Type
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as "ALL" | AuditType)}
              className={`${fieldClass} mt-1 font-normal normal-case`}
            >
              <option value="ALL">All</option>
              <option value="CALL">Call</option>
              <option value="CHAT">Chat</option>
            </select>
          </label>
          <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            From
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className={`${fieldClass} mt-1 font-normal normal-case`} />
          </label>
          <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            To
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className={`${fieldClass} mt-1 font-normal normal-case`} />
          </label>
        </div>

        {error ? <p className="px-5 pt-3 text-sm text-red-600">{error}</p> : null}

        {visible.length === 0 ? (
          <div className="px-5 py-8">
            <EmptyState
              title="No audits yet"
              description={readOnly ? "No audits recorded for this trainee in this batch." : "Record the first Call or Chat audit to start the history."}
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((audit) => (
              <li key={audit.id}>
                <button
                  type="button"
                  className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/80"
                  onClick={() => setDetail(audit)}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          audit.auditType === "CALL" ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {audit.auditType === "CALL" ? "Call" : "Chat"}
                      </span>
                      <span className="text-sm font-medium text-slate-900">{audit.auditDate}</span>
                      {audit.edited ? <span className="text-[11px] font-medium text-amber-700">edited</span> : null}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {audit.score} / {audit.maxScore}
                      {audit.auditType === "CALL" && audit.callDurationSeconds != null
                        ? ` · ${formatDuration(audit.callDurationSeconds)}`
                        : ""}
                      {" · "}
                      {audit.trainer.name}
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{audit.feedback}</p>
                  </div>
                  <ClipboardCheck className="mt-1 h-4 w-4 shrink-0 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!readOnly ? (
        <AuditFormDialog
          open={formOpen}
          traineeId={traineeId}
          traineeName={traineeName}
          batchId={batchId}
          batchName={batchName}
          initial={editing}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={async () => {
            await refresh();
            setToast("Audit saved");
            window.setTimeout(() => setToast(null), 2500);
          }}
        />
      ) : null}

      {detail ? (
        <AuditDetailDialog
          audit={detail}
          role={role}
          readOnly={readOnly || detail.trainerId !== user?.id}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setEditing(detail);
            setDetail(null);
            setFormOpen(true);
          }}
          onDelete={() => setPendingDelete(detail)}
          onOpenImage={(url) => setLightbox(url)}
          attachmentUrl={(id) => auditAttachmentUrl(id, role)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        danger
        title="Delete this audit?"
        description={
          pendingDelete ? (
            <>
              This {pendingDelete.auditType === "CALL" ? "call" : "chat"} audit from {pendingDelete.auditDate} (
              {pendingDelete.score}/{pendingDelete.maxScore}) will be removed from {traineeName}&apos;s history. This
              cannot be undone.
            </>
          ) : (
            "This audit will be removed from history."
          )
        }
        confirmLabel={deleting ? "Deleting…" : "Delete audit"}
        cancelLabel="Keep audit"
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleting) {
            setPendingDelete(null);
          }
        }}
      />

      {lightbox ? (
        <button
          type="button"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-6"
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-xl shadow-2xl" />
        </button>
      ) : null}

      {toast ? (
        <div className="fixed right-5 bottom-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-3 ring-1 ring-slate-200/70">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}
