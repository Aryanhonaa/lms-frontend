"use client";

import { useState } from "react";
import { ResultDialog } from "@/components/ui/result-dialog";
import { ApiClientError } from "@/lib/api/client";
import { updateTeamLeadFeedback, type TeamLeadFeedbackItem } from "@/lib/api/team-lead";
import { fieldClass, secondaryButtonClass } from "@/lib/ui/form-classes";

export function TeamLeadFeedbackActions({
  item,
  audience,
  onChanged,
}: {
  item: TeamLeadFeedbackItem;
  audience: "admin" | "trainer";
  onChanged: () => void;
}) {
  const [reply, setReply] = useState(item.reply ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; title: string; description: string } | null>(null);

  async function save(input: { status?: TeamLeadFeedbackItem["status"]; reply?: string }, success: { title: string; description: string }) {
    setBusy(true);
    try {
      await updateTeamLeadFeedback(item.id, input, audience);
      setResult({ tone: "success", ...success });
      onChanged();
    } catch (error) {
      setResult({
        tone: "error",
        title: "Couldn't update feedback",
        description: error instanceof ApiClientError ? error.message : "Try again in a moment.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        {item.status === "NEW" ? (
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={busy}
          onClick={() =>
            void save(
              { status: "ACKNOWLEDGED" },
              { title: "Marked as acknowledged", description: "The Team Lead can see that this comment has been seen." },
            )
          }
        >
          Acknowledge
        </button>
        ) : null}
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={busy || item.status === "RESOLVED"}
          onClick={() =>
            void save(
              { status: "RESOLVED" },
              { title: "Marked as resolved", description: "The Team Lead can see that this comment is resolved." },
            )
          }
        >
          Resolve
        </button>
      </div>
      <label className="block text-sm font-medium text-slate-800">
        Reply
        <textarea
          rows={3}
          className={`${fieldClass} mt-1 font-normal`}
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          placeholder="Optional note back to the Team Lead"
        />
      </label>
      <button
        type="button"
        className={secondaryButtonClass}
        disabled={busy || reply.trim().length === 0}
        onClick={() =>
          void save(
            { reply: reply.trim() },
            { title: "Reply sent", description: "The Team Lead will see this under My Feedback." },
          )
        }
      >
        {busy ? "Saving…" : "Send reply"}
      </button>
      <ResultDialog
        open={Boolean(result)}
        tone={result?.tone ?? "success"}
        title={result?.title ?? ""}
        description={result?.description ?? ""}
        onPrimary={() => setResult(null)}
      />
    </div>
  );
}
