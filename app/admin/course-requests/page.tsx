"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { AdminPageHeader } from "@/features/admin/page-header";
import { ApiClientError } from "@/lib/api/client";
import {
  approveCourseRequest,
  listAdminTrainers,
  listCourseRequests,
  rejectCourseRequest,
  updateDirectEnrollmentTrainers,
  type CourseRequestRow,
  type TrainerPerson,
} from "@/lib/api/sales-executives";

const TABS = ["PENDING", "APPROVED", "REJECTED", "ALL"] as const;

function message(error: unknown, fallback: string) {
  return error instanceof ApiClientError ? error.message : fallback;
}

export default function CourseRequestsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("PENDING");
  const [rows, setRows] = useState<CourseRequestRow[] | null>(null);
  const [trainers, setTrainers] = useState<TrainerPerson[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<CourseRequestRow | null>(null);
  const [approving, setApproving] = useState<CourseRequestRow | null>(null);
  const [editing, setEditing] = useState<CourseRequestRow | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    listAdminTrainers()
      .then((payload) => setTrainers(payload.trainers))
      .catch(() => setTrainers([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    listCourseRequests(tab)
      .then((payload) => {
        if (!cancelled) {
          setRows(payload.requests);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err, "Unable to load course requests."));
      });
    return () => {
      cancelled = true;
    };
  }, [tab, toast]);

  async function reject() {
    if (!rejecting) return;
    setBusyId(rejecting.id);
    try {
      await rejectCourseRequest(rejecting.id, reason);
      setRejecting(null);
      setReason("");
      setToast("Request rejected.");
    } catch (err: unknown) {
      setToast(message(err, "Unable to reject."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Course Requests"
        subtitle="Approve a request to enroll the Sales Executive directly in the course, then assign trainers."
      />
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              className={`rounded-full px-3 py-1.5 text-sm ${tab === item ? "bg-violet-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
              onClick={() => setTab(item)}
            >
              {item === "ALL" ? "All" : item[0] + item.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        {error ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
        {rows === null && !error ? <div className="h-40 animate-pulse rounded-2xl bg-slate-100" /> : null}
        <ul className="space-y-3">
          {(rows ?? []).map((row) => (
            <li key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{row.salesExecutive.name}</p>
                  <p className="text-sm text-slate-500">{row.salesExecutive.email}</p>
                </div>
                <StatusPill status={row.status} />
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium tracking-wide text-slate-400 uppercase">Course</dt>
                  <dd className="mt-1 font-medium text-slate-900">{row.course.title}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium tracking-wide text-slate-400 uppercase">Team Lead</dt>
                  <dd className="mt-1 text-slate-800">{row.teamLead.name}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium tracking-wide text-slate-400 uppercase">Requested</dt>
                  <dd className="mt-1 text-slate-800">{new Date(row.createdAt).toLocaleDateString()}</dd>
                </div>
              </dl>
              {row.notes.trim() ? (
                <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-200/80">
                  <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Note from Team Lead</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{row.notes.trim()}</p>
                </div>
              ) : null}
              {row.status === "APPROVED" ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {row.trainers.length === 0 ? (
                    <span className="text-sm text-slate-500">No trainers assigned</span>
                  ) : (
                    row.trainers.map((trainer) => (
                      <span key={trainer.id} className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">
                        {trainer.name}
                      </span>
                    ))
                  )}
                  {row.enrollmentId ? (
                    <button type="button" className="ml-auto text-sm font-medium text-violet-700" onClick={() => setEditing(row)}>
                      Edit Trainers
                    </button>
                  ) : null}
                </div>
              ) : null}
              {row.status === "PENDING" ? (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button type="button" className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700" onClick={() => setRejecting(row)}>
                    Reject
                  </button>
                  <button type="button" className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white" onClick={() => setApproving(row)}>
                    Approve
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {rows?.length === 0 ? <p className="text-sm text-slate-500">No requests in this view.</p> : null}
      </div>
      {toast ? <p className="fixed right-4 bottom-4 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</p> : null}

      <TrainerAssignDialog
        open={Boolean(approving)}
        title="Confirm & enroll"
        request={approving}
        trainers={trainers}
        confirmLabel="Confirm & Enroll"
        busy={busyId === approving?.id}
        initialIds={approving?.suggestedTrainerId ? [approving.suggestedTrainerId] : []}
        onClose={() => setApproving(null)}
        onConfirm={async (trainerIds, reviewNotes) => {
          if (!approving) return;
          setBusyId(approving.id);
          try {
            const result = await approveCourseRequest(approving.id, { trainerIds, reviewNotes });
            setApproving(null);
            setToast(`Approved and assigned to ${result.trainerCount} trainer${result.trainerCount === 1 ? "" : "s"}.`);
          } catch (err: unknown) {
            setToast(message(err, "Unable to approve."));
          } finally {
            setBusyId(null);
          }
        }}
      />

      <TrainerAssignDialog
        open={Boolean(editing)}
        title="Edit trainers"
        request={editing}
        trainers={trainers}
        confirmLabel="Save trainers"
        busy={busyId === editing?.id}
        initialIds={editing?.trainers.map((row) => row.id) ?? []}
        onClose={() => setEditing(null)}
        onConfirm={async (trainerIds) => {
          if (!editing?.enrollmentId) return;
          setBusyId(editing.id);
          try {
            await updateDirectEnrollmentTrainers(editing.enrollmentId, trainerIds);
            setEditing(null);
            setToast("Trainers updated.");
          } catch (err: unknown) {
            setToast(message(err, "Unable to update trainers."));
          } finally {
            setBusyId(null);
          }
        }}
      />

      <Dialog
        open={Boolean(rejecting)}
        title="Reject request"
        onClose={() => setRejecting(null)}
        footer={
          <button type="button" disabled={!reason.trim() || busyId !== null} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" onClick={() => void reject()}>
            Reject request
          </button>
        }
      >
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this request rejected?" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" rows={4} />
      </Dialog>
    </>
  );
}

function TrainerAssignDialog({
  open,
  title,
  request,
  trainers,
  confirmLabel,
  busy,
  initialIds,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  request: CourseRequestRow | null;
  trainers: TrainerPerson[];
  confirmLabel: string;
  busy: boolean;
  initialIds: string[];
  onClose: () => void;
  onConfirm: (trainerIds: string[], reviewNotes?: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    const valid = new Set(trainers.map((row) => row.id));
    setSelected(initialIds.filter((id) => valid.has(id)));
    setQuery("");
    setNotes("");
  }, [open, initialIds, trainers]);

  const selectedPeople = useMemo(
    () => trainers.filter((row) => selected.includes(row.id)),
    [selected, trainers],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return trainers;
    return trainers.filter((row) => `${row.name} ${row.email}`.toLowerCase().includes(needle));
  }, [query, trainers]);

  return (
    <Dialog
      open={open}
      title={title}
      wide
      onClose={onClose}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {selected.length === 0 ? "Select at least one trainer" : `${selected.length} trainer${selected.length === 1 ? "" : "s"} selected`}
          </p>
          <button
            type="button"
            disabled={busy || selected.length === 0}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            onClick={() => void onConfirm(selected, notes.trim() || undefined)}
          >
            {busy ? "Saving…" : confirmLabel}
          </button>
        </div>
      }
    >
      {request ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
            <p className="font-semibold text-slate-900">{request.salesExecutive.name}</p>
            <p className="text-slate-500">{request.salesExecutive.email}</p>
            <p className="mt-2 text-slate-700">{request.course.title}</p>
            <p className="text-xs text-slate-500">Requested by {request.teamLead.name}</p>
            {request.notes.trim() ? (
              <div className="mt-3 border-t border-slate-200/80 pt-3">
                <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Note from Team Lead</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{request.notes.trim()}</p>
              </div>
            ) : null}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">Choose trainers</p>
                <p className="mt-0.5 text-xs text-slate-500">You can assign more than one trainer to this course.</p>
              </div>
              {selected.length > 0 ? (
                <button
                  type="button"
                  className="text-xs font-medium text-violet-700 hover:text-violet-900"
                  onClick={() => setSelected([])}
                >
                  Clear all
                </button>
              ) : null}
            </div>

            {selectedPeople.length > 0 ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {selectedPeople.map((trainer) => (
                  <button
                    key={trainer.id}
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 ring-1 ring-violet-100"
                    onClick={() => setSelected((current) => current.filter((id) => id !== trainer.id))}
                  >
                    {trainer.name}
                    <X className="h-3 w-3" />
                    <span className="sr-only">Remove {trainer.name}</span>
                  </button>
                ))}
              </div>
            ) : null}

            <label className="relative mb-2 block">
              <span className="sr-only">Search trainers</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search trainers by name or email"
                className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-violet-400"
              />
            </label>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {filtered.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-slate-500">No trainers match</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filtered.map((trainer) => {
                    const checked = selected.includes(trainer.id);
                    return (
                      <li key={trainer.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm transition ${
                            checked ? "bg-violet-50" : "hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                            checked={checked}
                            onChange={() =>
                              setSelected((current) =>
                                checked ? current.filter((id) => id !== trainer.id) : [...current, trainer.id],
                              )
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium text-slate-900">{trainer.name}</span>
                            <span className="block truncate text-xs text-slate-500">{trainer.email}</span>
                          </span>
                          {checked ? (
                            <span className="shrink-0 text-[11px] font-medium text-violet-700">Selected</span>
                          ) : null}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Approval note</span>
            <span className="mb-2 block text-xs text-slate-500">Optional note for your records.</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional approval note"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-400"
              rows={2}
            />
          </label>
        </div>
      ) : null}
    </Dialog>
  );
}

function StatusPill({ status }: { status: CourseRequestRow["status"] }) {
  const className =
    status === "PENDING"
      ? "bg-amber-50 text-amber-800"
      : status === "APPROVED"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-rose-50 text-rose-700";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>{status === "APPROVED" ? "Approved" : status === "PENDING" ? "Pending" : "Rejected"}</span>;
}
