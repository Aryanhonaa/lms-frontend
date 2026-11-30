"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { deleteGivenAssignment, getGivenAssignment, gradeGivenSubmission } from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GivenAssignmentDetail, GivenTraineeRow } from "@/types/given-assignment";

export default function GivenAssignmentDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<GivenAssignmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [marks, setMarks] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function load() {
    return getGivenAssignment(params.id).then((payload) => {
      setDetail(payload);
      setError(null);
      return payload;
    });
  }

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load assignment"));
  }, [params.id]);

  const active = detail?.trainees.find((row) => row.trainee.id === activeId) ?? detail?.trainees.find((row) => row.submission) ?? null;

  useEffect(() => {
    if (active?.submission) {
      setMarks(active.submission.marks?.toString() ?? "");
      setFeedback(active.submission.feedback ?? "");
    }
  }, [active?.trainee.id, active?.submission?.id]);

  function setMarksValue(raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      setMarks("");
      return;
    }
    const max = detail?.assignment.maxMarks;
    if (max !== null && max !== undefined && Number(digits) > max) {
      setMarks(String(max));
      return;
    }
    setMarks(digits);
  }

  async function grade(advance: boolean) {
    if (!detail || !active?.submission) return;
    if (!/^\d+$/.test(marks)) {
      setError("Enter marks as a whole number.");
      setNotice(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await gradeGivenSubmission(detail.assignment.id, active.submission.id, {
        action: "GRADE",
        marks: Number(marks),
        feedback,
      });
      setDetail(next);
      setNotice("Grade saved.");
      if (advance) {
        const index = next.trainees.findIndex((row) => row.trainee.id === active.trainee.id);
        const following = next.trainees.slice(index + 1).find((row) => row.submission?.status === "SUBMITTED");
        setActiveId(following?.trainee.id ?? active.trainee.id);
      }
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save the grade");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <TrainerShell title={detail?.assignment.title ?? "Assignment"} user={user} crumbLabel={detail?.assignment.title}>
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="mb-3 text-sm text-emerald-800" role="status">{notice}</p> : null}
      {!detail ? <p className="text-sm text-slate-500">Loading…</p> : null}
      {detail ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
              <div>
                <p className="text-sm text-slate-500">{detail.assignment.batch.name} · Due {formatKathmandu(detail.assignment.dueAt)}</p>
                <p className="text-xs text-slate-400">{detail.assignment.status} · {detail.assignment.submissionType}</p>
              </div>
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => {
                  void deleteGivenAssignment(detail.assignment.id).then(() => load());
                }}
              >
                Close or delete
              </button>
            </div>
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs tracking-wide text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-2 font-medium">Trainee</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {detail.trainees.map((row) => (
                  <tr key={row.trainee.id} className={active?.trainee.id === row.trainee.id ? "bg-violet-50" : ""}>
                    <td className="px-4 py-2">
                      <button type="button" className="text-left font-medium text-slate-900" onClick={() => setActiveId(row.trainee.id)}>
                        {row.trainee.name}
                      </button>
                      <p className="text-xs text-slate-500">{row.trainee.email}</p>
                    </td>
                    <td className="px-4 py-2">
                      <button type="button" className="text-sm font-medium text-violet-700" onClick={() => setActiveId(row.trainee.id)}>
                        {row.submission ? "View answer" : labelFor(row)}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
            {!active ? <p className="text-sm text-slate-500">Choose a trainee to read their answer.</p> : null}
            {active && !active.submission ? (
              <div>
                <p className="font-semibold text-slate-900">{active.trainee.name}</p>
                <p className="mt-2 text-sm text-slate-500">No answer yet. This trainee has not submitted.</p>
              </div>
            ) : null}
            {active?.submission ? (
              <div className="space-y-5">
                <div className="border-b border-slate-100 pb-4">
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Assignment</p>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">{detail.assignment.title}</h2>
                  <p className="mt-3 text-base font-medium text-slate-900">{active.trainee.name}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {labelFor(active)} · sent {new Date(active.submission.submittedAt).toLocaleString()}
                    {active.submission.isLate ? " · late" : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Answer</p>
                  <div className="mt-2 text-sm leading-6 text-slate-800">
                    {active.submission.text.trim() ? (
                      <p className="whitespace-pre-wrap">{active.submission.text}</p>
                    ) : (
                      <p className="text-slate-500">No written response.</p>
                    )}
                    {active.submission.linkUrl ? (
                      <a className="mt-3 block break-all text-violet-700 underline-offset-2 hover:underline" href={active.submission.linkUrl} target="_blank" rel="noreferrer">
                        {active.submission.linkUrl}
                      </a>
                    ) : null}
                    {(active.submission.fileUrls ?? []).map((url) => (
                      <a key={url} className="mt-2 block break-all text-violet-700 underline-offset-2 hover:underline" href={url} target="_blank" rel="noreferrer">
                        {url}
                      </a>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                  <label className="block text-sm font-medium text-slate-800">
                    Marks
                    <span className="mt-1 flex items-center gap-2">
                      <input
                        className={`${fieldClass} w-24`}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        aria-label={detail.assignment.maxMarks === null ? "Marks" : `Marks out of ${detail.assignment.maxMarks}`}
                        value={marks}
                        onChange={(event) => setMarksValue(event.target.value)}
                      />
                      {detail.assignment.maxMarks === null ? null : (
                        <span className="text-sm font-normal text-slate-600">/ {detail.assignment.maxMarks}</span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      {detail.assignment.maxMarks === null
                        ? "This assignment has no full marks. Enter a whole number."
                        : `Full marks ${detail.assignment.maxMarks}. Whole numbers only.`}
                    </span>
                  </label>
                  <label className="block text-sm font-medium text-slate-800">
                    Feedback
                    <textarea className={`${fieldClass} mt-1 min-h-24`} value={feedback} onChange={(event) => setFeedback(event.target.value)} />
                  </label>
                </div>
                <button type="button" className={primaryButtonClass} disabled={busy || marks === ""} onClick={() => void grade(true)}>
                  {busy ? "Saving…" : "Save & next"}
                </button>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </TrainerShell>
  );
}

function labelFor(row: GivenTraineeRow) {
  if (row.state === "NOT_SUBMITTED") return "Not submitted";
  if (row.state === "LATE") return "Late";
  if (row.state === "GRADED") return "Graded";
  if (row.state === "RETURNED_FOR_CHANGES") return "Returned";
  return "Submitted";
}
