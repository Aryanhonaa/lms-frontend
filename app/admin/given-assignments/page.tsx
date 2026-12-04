"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/features/admin/page-header";
import { listAdminGivenAssignments } from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { fieldClass } from "@/lib/ui/form-classes";
import type { GivenAssignmentListItem } from "@/types/given-assignment";

export default function AdminGivenAssignmentsPage() {
  const [rows, setRows] = useState<GivenAssignmentListItem[]>([]);
  const [trainer, setTrainer] = useState("");
  const [batch, setBatch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAdminGivenAssignments()
      .then((payload) => {
        setRows(payload.assignments);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load assignments"));
  }, []);

  const trainers = useMemo(() => [...new Set(rows.map((row) => row.createdBy.name))], [rows]);
  const batches = useMemo(
    () =>
      [
        ...new Map(
          rows.map((row) => [
            row.batch?.id ?? "sales-executives",
            row.batch?.name ?? "Sales Executives",
          ]),
        ).entries(),
      ],
    [rows],
  );
  const visible = rows.filter(
    (row) =>
      (trainer ? row.createdBy.name === trainer : true) &&
      (batch
        ? batch === "sales-executives"
          ? !row.batch
          : row.batch?.id === batch
        : true),
  );

  return (
    <>
      <AdminPageHeader title="Trainer assignments" subtitle="Read-only view of assignments trainers created outside a course." />
      <div className="mb-4 flex flex-wrap gap-3">
        <select className={fieldClass} value={batch} onChange={(event) => setBatch(event.target.value)}>
          <option value="">All batches</option>
          {batches.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <select className={fieldClass} value={trainer} onChange={(event) => setTrainer(event.target.value)}>
          <option value="">All trainers</option>
          {trainers.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs tracking-wide text-slate-400 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Assignment</th>
              <th className="px-4 py-3 font-medium">Trainer</th>
              <th className="px-4 py-3 font-medium">Batch</th>
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3 font-medium text-slate-900">
                  <Link href={`/admin/given-assignments/${row.id}`} className="hover:text-violet-700">{row.title}</Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{row.createdBy.name}</td>
                <td className="px-4 py-3 text-slate-600">{row.batch?.name ?? "Sales Executives"}</td>
                <td className="px-4 py-3 text-slate-600">{formatKathmandu(row.dueAt)}</td>
                <td className="px-4 py-3 text-slate-600">{row.counts.submitted}/{row.counts.assigned} submitted · {row.counts.graded} graded</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && !error ? <p className="px-4 py-6 text-sm text-slate-500">No trainer assignments.</p> : null}
      </section>
    </>
  );
}
