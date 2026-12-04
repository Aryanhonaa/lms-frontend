"use client";

import { useState } from "react";
import { Clock3 } from "lucide-react";
import { SwotReadGrid, relativeSwotTime } from "@/components/swot/swot-grid";
import { EmptyNote } from "@/features/trainee-profile/profile-ui";

export type ReadonlySwotVersion = {
  id: string;
  strengths: string;
  weaknesses: string;
  opportunities: string;
  threats: string;
  notes?: string;
  createdAt: string;
  author: { name: string };
};

export function ReadonlySwot({ history }: { history: ReadonlySwotVersion[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(history[0]?.id ?? null);
  const selected = history.find((row) => row.id === selectedId) ?? history[0] ?? null;

  if (!selected) {
    return <EmptyNote>No SWOT recorded yet.</EmptyNote>;
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">
          Added by <span className="font-medium text-slate-800">{history[history.length - 1]?.author.name}</span>
          {history[0] && history[history.length - 1]?.author.name !== history[0].author.name ? (
            <>
              {" "}
              · Updated by <span className="font-medium text-slate-800">{history[0].author.name}</span>
            </>
          ) : null}
          <span className="text-slate-400"> · {relativeSwotTime(selected.createdAt)}</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">Read only · trainers and admins only</p>
      </div>

      <SwotReadGrid
        value={{ ...selected, notes: selected.notes ?? "" }}
        notesLabel="Notes"
        emptyLabel="This version has no SWOT points."
      />

      {history.length > 1 ? (
        <section className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
          <p className="flex items-center gap-1.5 px-1 pb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <Clock3 className="h-3.5 w-3.5" />
            History · {history.length}
          </p>
          <ul className="space-y-1">
            {history.map((row, index) => {
              const active = row.id === selected.id;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                      active ? "bg-white ring-1 ring-violet-200" : "hover:bg-white"
                    }`}
                  >
                    <span>
                      <span className="font-medium text-slate-900">{index === 0 ? "Current" : row.author.name}</span>
                      <span className="text-slate-500"> · {relativeSwotTime(row.createdAt)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
