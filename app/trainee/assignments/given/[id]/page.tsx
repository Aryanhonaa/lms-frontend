"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Clock3 } from "lucide-react";
import { TraineeShell } from "@/components/trainee-shell";
import { getMyGivenAssignment, submitMyGivenAssignment } from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { fieldClass, primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { TraineeGivenDetail } from "@/types/given-assignment";

export default function TraineeGivenAssignmentPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<TraineeGivenDetail | null>(null);
  const [text, setText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getMyGivenAssignment(params.id)
      .then((payload) => {
        setDetail(payload);
        setText(payload.submission?.text ?? "");
        setLinkUrl(payload.submission?.linkUrl ?? "");
        setFileUrl(payload.submission?.fileUrls[0] ?? "");
      })
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load assignment"));
  }, [params.id]);

  const canSubmit = detail && (detail.submission === null || detail.submission.status === "RETURNED_FOR_CHANGES") && detail.assignment.status === "PUBLISHED";
  const type = detail?.assignment.submissionType;

  async function submit() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await submitMyGivenAssignment(detail.assignment.id, {
        text,
        linkUrl,
        fileUrls: fileUrl.trim() ? [fileUrl.trim()] : [],
      });
      const next = await getMyGivenAssignment(detail.assignment.id);
      setDetail(next);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to submit");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <TraineeShell title={detail?.assignment.title ?? "Assignment"} user={user} crumbLabel={detail?.assignment.title}>
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      {!detail ? <p className="text-sm text-slate-500">Loading…</p> : null}
      {detail ? (
        <div className="mx-auto max-w-3xl space-y-4">
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
            <p className="text-sm text-slate-500">{detail.assignment.batch.name} · Due {formatKathmandu(detail.assignment.dueAt)}</p>
            <div className="prose mt-3 max-w-none whitespace-pre-wrap text-sm text-slate-800">{detail.assignment.instructions || "No extra instructions."}</div>
            {detail.assignment.attachments.length ? (
              <ul className="mt-3 space-y-1">
                {detail.assignment.attachments.map((item) => (
                  <li key={item.url}><a className="text-sm text-violet-700" href={item.url}>{item.label}</a></li>
                ))}
              </ul>
            ) : null}
          </section>
          {detail.submission?.status === "SUBMITTED" ? (
            <section className="rounded-2xl bg-emerald-50 p-5 ring-1 ring-emerald-100">
              <p className="flex items-center gap-2 text-base font-semibold text-emerald-950">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Submitted
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-800">
                <Clock3 className="h-4 w-4" />
                Sent {new Date(detail.submission.submittedAt).toLocaleString()}
                {detail.submission.isLate ? " · marked late" : ""}
              </p>
              <p className="mt-2 text-sm text-emerald-900">Your trainer has this. You can read what you sent below. You cannot change it unless they return it.</p>
              <SubmittedWork submission={detail.submission} />
            </section>
          ) : null}
          {detail.submission && (detail.submission.status === "GRADED" || detail.submission.status === "RETURNED_FOR_CHANGES") ? (
            <section className={`rounded-2xl p-5 ring-1 ${detail.submission.status === "GRADED" ? "bg-violet-50 ring-violet-100" : "bg-amber-50 ring-amber-100"}`}>
              <p className="text-sm font-semibold text-slate-900">{detail.submission.status === "GRADED" ? "Graded" : "Returned for changes"}</p>
              {detail.submission.marks !== null ? <p className="mt-1 text-2xl font-semibold">{detail.submission.marks}{detail.assignment.maxMarks ? ` / ${detail.assignment.maxMarks}` : ""}</p> : null}
              <p className="mt-1 text-sm text-slate-600">Submitted {new Date(detail.submission.submittedAt).toLocaleString()}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{detail.submission.feedback || "No written feedback."}</p>
              {detail.submission.status === "GRADED" ? <SubmittedWork submission={detail.submission} /> : null}
            </section>
          ) : null}
          {canSubmit ? (
            <section className="space-y-3 rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
              {type === "TEXT" || type === "ANY" ? (
                <label className="block text-sm font-medium text-slate-800">
                  Answer
                  <textarea
                    className={`${fieldClass} mt-1 min-h-32`}
                    placeholder="Write your answer here…"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                  />
                </label>
              ) : null}
              {type === "LINK" || type === "ANY" ? (
                <label className="block text-sm font-medium text-slate-800">
                  Link
                  <input className={`${fieldClass} mt-1`} value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://" />
                </label>
              ) : null}
              {type === "FILE" || type === "ANY" ? (
                <label className="block text-sm font-medium text-slate-800">
                  File link
                  <input className={`${fieldClass} mt-1`} value={fileUrl} onChange={(event) => setFileUrl(event.target.value)} placeholder="https://…/work.pdf" />
                </label>
              ) : null}
              <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => void submit()}>
                {detail.submission?.status === "RETURNED_FOR_CHANGES" ? "Resubmit" : "Submit"}
              </button>
            </section>
          ) : null}
        </div>
      ) : null}
    </TraineeShell>
  );
}

function SubmittedWork({
  submission,
}: {
  submission: NonNullable<TraineeGivenDetail["submission"]>;
}) {
  return (
    <div className="mt-4 space-y-2 rounded-xl bg-white/80 px-3 py-3 text-sm text-slate-800">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">What you sent</p>
      {submission.text ? <p className="whitespace-pre-wrap">{submission.text}</p> : null}
      {submission.linkUrl ? <a className="block text-violet-700" href={submission.linkUrl}>{submission.linkUrl}</a> : null}
      {submission.fileUrls.map((url) => (
        <a key={url} className="block truncate text-violet-700" href={url}>{url}</a>
      ))}
    </div>
  );
}
