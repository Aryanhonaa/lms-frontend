"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { SwotEditor } from "@/components/swot/swot-editor";
import { getTrainerSwot } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import type { TrainerSwotView } from "@/types/swot";

export function SwotDrawer({
  traineeId,
  traineeName,
  batchId,
  onClose,
  onSaved,
}: {
  traineeId: string | null;
  traineeName?: string;
  batchId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [view, setView] = useState<TrainerSwotView | null>(null);
  const [selectedBatch, setSelectedBatch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!traineeId) {
      setView(null);
      return;
    }
    let cancelled = false;
    setError(null);
    getTrainerSwot(traineeId, batchId || undefined)
      .then((payload) => {
        if (!cancelled) {
          setView(payload);
          setSelectedBatch(payload.batchId);
        }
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

  useEffect(() => {
    if (!traineeId || !selectedBatch || selectedBatch === view?.batchId) {
      return;
    }
    let cancelled = false;
    getTrainerSwot(traineeId, selectedBatch)
      .then((payload) => {
        if (!cancelled) {
          setView(payload);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load SWOT");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBatch, traineeId, view?.batchId]);

  const title = view?.trainee.name ?? traineeName ?? "Trainee";
  const activeBatch = view?.batches.find((batch) => batch.id === view.batchId);

  return (
    <Dialog open={Boolean(traineeId)} title={title} onClose={onClose} side wide>
      {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      {!view && !error ? <p className="text-sm text-slate-500">Loading SWOT…</p> : null}
      {view ? (
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-violet-700 uppercase">SWOT analysis</p>
            <p className="mt-1 text-sm text-slate-500">
              {activeBatch ? activeBatch.programTitle : "Record how this trainee is doing in the batch."}
              {view.latest ? (
                <>
                  {" "}
                  · Added by <span className="font-medium text-slate-700">{view.latest.author.name}</span>
                </>
              ) : null}
            </p>
          </div>
          {view.batches.length > 1 ? (
            <label className="grid min-w-48 gap-1 text-xs font-medium text-slate-500">
              Batch
              <select
                value={selectedBatch}
                onChange={(event) => setSelectedBatch(event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-violet-400"
              >
                {view.batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name} · {batch.programTitle}
                  </option>
                ))}
              </select>
            </label>
          ) : activeBatch ? (
            <p className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{activeBatch.name}</p>
          ) : null}
        </div>
      ) : null}
      {view ? (
        <SwotEditor
          key={`${view.trainee.id}:${view.batchId}:${view.latest?.id ?? "new"}`}
          traineeId={view.trainee.id}
          batchId={view.batchId}
          latest={view.latest}
          history={view.history}
          onSaved={() => onSaved?.()}
        />
      ) : null}
    </Dialog>
  );
}
