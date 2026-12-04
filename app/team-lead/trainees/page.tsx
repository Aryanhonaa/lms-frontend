"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { listMyTrainees, type MyTraineesPage } from "@/lib/api/team-lead";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";

export default function MyTraineesPage() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [batchId, setBatchId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MyTraineesPage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      listMyTrainees({ q, batchId, page })
        .then((payload) => {
          setData(payload);
          setError(null);
        })
        .catch(() => setError("Unable to load your trainees."));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [q, batchId, page]);

  if (!user) return null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <TeamLeadShell title="My Trainees" user={user}>
      <p className="mb-4 max-w-2xl text-sm text-slate-500">
        People with an active handover to you. Open a name to read the batch journey, scores, and trainer notes.
      </p>
      <div className="mb-6 grid gap-3 sm:grid-cols-[1fr_16rem]">
        <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Search
          <input
            value={q}
            onChange={(event) => {
              setPage(1);
              setQ(event.target.value);
            }}
            placeholder="Name or email"
            className={`${fieldClass} mt-1 font-normal normal-case`}
          />
        </label>
        <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          Batch
          <select
            value={batchId}
            onChange={(event) => {
              setPage(1);
              setBatchId(event.target.value);
            }}
            className={`${fieldClass} mt-1 font-normal normal-case`}
          >
            <option value="">All batches</option>
            {data?.batches.map((batch) => (
              <option key={batch.id} value={batch.id}>{batch.name}</option>
            ))}
          </select>
        </label>
      </div>
      {error ? <ErrorState message={error} /> : null}
      {data === null && !error ? <LoadingState label="Loading trainees…" /> : null}
      {data && data.trainees.length === 0 ? (
        <EmptyState
          title={q.trim() || batchId ? "No trainees match your search" : "No trainees have been handed to you yet"}
          description={q.trim() || batchId ? "Try another name, email, or batch." : "When someone hands a trainee to you, they show up here."}
        />
      ) : null}
      {data && data.trainees.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-950/5">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Trainee</th>
                <th className="px-5 py-3 font-medium">Batch</th>
                <th className="px-5 py-3 font-medium">Courses</th>
                <th className="px-5 py-3 font-medium">Handed over</th>
                <th className="px-5 py-3 font-medium">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.trainees.map((row) => (
                <tr key={row.handoverId} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/team-lead/trainees/${row.trainee.id}?batchId=${row.batch.id}`} className="font-medium text-slate-900 hover:text-violet-700">
                        {row.trainee.name}
                      </Link>
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-100">
                        Handover
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{row.trainee.email}</p>
                  </td>
                  <td className="px-5 py-3 text-slate-700">{row.batch.name}</td>
                  <td className="px-5 py-3 text-slate-600">{row.programs.join(", ")}</td>
                  <td className="px-5 py-3 text-slate-600">{new Date(row.handedOverAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="px-5 py-3">
                    <span className="font-medium text-slate-900">{Math.round(row.completion)}%</span>
                    {row.outcome ? <span className="ml-2 text-xs text-slate-500">{row.outcome.toLowerCase()}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data && data.total > data.pageSize ? (
        <div className="mt-4 flex items-center gap-3 text-sm text-slate-600">
          <button type="button" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 disabled:opacity-40" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      ) : null}
    </TeamLeadShell>
  );
}
