"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Search, Users } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/user-avatar";
import { enrollIntoBatch } from "@/lib/api/batches";
import { listEligibleTrainees, type EligibleTrainee } from "@/lib/api/enrollments";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function EnrollTraineesDialog({
  open,
  programId,
  programTitle,
  batchId,
  batchName,
  batchStart,
  onClose,
  onEnrolled,
}: {
  open: boolean;
  programId: string;
  programTitle: string;
  batchId: string;
  batchName: string;
  batchStart?: string | null;
  onClose: () => void;
  onEnrolled?: (enrolledCount: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [trainees, setTrainees] = useState<EligibleTrainee[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [today] = useState(localToday);
  const defaultJoined = batchStart && batchStart > today ? batchStart.slice(0, 10) : today;
  const [joinedAt, setJoinedAt] = useState(defaultJoined);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    listEligibleTrainees(programId, debounced, batchId)
      .then((payload) => {
        if (!cancelled) {
          setTrainees(payload.trainees);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTrainees([]);
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainees.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, debounced, open, programId]);

  function close() {
    setQuery("");
    setDebounced("");
    setSelected(new Set());
    setTrainees(null);
    setError(null);
    setResult(null);
    setJoinedAt(defaultJoined);
    onClose();
  }

  const available = useMemo(() => trainees ?? [], [trainees]);
  const enrollable = useMemo(() => available.filter((row) => !row.enrolled), [available]);
  const alreadyEnrolledCount = available.length - enrollable.length;
  const selectedCount = selected.size;
  const visibleSelectedCount = enrollable.filter((row) => selected.has(row.id)).length;
  const allVisibleSelected = enrollable.length > 0 && visibleSelectedCount === enrollable.length;

  function toggle(id: string, enrolled: boolean) {
    if (enrolled) {
      return;
    }
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of enrollable) {
        next.add(row.id);
      }
      return next;
    });
  }

  function clearVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of enrollable) {
        next.delete(row.id);
      }
      return next;
    });
  }

  function clearAll() {
    setSelected(new Set());
  }

  async function enroll() {
    if (selectedCount === 0) {
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const payload = await enrollIntoBatch(batchId, [...selected], joinedAt || undefined);
      onEnrolled?.(payload.enrolledCount);
      if (payload.enrolledCount > 0) {
        close();
        return;
      }
      const parts: string[] = [];
      if (payload.alreadyEnrolledCount > 0) {
        parts.push(`${payload.alreadyEnrolledCount} were already enrolled`);
      }
      if (payload.skippedCount > 0) {
        parts.push(`${payload.skippedCount} could not be enrolled`);
      }
      setResult(parts.length > 0 ? `${parts.join(". ")}.` : "No new trainees were enrolled.");
      setSelected(new Set());
      const refreshed = await listEligibleTrainees(programId, debounced, batchId);
      setTrainees(refreshed.trainees);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to enroll selected trainees.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title={batchName ? `Enroll into ${batchName}` : "Enroll trainees"}
      onClose={close}
      side
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {selectedCount === 0
                ? "No trainees selected"
                : `${selectedCount} trainee${selectedCount === 1 ? "" : "s"} selected`}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {enrollable.length} available
              {alreadyEnrolledCount > 0 ? ` · ${alreadyEnrolledCount} already in batch` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {selectedCount > 0 ? (
              <button type="button" className={secondaryButtonClass} disabled={busy} onClick={clearAll}>
                Clear
              </button>
            ) : (
              <button type="button" className={secondaryButtonClass} disabled={busy} onClick={close}>
                Cancel
              </button>
            )}
            <button
              type="button"
              className={primaryButtonClass}
              disabled={busy || selectedCount === 0}
              onClick={() => void enroll()}
            >
              {busy
                ? "Enrolling…"
                : selectedCount === 0
                  ? "Enroll selected"
                  : `Enroll ${selectedCount} trainee${selectedCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      }
    >
      <div className="mb-4 rounded-xl bg-slate-50 px-3.5 py-3 ring-1 ring-slate-950/5">
        <p className="text-sm font-medium text-slate-900">{programTitle}</p>
        <p className="mt-0.5 text-xs text-slate-500">
          {batchName ? `Batch · ${batchName}` : "Choose who should join this batch"}
        </p>
      </div>

      <label className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
          <CalendarDays className="h-4 w-4 text-slate-400" />
          Joined on
        </span>
        <input
          type="date"
          value={joinedAt}
          max={today}
          onChange={(event) => setJoinedAt(event.target.value)}
          className={`${fieldClass} max-w-44`}
        />
      </label>

      <label className="relative mb-3 block">
        <span className="sr-only">Search trainees</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or email"
          className={`${fieldClass} pl-9`}
        />
      </label>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Users className="h-3.5 w-3.5" />
          {trainees === null
            ? "Loading…"
            : debounced
              ? `${available.length} match${available.length === 1 ? "" : "es"}`
              : `${enrollable.length} ready to enroll`}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-50 disabled:opacity-40"
            disabled={enrollable.length === 0 || allVisibleSelected}
            onClick={selectAllVisible}
          >
            Select all{debounced ? " matches" : ""}
          </button>
          <button
            type="button"
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
            disabled={visibleSelectedCount === 0}
            onClick={clearVisible}
          >
            Clear visible
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
          {error}
        </p>
      ) : null}
      {result ? (
        <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-100">
          {result}
        </p>
      ) : null}

      {trainees === null && !error ? (
        <div className="space-y-2" aria-hidden>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : null}

      {trainees && available.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            {debounced ? "No trainees match that search" : "No eligible trainees"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {debounced
              ? "Try another name or email."
              : "Everyone eligible may already be enrolled in this batch."}
          </p>
        </div>
      ) : null}

      {available.length > 0 ? (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {available.map((trainee) => {
            const checked = selected.has(trainee.id);
            return (
              <li key={trainee.id}>
                <button
                  type="button"
                  disabled={trainee.enrolled}
                  onClick={() => toggle(trainee.id, trainee.enrolled)}
                  className={`flex w-full items-center gap-3 px-3 py-3 text-left transition ${
                    trainee.enrolled
                      ? "cursor-default bg-slate-50/80"
                      : checked
                        ? "bg-violet-50 hover:bg-violet-50"
                        : "bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                      trainee.enrolled
                        ? "border-slate-200 bg-slate-100 text-slate-300"
                        : checked
                          ? "border-violet-600 bg-violet-600 text-white"
                          : "border-slate-300 bg-white text-transparent"
                    }`}
                    aria-hidden
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <UserAvatar name={trainee.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{trainee.name}</span>
                    <span className="block truncate text-xs text-slate-500">{trainee.email}</span>
                  </span>
                  {trainee.enrolled ? (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-100">
                      Enrolled
                    </span>
                  ) : checked ? (
                    <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                      Selected
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Dialog>
  );
}
