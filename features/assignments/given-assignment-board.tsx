"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { listGivenAssignments } from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { GivenAssignmentListItem, GivenAssignmentStatus } from "@/types/given-assignment";

const STATUSES: Array<{ id: "" | GivenAssignmentStatus; label: string }> = [
  { id: "", label: "All" },
  { id: "PUBLISHED", label: "Published" },
  { id: "CLOSED", label: "Closed" },
];

export function GivenAssignmentBoard({
  batchId,
  batchName,
  showCreateAction = true,
}: {
  batchId?: string;
  batchName?: string;
  showCreateAction?: boolean;
}) {
  const [rows, setRows] = useState<GivenAssignmentListItem[]>([]);
  const [status, setStatus] = useState<"" | GivenAssignmentStatus>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(batchId));

  useEffect(() => {
    if (!batchId) {
      setRows([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    listGivenAssignments({ batchId, status: status || undefined })
      .then((payload) => {
        if (cancelled) return;
        setRows(
          payload.assignments.filter((row) => row.batch?.id === batchId && row.status !== "DRAFT"),
        );
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainer assignments");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, status]);

  const items = useMemo(() => rows, [rows]);
  const label = batchName || items[0]?.batch?.name;

  return (
    <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-slate-950/5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Given to this batch</h2>
          <p className="mt-1 text-sm text-slate-500">
            {label
              ? `Extra work for ${label} only — not part of the course curriculum.`
              : "Give work to a batch or a few trainees without editing the course."}
          </p>
        </div>
        {showCreateAction ? (
          <Link href={`/trainer/given-assignments/new${batchId ? `?batchId=${batchId}` : ""}`} className={primaryButtonClass}>
            <Plus className="h-4 w-4" />
            New assignment
          </Link>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {STATUSES.map((item) => (
          <button
            key={item.id || "all"}
            type="button"
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${status === item.id ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"}`}
            onClick={() => setStatus(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      {loading ? <p className="mt-4 text-sm text-slate-500">Loading…</p> : null}
      {!loading && !batchId ? <p className="mt-4 text-sm text-slate-500">Choose a batch above to see trainer assignments.</p> : null}
      {!loading && batchId && items.length === 0 && !error ? (
        <p className="mt-4 text-sm text-slate-500">
          No batch-only assignments for {label ?? "this batch"} yet. Use New assignment to give work to this cohort.
        </p>
      ) : null}
      {!loading && items.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Trainer</span>
                  <span className="text-xs text-slate-500">{item.status.toLowerCase()}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-sm text-slate-500">
                  Due {formatKathmandu(item.dueAt)} · {item.counts.submitted}/{item.counts.assigned} submitted · {item.counts.late} late ·{" "}
                  {item.counts.graded} graded
                </p>
                {item.counts.waiting > 0 ? (
                  <p className="mt-1 text-xs font-semibold text-amber-700">
                    {item.counts.waiting} waiting for review
                  </p>
                ) : null}
              </div>
              <Link
                href={`/trainer/given-assignments/${item.id}`}
                className={item.counts.waiting > 0 ? primaryButtonClass : secondaryButtonClass}
              >
                {item.counts.waiting > 0 ? "Review" : "Open"}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
