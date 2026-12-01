"use client";

import { useMemo, useState } from "react";
import { ClipboardCheck, Plus, Search, X } from "lucide-react";
import { AuditFormDialog } from "@/features/audits/audit-form-dialog";
import { AuditScoreTrend } from "@/features/audits/audit-score-trend";
import { AuditDetailDialog } from "@/features/audits/audit-detail-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { auditAttachmentUrl, deleteAudit, formatDuration, getTraineeAudits } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { AuditTraineeSummary, AuditType, TraineeAudit } from "@/types/audit";

const filterControlClass =
  "h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none transition hover:border-slate-300 focus-visible:border-violet-400";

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
            <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Trainee audits</p>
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
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Total" value={String(data.summary.total)} />
          <Stat label="Call" value={String(data.summary.callCount)} />
          <Stat label="Chat" value={String(data.summary.chatCount)} />
          <Stat
            label="Average"
            value={data.summary.averageScore == null ? "—" : String(data.summary.averageScore)}
          />
        </div>
        {data.summary.trend.length > 0 ? (
          <div className="mt-4">
            <AuditScoreTrend trend={data.summary.trend} />
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
        <div className="sticky top-0 z-10 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">History</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                {visible.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative w-full max-w-[220px]">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search feedback…"
                  className={`${filterControlClass} w-full pl-8`}
                />
              </label>

              <div
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                role="group"
                aria-label="Audit type"
              >
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "CALL", label: "Call" },
                    { id: "CHAT", label: "Chat" },
                  ] as const
                ).map((option) => {
                  const active = typeFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      onClick={() => setTypeFilter(option.id)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2">
                <input
                  type="date"
                  value={from}
                  aria-label="From date"
                  onChange={(event) => setFrom(event.target.value)}
                  className="h-7 w-[8.25rem] border-0 bg-transparent p-0 text-xs text-slate-700 outline-none"
                />
                <span className="text-xs text-slate-300">–</span>
                <input
                  type="date"
                  value={to}
                  aria-label="To date"
                  onChange={(event) => setTo(event.target.value)}
                  className="h-7 w-[8.25rem] border-0 bg-transparent p-0 text-xs text-slate-700 outline-none"
                />
              </div>

              {query || typeFilter !== "ALL" || from || to ? (
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  onClick={() => {
                    setQuery("");
                    setTypeFilter("ALL");
                    setFrom("");
                    setTo("");
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              ) : null}
            </div>
          </div>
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
            {visible.map((audit) => {
              const pct = audit.maxScore > 0 ? Math.round((audit.score / audit.maxScore) * 100) : 0;
              return (
                <li key={audit.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-violet-50/40 sm:px-5"
                    onClick={() => setDetail(audit)}
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-center ${
                        pct >= 80
                          ? "bg-emerald-50 text-emerald-800"
                          : pct >= 60
                            ? "bg-amber-50 text-amber-800"
                            : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      <span className="text-sm font-semibold tabular-nums leading-none">{audit.score}</span>
                      <span className="text-[10px] font-medium opacity-70">/{audit.maxScore}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            audit.auditType === "CALL" ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {audit.auditType === "CALL" ? "Call" : "Chat"}
                        </span>
                        <span className="text-sm font-medium text-slate-900">{audit.auditDate}</span>
                        {audit.edited ? (
                          <span className="text-[11px] font-medium text-amber-700">edited</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {audit.trainer.name}
                        {audit.auditType === "CALL" && audit.callDurationSeconds != null
                          ? ` · ${formatDuration(audit.callDurationSeconds)}`
                          : ""}
                        {audit.attachments.length
                          ? ` · ${audit.attachments.length} file${audit.attachments.length === 1 ? "" : "s"}`
                          : ""}
                      </span>
                      <span className="mt-1 line-clamp-1 block text-sm text-slate-600">{audit.feedback}</span>
                    </span>
                    <ClipboardCheck className="h-4 w-4 shrink-0 text-slate-300" />
                  </button>
                </li>
              );
            })}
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
