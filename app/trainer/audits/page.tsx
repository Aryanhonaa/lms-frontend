"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { TrainerShell } from "@/components/trainer-shell";
import { UserAvatar } from "@/components/user-avatar";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { AuditScopeSelect } from "@/features/audits/audit-scope-select";
import { getTraineeAudits, listAuditBatches, listAuditBatchTrainees } from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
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
  const [loading, setLoading] = useState(true);
  const [traineesLoading, setTraineesLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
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
      setTrainees([]);
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LAST_BATCH_KEY, batchId);
    }
    let cancelled = false;
    setTraineesLoading(true);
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
      })
      .finally(() => {
        if (!cancelled) setTraineesLoading(false);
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
      setSummary(null);
      return;
    }
    let cancelled = false;
    setSummaryLoading(true);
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
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, traineeId]);

  const batchOptions = useMemo(
    () =>
      batches.map((batch) => ({
        id: batch.id,
        title: batch.name,
        subtitle: `${batch.traineeCount} trainee${batch.traineeCount === 1 ? "" : "s"}${
          batch.code ? ` · ${batch.code}` : ""
        }`,
        meta: batch.startDate ? `Starts ${batch.startDate}` : undefined,
      })),
    [batches],
  );

  const traineeOptions = useMemo(
    () =>
      trainees.map((row) => ({
        id: row.id,
        title: row.name,
        subtitle: row.email,
        meta:
          row.auditCount > 0
            ? `${row.auditCount} audit${row.auditCount === 1 ? "" : "s"}${
                row.averageScore != null ? ` · avg ${row.averageScore}` : ""
              }${row.lastAuditDate ? ` · last ${row.lastAuditDate}` : ""}`
            : "Not audited yet",
        badge: row.auditCount > 0 ? "Done" : "New",
        leading: <UserAvatar name={row.name} size="sm" />,
      })),
    [trainees],
  );

  const selectedBatch = batches.find((batch) => batch.id === batchId);
  const selectedTrainee = trainees.find((row) => row.id === traineeId);

  if (!user) return null;

  return (
    <TrainerShell title="Audit Report" user={user}>
      <div className="space-y-4">
        <header className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
          <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Quality coaching</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">Call & Chat audits</h1>
          <p className="mt-1 text-sm text-slate-500">
            Choose batch and trainee, then record or review Call and Chat audits.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <AuditScopeSelect
              label="Batch"
              placeholder="Choose batch"
              value={batchId}
              options={batchOptions}
              disabled={!batches.length}
              loading={loading}
              searchPlaceholder="Search batches…"
              emptyLabel={batches.length ? "No batches match" : "No batches available"}
              onChange={(nextId) => {
                setBatchId(nextId);
                setTraineeId("");
                setSummary(null);
              }}
            />
            <AuditScopeSelect
              label="Trainee"
              placeholder={batchId ? "Choose trainee" : "Choose a batch first"}
              value={traineeId}
              options={traineeOptions}
              disabled={!batchId || traineesLoading}
              loading={traineesLoading}
              searchPlaceholder="Search name or email…"
              emptyLabel={trainees.length ? "No trainees match" : "No trainees in this batch"}
              onChange={setTraineeId}
            />
          </div>
        </header>

        {error ? <ErrorState message={error} /> : null}

        {loading ? (
          <section className="rounded-2xl bg-white px-5 ring-1 ring-slate-950/5">
            <LoadingState label="Loading audit workspace…" />
          </section>
        ) : !traineeId ? (
          <section className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-slate-950/5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <p className="mt-4 text-base font-semibold text-slate-900">
              {!batchId ? "Choose a batch" : "Choose a trainee"}
            </p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {!batchId
                ? "Open the Batch dropdown above to get started."
                : `Open the Trainee dropdown to audit someone in ${selectedBatch?.name ?? "this batch"}.`}
            </p>
            {!batchId && !batches.length ? (
              <div className="mt-4">
                <EmptyState title="No batches" description="No assigned batches are available for audits." />
              </div>
            ) : null}
          </section>
        ) : summaryLoading || !selectedTrainee || !summary ? (
          <section className="rounded-2xl bg-white px-5 py-8 ring-1 ring-slate-950/5">
            <LoadingState label="Loading audits…" />
          </section>
        ) : (
          <AuditHistoryPanel
            key={`${traineeId}:${batchId}`}
            traineeId={traineeId}
            traineeName={selectedTrainee.name}
            batchId={batchId}
            batchName={selectedBatch?.name ?? "Batch"}
            initial={summary}
          />
        )}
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
