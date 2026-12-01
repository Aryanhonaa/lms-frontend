"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock3 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { SwotReadGrid, relativeSwotTime } from "@/components/swot/swot-grid";
import { getAdminTraineeSwot } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import type { AdminSwotView, SwotVersion } from "@/types/swot";

export function AdminSwotDrawer({
  traineeId,
  traineeName,
  batchId,
  onClose,
}: {
  traineeId: string | null;
  traineeName?: string;
  batchId?: string | null;
  onClose: () => void;
}) {
  const [view, setView] = useState<AdminSwotView | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!traineeId) {
      setView(null);
      setSelectedBatchId("");
      setSelectedVersionId(null);
      return;
    }
    let cancelled = false;
    setError(null);
    setView(null);
    getAdminTraineeSwot(traineeId)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        setView(payload);
        const preferred = payload.batches.find((batch) => batch.batchId === batchId) ?? payload.batches[0];
        setSelectedBatchId(preferred?.batchId ?? "");
        setSelectedVersionId(preferred?.latest.id ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load SWOT");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, traineeId]);

  const batch = useMemo(
    () => view?.batches.find((row) => row.batchId === selectedBatchId) ?? view?.batches[0] ?? null,
    [selectedBatchId, view],
  );
  const version: SwotVersion | null =
    batch?.history.find((row) => row.id === selectedVersionId) ?? batch?.latest ?? null;
  const title = view?.trainee.name ?? traineeName ?? "Trainee";

  function chooseBatch(nextBatchId: string) {
    const next = view?.batches.find((row) => row.batchId === nextBatchId);
    setSelectedBatchId(nextBatchId);
    setSelectedVersionId(next?.latest.id ?? null);
  }

  return (
    <Dialog open={Boolean(traineeId)} title={title} onClose={onClose} side wide>
      {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      {!view && !error ? (
        <div className="space-y-3">
          <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        </div>
      ) : null}
      {view && !batch ? (
        <div className="rounded-2xl bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-900">No SWOT recorded</p>
          <p className="mt-1 text-sm text-slate-500">A trainer has not written an analysis for {title} yet.</p>
        </div>
      ) : null}
      {view && batch && version ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-violet-700 uppercase">SWOT analysis</p>
              <p className="mt-1 text-sm text-slate-500">
                {view.trainee.email}
                <span className="text-slate-300"> · </span>
                Read only
              </p>
            </div>
            {view.batches.length > 1 ? (
              <label className="grid min-w-56 gap-1 text-xs font-medium text-slate-500">
                Batch
                <select
                  value={batch.batchId}
                  onChange={(event) => chooseBatch(event.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-violet-400"
                >
                  {view.batches.map((row) => (
                    <option key={row.batchId} value={row.batchId}>
                      {row.batchName} · {row.programTitle}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{batch.batchName}</p>
            )}
          </div>

          <section className="rounded-2xl bg-slate-50/80 px-4 py-3 ring-1 ring-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {batch.batchName}
                  <span className="font-normal text-slate-500"> · {batch.programTitle}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {version.id === batch.latest.id ? "Current version" : "Earlier version"} by {version.author.name} ·{" "}
                  {relativeSwotTime(version.createdAt)}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  version.sharedWithTrainee ? "bg-violet-50 text-violet-700 ring-1 ring-violet-100" : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {version.sharedWithTrainee ? "Shared with trainee" : "Trainers and admins only"}
              </span>
            </div>
          </section>

          <SwotReadGrid value={version} notesLabel="Notes for the next trainer" emptyLabel="This version has no SWOT points." />

          <section className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/80">
            <p className="flex items-center gap-1.5 px-1 pb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <Clock3 className="h-3.5 w-3.5" />
              History · {batch.history.length}
            </p>
            <ul className="space-y-1">
              {batch.history.map((row, index) => {
                const active = row.id === version.id;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedVersionId(row.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                        active ? "bg-violet-50 ring-1 ring-violet-200" : "hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        <span className="font-medium text-slate-900">{index === 0 ? "Current" : `Version ${batch.history.length - index}`}</span>
                        <span className="text-slate-500">
                          {" "}
                          · {row.author.name} · {relativeSwotTime(row.createdAt)}
                        </span>
                      </span>
                      {row.sharedWithTrainee ? (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-100">
                          Shared
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}
    </Dialog>
  );
}
