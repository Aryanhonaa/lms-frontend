"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck, Search } from "lucide-react";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { getTraineeAudits, listAuditBatches, listAuditBatchTrainees } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { AuditBatchOption, AuditTraineeRow, AuditTraineeSummary } from "@/types/audit";

const LAST_BATCH_KEY = "lms.trainer.audits.lastBatchId";

function AuditsWorkspace() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [batches, setBatches] = useState<AuditBatchOption[]>([]);
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [trainees, setTrainees] = useState<AuditTraineeRow[]>([]);
  const [traineeId, setTraineeId] = useState(searchParams.get("traineeId") ?? "");
  const [summary, setSummary] = useState<AuditTraineeSummary | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listAuditBatches()
      .then((payload) => {
        if (cancelled) return;
        setBatches(payload.batches);
        const remembered =
          typeof window !== "undefined" ? window.localStorage.getItem(LAST_BATCH_KEY) : null;
        const initial =
          searchParams.get("batchId") ||
          (remembered && payload.batches.some((batch) => batch.id === remembered) ? remembered : "") ||
          payload.batches[0]?.id ||
          "";
        setBatchId(initial);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load batches");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  useEffect(() => {
    if (!batchId) {
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LAST_BATCH_KEY, batchId);
    }
    let cancelled = false;
    const requestedTrainee = searchParams.get("traineeId") ?? "";
    listAuditBatchTrainees(batchId)
      .then((payload) => {
        if (cancelled) return;
        setTrainees(payload.trainees);
        setTraineeId((current) => {
          if (current && payload.trainees.some((row) => row.id === current)) {
            return current;
          }
          if (requestedTrainee && payload.trainees.some((row) => row.id === requestedTrainee)) {
            return requestedTrainee;
          }
          return "";
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainees");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, searchParams]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (batchId) params.set("batchId", batchId);
    if (traineeId) params.set("traineeId", traineeId);
    const queryString = params.toString();
    router.replace(queryString ? `/trainer/audits?${queryString}` : "/trainer/audits");
  }, [batchId, router, traineeId]);

  useEffect(() => {
    if (!batchId || !traineeId) {
      return;
    }
    let cancelled = false;
    getTraineeAudits(traineeId, batchId)
      .then((payload) => {
        if (!cancelled) {
          setSummary(payload);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load audits");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, traineeId]);

  const visibleTrainees = batchId ? trainees : [];
  const visibleSummary = batchId && traineeId ? summary : null;

  const filteredTrainees = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return visibleTrainees;
    return visibleTrainees.filter((row) => `${row.name} ${row.email}`.toLowerCase().includes(needle));
  }, [query, visibleTrainees]);

  const selectedBatch = batches.find((batch) => batch.id === batchId);
  const selectedTrainee = visibleTrainees.find((row) => row.id === traineeId);

  if (!user) return null;

  return (
    <TrainerShell title="Audit Report" user={user}>
      <div className="space-y-5">
        <section className="rounded-2xl bg-gradient-to-br from-violet-50 via-fuchsia-50 to-rose-50 p-5 ring-1 ring-violet-100">
          <p className="text-xs font-semibold tracking-[0.18em] text-violet-700 uppercase">Quality coaching</p>
          <h2 className="mt-2 text-xl font-semibold text-slate-900">Call & Chat audits</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Pick a batch, open a trainee, and record scored Call or Chat audits with attachments and full history.
          </p>
          <label className="mt-4 block max-w-md text-xs font-semibold tracking-wide text-violet-800 uppercase">
            1. Batch
            <select
              className={`${fieldClass} mt-1.5 bg-white font-normal text-slate-900 normal-case`}
              value={batchId}
              disabled={!batches.length}
              onChange={(event) => {
                setBatchId(event.target.value);
                setTraineeId("");
                setSummary(null);
              }}
            >
              {!batches.length ? <option value="">No assigned batches</option> : null}
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name} · {batch.programTitle}
                </option>
              ))}
            </select>
          </label>
        </section>

        {error ? <ErrorState message={error} /> : null}
        {loading ? (
          <section className="rounded-2xl bg-white px-5 ring-1 ring-slate-950/5">
            <LoadingState label="Loading audit workspace…" />
          </section>
        ) : null}

        {!loading && batchId && !traineeId ? (
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                  <ClipboardCheck className="h-4 w-4 text-violet-600" />
                  2. Trainees
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">{selectedBatch?.name}</p>
              </div>
              <label className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name or email"
                  className={`${fieldClass} pl-9`}
                />
              </label>
            </div>
            {filteredTrainees.length === 0 ? (
              <div className="px-5 py-8">
                <EmptyState title="No trainees in this batch" description="Enroll trainees before recording audits." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredTrainees.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-violet-50/40"
                      onClick={() => setTraineeId(row.id)}
                    >
                      <div>
                        <p className="font-medium text-slate-900">{row.name}</p>
                        <p className="text-sm text-slate-500">{row.email}</p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="font-medium text-slate-800">{row.auditCount} audits</p>
                        <p className="text-slate-500">
                          {row.lastAuditDate ? `Last ${row.lastAuditDate}` : "No audits yet"}
                          {row.averageScore != null ? ` · avg ${row.averageScore}` : ""}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {!loading && batchId && traineeId && selectedTrainee && visibleSummary ? (
          <div className="space-y-3">
            <button
              type="button"
              className="text-sm font-medium text-violet-700"
              onClick={() => setTraineeId("")}
            >
              ← Back to trainees
            </button>
            <AuditHistoryPanel
              key={`${traineeId}:${batchId}:${visibleSummary.summary.total}`}
              traineeId={traineeId}
              traineeName={selectedTrainee.name}
              batchId={batchId}
              batchName={selectedBatch ? `${selectedBatch.name} · ${selectedBatch.programTitle}` : "Batch"}
              initial={visibleSummary}
            />
          </div>
        ) : null}
      </div>
    </TrainerShell>
  );
}

export default function TrainerAuditsPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading audits…</p>}>
      <AuditsWorkspace />
    </Suspense>
  );
}
