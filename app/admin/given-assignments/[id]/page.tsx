"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AdminPageHeader } from "@/features/admin/page-header";
import { apiClient } from "@/lib/api/client";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import type { GivenAssignmentDetail } from "@/types/given-assignment";

export default function AdminGivenAssignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<GivenAssignmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient<GivenAssignmentDetail>(`/admin/given-assignments/${params.id}`)
      .then(setDetail)
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load assignment"));
  }, [params.id]);

  return (
    <>
      <AdminPageHeader title={detail?.assignment.title ?? "Assignment"} subtitle="Read only" crumbLabel={detail?.assignment.title} />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {detail ? (
        <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
          <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">
            {detail.assignment.batch?.name ?? "Sales Executives"} · Due {formatKathmandu(detail.assignment.dueAt)} · {detail.assignment.createdBy.name}
          </p>
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs tracking-wide text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-2 font-medium">Trainee</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Marks</th>
              </tr>
            </thead>
            <tbody>
              {detail.trainees.map((row) => (
                <tr key={row.trainee.id} className="border-t border-slate-100">
                  <td className="px-4 py-2">{row.trainee.name}</td>
                  <td className="px-4 py-2">{row.state}</td>
                  <td className="px-4 py-2">{row.submission?.marks ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </>
  );
}
