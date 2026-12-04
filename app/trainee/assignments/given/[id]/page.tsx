"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Clock3, Link2, Paperclip, Trash2 } from "lucide-react";
import { FileDropZone } from "@/components/files/file-drop-zone";
import { TraineeShell } from "@/components/trainee-shell";
import {
  getMyGivenAssignment,
  givenFileLabel,
  givenFileOpenUrl,
  submitMyGivenAssignment,
  uploadMyGivenAssignmentFile,
} from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { fieldClass } from "@/lib/ui/form-classes";
import { traineeCardClass, traineePrimaryCtaClass, traineeSecondaryCtaClass } from "@/lib/ui/trainee";
import { useAuth } from "@/providers/auth-provider";
import type { TraineeGivenDetail } from "@/types/given-assignment";

const labelClass = "text-xs font-semibold tracking-wide text-slate-500 uppercase";
const ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip,.txt,application/pdf";

export default function TraineeGivenAssignmentPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<TraineeGivenDetail | null>(null);
  const [text, setText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [fileUrls, setFileUrls] = useState<string[]>([]);
  const [externalFileUrl, setExternalFileUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelUploadRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    getMyGivenAssignment(params.id)
      .then((payload) => {
        setDetail(payload);
        setText(payload.submission?.text ?? "");
        setLinkUrl(payload.submission?.linkUrl ?? "");
        setFileUrls(payload.submission?.fileUrls ?? []);
      })
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load assignment"));
  }, [params.id]);

  const canSubmit =
    detail &&
    (detail.submission === null || detail.submission.status === "RETURNED_FOR_CHANGES") &&
    detail.assignment.status === "PUBLISHED";
  const type = detail?.assignment.submissionType;
  const allowsFiles = type === "FILE" || type === "ANY";

  async function onUpload(selected: File[]) {
    if (!detail || selected.length === 0) return;
    setUploadError(null);
    setError(null);
    try {
      for (const file of selected) {
        if (fileUrls.length >= 5) {
          setUploadError("You can attach up to 5 files.");
          break;
        }
        setUploadPercent(0);
        const handle = uploadMyGivenAssignmentFile(detail.assignment.id, file, setUploadPercent);
        cancelUploadRef.current = handle.cancel;
        const uploaded = await handle.promise;
        setFileUrls((current) => (current.includes(uploaded.url) ? current : [...current, uploaded.url].slice(0, 5)));
      }
    } catch (err: unknown) {
      if (!(err instanceof ApiClientError && err.code === "UPLOAD_CANCELLED")) {
        setUploadError(err instanceof ApiClientError ? err.message : "We couldn't upload this file. Please try again.");
      }
    } finally {
      cancelUploadRef.current = null;
      setUploadPercent(null);
    }
  }

  function addExternalFileLink() {
    const raw = externalFileUrl.trim();
    if (!raw) {
      setUploadError("Paste a file link, or upload a document above.");
      return;
    }
    let normalized = raw;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    try {
      const parsed = new URL(normalized);
      const next = parsed.toString();
      if (fileUrls.includes(next)) {
        setUploadError("That file is already attached.");
        return;
      }
      if (fileUrls.length >= 5) {
        setUploadError("You can attach up to 5 files.");
        return;
      }
      setFileUrls((current) => [...current, next]);
      setExternalFileUrl("");
      setUploadError(null);
    } catch {
      setUploadError("Enter a valid file link, like https://…");
    }
  }

  async function submit() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await submitMyGivenAssignment(detail.assignment.id, {
        text,
        linkUrl,
        fileUrls,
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
    <TraineeShell title="Trainer assignment" user={user} crumbLabel={detail?.assignment.title ?? "Assignment"}>
      {error ? <p className="mb-3 text-sm text-red-700">{error}</p> : null}
      {!detail ? <p className="text-sm text-slate-500">Loading…</p> : null}
      {detail ? (
        <div className="mx-auto max-w-3xl space-y-4">
          <Link href="/trainee/assignments" className="inline-flex text-sm font-medium text-violet-700 hover:text-violet-800">
            ← Back to assignments
          </Link>

          <section className={`${traineeCardClass} overflow-hidden`}>
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <p className={labelClass}>Question</p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                {detail.assignment.title}
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                {detail.assignment.batch?.name ?? detail.assignment.program?.title ?? "Assignment"}
                {detail.assignment.program?.title ? ` · ${detail.assignment.program.title}` : ""}
                {" · "}
                Due {formatKathmandu(detail.assignment.dueAt)}
                {detail.assignment.maxMarks != null ? ` · Max ${detail.assignment.maxMarks} marks` : ""}
              </p>
            </div>

            <div className="space-y-5 px-5 py-5">
              <div>
                <p className={labelClass}>Instruction</p>
                <div className="mt-2 rounded-xl bg-slate-50 px-4 py-3.5 text-sm leading-6 whitespace-pre-wrap text-slate-800 ring-1 ring-slate-950/5">
                  {detail.assignment.instructions.trim()
                    ? detail.assignment.instructions
                    : "No extra instructions. Use the question above and submit your answer below."}
                </div>
              </div>

              {detail.assignment.attachments.length > 0 ? (
                <div>
                  <p className={labelClass}>Reference links</p>
                  <ul className="mt-2 space-y-1.5">
                    {detail.assignment.attachments.map((item) => (
                      <li key={item.url}>
                        <a
                          className="inline-flex items-center gap-2 text-sm font-medium text-violet-700 hover:text-violet-800"
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {item.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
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
              <p className="mt-2 text-sm text-emerald-900">
                Your trainer has this. You can read what you sent below. You cannot change it unless they return it.
              </p>
              <SubmittedWork assignmentId={detail.assignment.id} submission={detail.submission} role="trainee" />
            </section>
          ) : null}

          {detail.submission &&
          (detail.submission.status === "GRADED" || detail.submission.status === "RETURNED_FOR_CHANGES") ? (
            <section
              className={`rounded-2xl p-5 ring-1 ${
                detail.submission.status === "GRADED" ? "bg-violet-50 ring-violet-100" : "bg-amber-50 ring-amber-100"
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">
                {detail.submission.status === "GRADED" ? "Graded" : "Returned for changes"}
              </p>
              {detail.submission.marks !== null ? (
                <p className="mt-1 text-2xl font-semibold">
                  {detail.submission.marks}
                  {detail.assignment.maxMarks ? ` / ${detail.assignment.maxMarks}` : ""}
                </p>
              ) : null}
              <p className="mt-1 text-sm text-slate-600">
                Submitted {new Date(detail.submission.submittedAt).toLocaleString()}
              </p>
              <div className="mt-3">
                <p className={labelClass}>Trainer feedback</p>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800">
                  {detail.submission.feedback || "No written feedback."}
                </p>
              </div>
              {detail.submission.status === "GRADED" ? (
                <SubmittedWork assignmentId={detail.assignment.id} submission={detail.submission} role="trainee" />
              ) : null}
            </section>
          ) : null}

          {canSubmit ? (
            <section className={`${traineeCardClass} p-5`}>
              <p className={labelClass}>Your answer</p>
              <p className="mt-1 text-sm text-slate-500">
                {detail.submission?.status === "RETURNED_FOR_CHANGES"
                  ? "Update your work using the feedback above, then resubmit."
                  : "Respond to the question. You can only submit once unless your trainer asks for changes."}
              </p>

              <div className="mt-4 space-y-4">
                {type === "TEXT" || type === "ANY" ? (
                  <label className="block">
                    <span className="text-sm font-medium text-slate-800">Written response</span>
                    <textarea
                      className={`${fieldClass} mt-1.5 min-h-72 resize-y`}
                      placeholder="Write your answer to the question…"
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                    />
                  </label>
                ) : null}

                {type === "LINK" || type === "ANY" ? (
                  <label className="block">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <Link2 className="h-4 w-4 text-slate-400" />
                      Link
                    </span>
                    <input
                      className={`${fieldClass} mt-1.5`}
                      value={linkUrl}
                      onChange={(event) => setLinkUrl(event.target.value)}
                      placeholder="https://"
                    />
                  </label>
                ) : null}

                {allowsFiles ? (
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-800">
                      <Paperclip className="h-4 w-4 text-slate-400" />
                      Documents
                    </span>
                    <p className="mt-1 text-xs text-slate-500">Upload a Word doc, PDF, image, or zip (up to 5 files).</p>
                    <div className="mt-2">
                      <FileDropZone
                        accept={ACCEPT}
                        multiple
                        label="Drop your document here"
                        hint="PDF, DOC, DOCX, PNG, JPG, ZIP, TXT"
                        disabled={busy || fileUrls.length >= 5}
                        progress={uploadPercent}
                        error={uploadError}
                        onCancel={() => cancelUploadRef.current?.()}
                        onRetry={() => setUploadError(null)}
                        onFiles={(files) => void onUpload(files)}
                      />
                    </div>

                    {fileUrls.length > 0 ? (
                      <ul className="mt-3 space-y-1.5">
                        {fileUrls.map((url) => (
                          <li
                            key={url}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                          >
                            <a
                              className="min-w-0 truncate text-sm font-medium text-violet-700 hover:text-violet-800"
                              href={givenFileOpenUrl("trainee", detail.assignment.id, url)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {givenFileLabel(url)}
                            </a>
                            <button
                              type="button"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              aria-label={`Remove ${givenFileLabel(url)}`}
                              onClick={() => setFileUrls((current) => current.filter((item) => item !== url))}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    <div className="mt-3">
                      <p className="text-xs font-medium text-slate-500">Or paste an existing file link</p>
                      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                        <input
                          className={`${fieldClass} sm:flex-1`}
                          value={externalFileUrl}
                          onChange={(event) => {
                            setExternalFileUrl(event.target.value);
                            if (uploadError) setUploadError(null);
                          }}
                          placeholder="https://…/your-work.pdf"
                        />
                        <button
                          type="button"
                          className={traineeSecondaryCtaClass}
                          onClick={addExternalFileLink}
                        >
                          Add link
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={traineePrimaryCtaClass}
                  disabled={busy || uploadPercent !== null}
                  onClick={() => void submit()}
                >
                  {busy
                    ? "Submitting…"
                    : detail.submission?.status === "RETURNED_FOR_CHANGES"
                      ? "Resubmit answer"
                      : "Submit answer"}
                </button>
                <Link href="/trainee/assignments" className={traineeSecondaryCtaClass}>
                  Cancel
                </Link>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </TraineeShell>
  );
}

function SubmittedWork({
  assignmentId,
  submission,
  role,
}: {
  assignmentId: string;
  submission: NonNullable<TraineeGivenDetail["submission"]>;
  role: "trainee" | "trainer";
}) {
  return (
    <div className="mt-4 space-y-2 rounded-xl bg-white/80 px-3 py-3 text-sm text-slate-800">
      <p className={labelClass}>What you sent</p>
      {submission.text ? <p className="mt-1 whitespace-pre-wrap">{submission.text}</p> : null}
      {submission.linkUrl ? (
        <a className="mt-1 block text-violet-700" href={submission.linkUrl} target="_blank" rel="noreferrer">
          {submission.linkUrl}
        </a>
      ) : null}
      {submission.fileUrls.map((url) => (
        <a
          key={url}
          className="mt-1 flex items-center gap-2 truncate text-violet-700"
          href={givenFileOpenUrl(role, assignmentId, url)}
          target="_blank"
          rel="noreferrer"
        >
          <Paperclip className="h-3.5 w-3.5 shrink-0" />
          {givenFileLabel(url)}
        </a>
      ))}
    </div>
  );
}
