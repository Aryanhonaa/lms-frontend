"use client";

import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { SwotReadGrid, relativeSwotTime } from "@/components/swot/swot-grid";
import { getAdminTraineeSwot } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import type { AdminSwotView, SwotVersion } from "@/types/swot";

export function AdminSwotDrawer({
  traineeId,
  traineeName,
  onClose,
}: {
  traineeId: string | null;
  traineeName?: string;
  batchId?: string | null;
  onClose: () => void;
}) {
  const [view, setView] = useState<AdminSwotView | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!traineeId) {
      setView(null);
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
        setSelectedVersionId(payload.latest?.id ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load SWOT");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [traineeId]);

  const version: SwotVersion | null = view?.history.find((row) => row.id === selectedVersionId) ?? view?.latest ?? null;
  const title = view?.trainee.name ?? traineeName ?? "Trainee";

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
      {view && !version ? (
        <div className="rounded-2xl bg-slate-50 px-4 py-8 text-center">
          <p className="text-sm font-medium text-slate-900">No SWOT recorded</p>
          <p className="mt-1 text-sm text-slate-500">A trainer has not written an analysis for {title} yet.</p>
        </div>
      ) : null}
      {view && view.latest && version ? (
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold tracking-wide text-violet-700 uppercase">SWOT analysis</p>
            <p className="mt-1 text-sm text-slate-500">
              {view.trainee.email}
              <span className="text-slate-300"> · </span>
              Read only
            </p>
          </div>

          <section className="rounded-2xl bg-slate-50/80 px-4 py-3 ring-1 ring-slate-200/80">
            <p className="text-sm font-semibold text-slate-900">
              {version.id === view.latest.id ? "Current version" : "Earlier version"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              By {version.author.name} · {relativeSwotTime(version.createdAt)}
            </p>
          </section>

          <SwotReadGrid value={version} notesLabel="Notes" emptyLabel="This version has no SWOT points." />

          <section className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/80">
            <p className="flex items-center gap-1.5 px-1 pb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <Clock3 className="h-3.5 w-3.5" />
              History · {view.history.length}
            </p>
            <ul className="space-y-1">
              {view.history.map((row, index) => {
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
                        <span className="font-medium text-slate-900">{index === 0 ? "Current" : `Version ${view.history.length - index}`}</span>
                        <span className="text-slate-500">
                          {" "}
                          · {row.author.name} · {relativeSwotTime(row.createdAt)}
                        </span>
                      </span>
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
