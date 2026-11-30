"use client";

import { useEffect, useState } from "react";
import { TraineeShell } from "@/components/trainee-shell";
import { SwotReadGrid } from "@/components/swot/swot-grid";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { getMySwot } from "@/lib/api/swot";
import { useAuth } from "@/providers/auth-provider";
import type { SwotVersion } from "@/types/swot";

export default function TraineeSwotPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<SwotVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMySwot()
      .then((payload) => setRows(payload.swots))
      .catch(() => setError("Unable to load your SWOT."));
  }, []);

  if (!user) {
    return null;
  }

  return (
    <TraineeShell title="SWOT" user={user}>
      {error ? <ErrorState message={error} /> : null}
      {rows === null && !error ? <LoadingState label="Loading SWOT…" /> : null}
      {rows && rows.length === 0 ? (
        <EmptyState title="No SWOT shared yet" description="When your trainer shares a SWOT with you, it will show up here." />
      ) : null}
      <div className="space-y-4">
        {rows?.map((row) => (
          <section key={row.id} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
            <p className="text-sm text-slate-500">
              {row.programTitle} · {row.batchName}
            </p>
            <div className="mt-3">
              <SwotReadGrid value={{ ...row, notes: "" }} hideNotes />
            </div>
          </section>
        ))}
      </div>
    </TraineeShell>
  );
}
