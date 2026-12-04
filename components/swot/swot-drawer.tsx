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

  const title = view?.trainee.name ?? traineeName ?? "Trainee";

  return (
    <Dialog open={Boolean(traineeId)} title={title} onClose={onClose} side wide>
      {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      {!view && !error ? <p className="text-sm text-slate-500">Loading SWOT…</p> : null}
      {view ? (
        <div className="mb-5">
          <p className="text-xs font-semibold tracking-wide text-violet-700 uppercase">SWOT analysis</p>
          <p className="mt-1 text-sm text-slate-500">One SWOT per trainee · trainers and admins only</p>
        </div>
      ) : null}
      {view ? (
        <SwotEditor
          key={`${view.trainee.id}:${view.latest?.id ?? "new"}`}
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
