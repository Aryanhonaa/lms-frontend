"use client";

import { useEffect, useState } from "react";
import { AdminPageHeader } from "@/features/admin/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { listAdminFeedback, moderateFeedback } from "@/lib/api/engagement";
import { TeamLeadFeedbackActions } from "@/features/engagement/team-lead-feedback-actions";
import { listAdminTeamLeadFeedback, type TeamLeadFeedbackItem } from "@/lib/api/team-lead";
import { ApiClientError } from "@/lib/api/client";
import type { FeedbackItem, FeedbackModerationStatus } from "@/types/engagement";

const CARD =
  "overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5";

const STATUSES: FeedbackModerationStatus[] = ["PENDING", "APPROVED", "REJECTED", "HIDDEN"];

function formatWhen(value: string): string {
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function AdminFeedbackPage() {
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedbackModerationStatus | "ALL">("ALL");
  const [source, setSource] = useState<"TRAINEE" | "TEAM_LEAD">("TRAINEE");
  const [leadItems, setLeadItems] = useState<TeamLeadFeedbackItem[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function reload(status?: FeedbackModerationStatus) {
    listAdminFeedback(status)
      .then((payload) => {
        setItems(payload.feedback);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiClientError ? err.message : "Unable to load feedback");
      });
  }

  useEffect(() => {
    if (source !== "TRAINEE") return;
    reload(filter === "ALL" ? undefined : filter);
  }, [filter, source]);

  useEffect(() => {
    if (source !== "TEAM_LEAD") return;
    listAdminTeamLeadFeedback()
      .then((payload) => setLeadItems(payload.feedback))
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load feedback"));
  }, [source]);

  async function setStatus(id: string, status: FeedbackModerationStatus) {
    setBusyId(id);
    try {
      await moderateFeedback(id, status, "admin");
      reload(filter === "ALL" ? undefined : filter);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to moderate");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Feedback"
        subtitle="Review trainee ratings and Team Lead feedback on courses."
        actions={
          <div className="flex gap-2">
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={source}
            onChange={(event) => setSource(event.target.value as "TRAINEE" | "TEAM_LEAD")}
          >
            <option value="TRAINEE">Trainee</option>
            <option value="TEAM_LEAD">Team Lead</option>
          </select>
          <select
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            value={filter}
            onChange={(event) => setFilter(event.target.value as FeedbackModerationStatus | "ALL")}
          >
            <option value="ALL">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase()}
              </option>
            ))}
          </select>
          </div>
        }
      />
      {source === "TEAM_LEAD" && leadItems ? (
        leadItems.length === 0 ? (
          <EmptyState title="No Team Lead feedback" description="Comments from Team Leads on approved courses will show up here." />
        ) : (
          <ul className="space-y-3">
            {leadItems.map((item) => (
              <li key={item.id} className={`${CARD} px-5 py-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="text-sm font-medium text-slate-900">
                    {item.author?.name ?? "Team Lead"} · {item.course?.title ?? "Course"}
                    {item.rating ? ` · ${item.rating}/5` : ""}
                  </p>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{item.status.toLowerCase()}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-700">{item.comment}</p>
                {item.reply ? (
                  <p className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                    Trainer reply{item.repliedBy?.name ? ` · ${item.repliedBy.name}` : ""}: {item.reply}
                  </p>
                ) : null}
                <TeamLeadFeedbackActions
                  item={item}
                  audience="admin"
                  onChanged={() => listAdminTeamLeadFeedback().then((payload) => setLeadItems(payload.feedback))}
                />
              </li>
            ))}
          </ul>
        )
      ) : null}
      {source === "TEAM_LEAD" ? null : (
      <>
      {error ? <ErrorState message={error} /> : null}
      {items === null && !error ? <LoadingState /> : null}
      {items && items.length === 0 ? (
        <EmptyState title="No feedback" description="Trainee submissions will appear here for moderation." />
      ) : null}
      {items && items.length > 0 ? (
        <section className={CARD}>
          <ul className="divide-y divide-slate-100">
            {items.map((item) => (
              <li key={item.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {item.author.name} · {item.rating}/5 · {item.targetKind.toLowerCase()}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{item.comment || "No comment"}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {item.program?.title ?? "No program"} · {formatWhen(item.createdAt)} · {item.status.toLowerCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {STATUSES.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-800 disabled:opacity-50"
                        disabled={busyId === item.id || item.status === status}
                        onClick={() => setStatus(item.id, status)}
                      >
                        {status.toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </>
      )}
    </>
  );
}
