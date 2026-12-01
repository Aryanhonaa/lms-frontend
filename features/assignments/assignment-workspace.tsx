"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MessageSquareText, Paperclip, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { ContentTypeChip } from "@/components/learning/content-type-chip";
import { ProgressBar } from "@/components/ui/progress-bar";
import { FileActionsRow } from "@/components/files/file-viewer";
import { getAttachmentAccess, getSubmissionFileAccess } from "@/lib/api/files";
import {
  deleteSubmissionFile,
  saveAssignmentSubmission,
  uploadSubmissionFile,
} from "@/lib/api/assignments";
import { ApiClientError } from "@/lib/api/client";
import { requestCourseReviewCheck } from "@/lib/course-review";
import { friendlyLockReason } from "@/lib/learning/ux";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { AssignmentCatalog } from "@/types/assignment";

function statusLabel(status: string): string {
  if (status === "NOT_STARTED") {
    return "Not started";
  }
  if (status === "IN_PROGRESS") {
    return "Draft";
  }
  if (status === "CHANGES_REQUESTED") {
    return "Changes requested";
  }
  return status.replaceAll("_", " ").toLowerCase();
}

function formatWhen(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function AssignmentWorkspace({
  catalog,
  batchId,
  onChange,
  focusFeedback = false,
}: {
  catalog: AssignmentCatalog;
  batchId?: string;
  onChange: (next: AssignmentCatalog) => void;
  focusFeedback?: boolean;
}) {
  const [body, setBody] = useState(catalog.submission.body ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [draftStatus, setDraftStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cancelUploadRef = useRef<(() => void) | null>(null);
  const lastFilesRef = useRef<File[] | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const lastSavedBodyRef = useRef(catalog.submission.body ?? "");
  const draftSaveGenRef = useRef(0);
  const onChangeRef = useRef(onChange);
  const catalogRef = useRef(catalog);
  onChangeRef.current = onChange;
  catalogRef.current = catalog;

  const allowText = catalog.assignment.allowTextResponse !== false;
  const allowFiles = catalog.assignment.allowFileUpload !== false;
  const files = catalog.submission.files ?? [];
  const attempts = catalog.attempts ?? [];
  const locked = catalog.assignment.status === "LOCKED";
  const graded =
    catalog.submission.status === "GRADED" || catalog.submission.status === "COMPLETED";
  const changesRequested = catalog.submission.status === "CHANGES_REQUESTED";
  const showFeedback =
    graded ||
    changesRequested ||
    catalog.submission.score !== null ||
    Boolean(catalog.submission.trainerComment?.trim());

  useEffect(() => {
    if (!focusFeedback || !showFeedback) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusFeedback, showFeedback]);

  useEffect(() => {
    const nextBody = catalog.submission.body ?? "";
    setBody(nextBody);
    lastSavedBodyRef.current = nextBody;
    setDraftStatus("idle");
  }, [catalog.submission.id]);

  useEffect(() => {
    if (!catalog.canSubmit || locked || submitting || uploading) {
      return;
    }
    if (body === lastSavedBodyRef.current) {
      return;
    }
    setDraftStatus("idle");
    const timer = window.setTimeout(() => {
      const gen = ++draftSaveGenRef.current;
      const current = catalogRef.current;
      setDraftStatus("saving");
      setError(null);
      void saveAssignmentSubmission(current.assignment.id, body, false, batchId)
        .then((payload) => {
          if (gen !== draftSaveGenRef.current) {
            return;
          }
          lastSavedBodyRef.current = body;
          onChangeRef.current(
            payload.catalog ?? { ...current, submission: payload.submission, canSubmit: true },
          );
          setDraftStatus("saved");
        })
        .catch((err: unknown) => {
          if (gen !== draftSaveGenRef.current) {
            return;
          }
          setDraftStatus("error");
          setError(err instanceof ApiClientError ? err.message : "Unable to save your draft.");
        });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [body, batchId, catalog.assignment.id, catalog.canSubmit, locked, submitting, uploading]);

  const feedbackPanel = showFeedback ? (
    <div
      ref={feedbackRef}
      id="trainer-feedback"
      className={`rounded-2xl px-4 py-4 ring-1 ${
        changesRequested ? "bg-amber-50 ring-amber-100" : "bg-violet-50 ring-violet-100"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${
            changesRequested ? "bg-amber-600" : "bg-violet-600"
          }`}
        >
          <MessageSquareText className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold ${changesRequested ? "text-amber-950" : "text-violet-950"}`}>
            {changesRequested ? "Trainer asked for changes" : "Trainer feedback & grade"}
          </p>
          {catalog.submission.score !== null ? (
            <p className={`mt-2 text-2xl font-semibold ${changesRequested ? "text-amber-950" : "text-violet-950"}`}>
              {catalog.submission.score} / {catalog.assignment.maxScore}
            </p>
          ) : null}
          {catalog.submission.gradedBy ? (
            <p className={`mt-1 text-sm ${changesRequested ? "text-amber-800" : "text-violet-800"}`}>
              Graded by {catalog.submission.gradedBy.name}
              {catalog.submission.gradedAt ? ` · ${formatWhen(catalog.submission.gradedAt)}` : ""}
            </p>
          ) : null}
          {catalog.submission.score !== null ? (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <div
                className={`h-full ${changesRequested ? "bg-amber-500" : "bg-violet-600"}`}
                style={{
                  width: `${Math.min(100, (catalog.submission.score / catalog.assignment.maxScore) * 100)}%`,
                }}
              />
            </div>
          ) : null}
          {catalog.submission.trainerComment?.trim() ? (
            <p
              className={`mt-3 whitespace-pre-wrap text-sm ${
                changesRequested ? "text-amber-950" : "text-violet-950"
              }`}
            >
              {catalog.submission.trainerComment}
            </p>
          ) : (
            <p className={`mt-3 text-sm ${changesRequested ? "text-amber-800" : "text-violet-800"}`}>
              No written feedback yet.
            </p>
          )}
        </div>
      </div>
    </div>
  ) : null;

  async function persist(submit: boolean) {
    draftSaveGenRef.current += 1;
    setSubmitting(true);
    setError(null);
    try {
      const payload = await saveAssignmentSubmission(catalog.assignment.id, body, submit, batchId);
      lastSavedBodyRef.current = body;
      setDraftStatus(submit ? "idle" : "saved");
      onChange(payload.catalog ?? { ...catalog, submission: payload.submission, canSubmit: !submit });
      setConfirmOpen(false);
      if (submit) {
        requestCourseReviewCheck();
      }
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to submit the assignment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function ensureDraft(): Promise<AssignmentCatalog> {
    if (catalog.submission.id && catalog.submission.status === "IN_PROGRESS") {
      if (body !== lastSavedBodyRef.current) {
        const payload = await saveAssignmentSubmission(catalog.assignment.id, body, false, batchId);
        lastSavedBodyRef.current = body;
        const next = payload.catalog ?? { ...catalog, submission: payload.submission, canSubmit: true };
        onChange(next);
        return next;
      }
      return catalog;
    }
    const payload = await saveAssignmentSubmission(catalog.assignment.id, body, false, batchId);
    lastSavedBodyRef.current = body;
    const next = payload.catalog ?? { ...catalog, submission: payload.submission, canSubmit: true };
    onChange(next);
    return next;
  }

  async function onUpload(selected: File[]) {
    if (selected.length === 0) {
      return;
    }
    lastFilesRef.current = selected;
    draftSaveGenRef.current += 1;
    setUploading(true);
    setUploadError(null);
    setError(null);
    try {
      let current = await ensureDraft();
      const submissionId = current.submission.id;
      if (!submissionId) {
        throw new Error("Unable to start a draft.");
      }
      for (const file of selected) {
        setUploadPercent(0);
        const handle = uploadSubmissionFile(submissionId, file, setUploadPercent);
        cancelUploadRef.current = handle.cancel;
        const uploaded = await handle.promise;
        current = {
          ...current,
          submission: {
            ...current.submission,
            files: [...(current.submission.files ?? []), uploaded.file],
          },
        };
        onChange(current);
      }
      lastFilesRef.current = null;
      setDraftStatus("saved");
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.code === "UPLOAD_CANCELLED") {
        setUploadError(null);
      } else {
        setUploadError(err instanceof ApiClientError ? err.message : "We couldn't upload this file. Please try again.");
      }
    } finally {
      cancelUploadRef.current = null;
      setUploadPercent(null);
      setUploading(false);
    }
  }

  async function onRemoveFile(fileId: string) {
    if (!catalog.submission.id) {
      return;
    }
    setUploading(true);
    setError(null);
    try {
      await deleteSubmissionFile(catalog.submission.id, fileId);
      onChange({
        ...catalog,
        submission: {
          ...catalog.submission,
          files: files.filter((file) => file.id !== fileId),
        },
      });
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to remove that file.");
    } finally {
      setUploading(false);
    }
  }

  const fileInputRef = useRef<HTMLInputElement>(null);
  const allowedHint = `${catalog.assignment.allowedFileTypes ?? "pdf, doc, zip, images"} · ${
    catalog.assignment.maxFileSizeMb ?? 25
  } MB max`;

  return (
    <section className="grid gap-8 px-4 py-6 md:px-8 lg:grid-cols-[minmax(0,1fr)_240px]">
      <div className="min-w-0">
        <ContentTypeChip type="ASSIGNMENT" />
        <p className="mt-3 text-sm text-slate-500">{catalog.assignment.location}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{catalog.assignment.title}</h2>
        {catalog.assignment.pastDue ? (
          <p className="mt-2 text-sm font-medium text-amber-700">
            Past due{catalog.submission.isLate ? " · submitted late" : ""}
          </p>
        ) : null}
        {catalog.assignment.description?.trim() ? (
          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {catalog.assignment.description}
          </p>
        ) : null}
        {catalog.assignment.instructions?.trim() ? (
          <div className="mt-5 border-l-2 border-slate-200 pl-4 text-sm leading-7 text-slate-700">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Instructions</p>
            <p className="mt-2 whitespace-pre-wrap">{catalog.assignment.instructions}</p>
          </div>
        ) : null}

        {!locked && catalog.assignment.attachments?.length ? (
          <div className="mt-6">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Resources</p>
            <ul className="mt-2 space-y-1">
              {catalog.assignment.attachments.map((attachment) => (
                <li key={attachment.id}>
                  <FileActionsRow
                    loader={() => getAttachmentAccess("trainee", attachment.id, batchId)}
                    fileName={attachment.title || attachment.fileName}
                    fileSize={attachment.fileSize}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {feedbackPanel ? <div className="mt-6">{feedbackPanel}</div> : null}

        {locked ? (
          <p className="mt-6 text-sm text-slate-600">
            This assignment is locked for now. {friendlyLockReason(catalog.assignment.reason)}
          </p>
        ) : (
          <>
            <div className="mt-8">
              {allowText ? (
                <label className="block">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-900">Answer</span>
                    {catalog.canSubmit ? (
                      <span className="text-xs font-medium text-slate-400" aria-live="polite">
                        {draftStatus === "saving"
                          ? "Saving draft…"
                          : draftStatus === "saved"
                            ? "Draft saved"
                            : draftStatus === "error"
                              ? "Draft not saved"
                              : body !== lastSavedBodyRef.current
                                ? "Editing…"
                                : null}
                      </span>
                    ) : null}
                  </span>
                  <textarea
                    className={`${fieldClass} mt-2 min-h-44 w-full resize-y border-slate-200 bg-white`}
                    placeholder="Write your answer…"
                    value={body}
                    disabled={submitting || !catalog.canSubmit}
                    onChange={(event) => setBody(event.target.value)}
                  />
                </label>
              ) : null}

              {allowFiles ? (
                <div className={allowText ? "mt-4" : ""}>
                  {files.length > 0 ? (
                    <ul className="mb-3 space-y-2">
                      {files.map((file) => (
                        <li
                          key={file.id}
                          className="flex items-center gap-3 border-b border-slate-100 py-2 last:border-b-0"
                        >
                          <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />
                          <div className="min-w-0 flex-1">
                            {catalog.submission.id ? (
                              <FileActionsRow
                                loader={() => getSubmissionFileAccess("trainee", catalog.submission.id!, file.id)}
                                fileName={file.fileName}
                                fileSize={file.fileSize}
                              />
                            ) : (
                              <p className="truncate text-sm text-slate-800">{file.fileName}</p>
                            )}
                          </div>
                          {catalog.canSubmit ? (
                            <button
                              type="button"
                              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-red-600"
                              disabled={uploading || submitting}
                              aria-label={`Remove ${file.fileName}`}
                              onClick={() => void onRemoveFile(file.id)}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {catalog.canSubmit ? (
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        className="sr-only"
                        disabled={uploading || submitting}
                        onChange={(event) => {
                          const selected = event.target.files ? Array.from(event.target.files) : [];
                          event.target.value = "";
                          if (selected.length > 0) {
                            void onUpload(selected);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 text-sm font-medium text-violet-700 transition hover:text-violet-800 disabled:opacity-50"
                        disabled={uploading || submitting}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Paperclip className="h-4 w-4" />
                        {files.length > 0 ? "Add another file" : "Attach a file"}
                      </button>
                      <p className="mt-1 text-xs text-slate-400">{allowedHint}</p>
                      {uploadPercent !== null ? (
                        <div className="mt-3 max-w-sm">
                          <ProgressBar value={uploadPercent} tone="violet" label={`Uploading… ${uploadPercent}%`} />
                          <button
                            type="button"
                            className="mt-1 text-xs font-medium text-slate-500 hover:text-red-700"
                            onClick={() => cancelUploadRef.current?.()}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : null}
                      {uploadError ? (
                        <div className="mt-3 text-sm text-red-700">
                          <p>{uploadError}</p>
                          <button
                            type="button"
                            className="mt-1 text-xs font-semibold underline"
                            onClick={() => (lastFilesRef.current ? void onUpload(lastFilesRef.current) : undefined)}
                          >
                            Try again
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {catalog.submission.submittedAt && !catalog.canSubmit ? (
              <div className="mt-6 rounded-xl bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900">
                <p className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  Submitted {formatWhen(catalog.submission.submittedAt)}
                </p>
              </div>
            ) : null}

            {catalog.canSubmit ? (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  className={primaryButtonClass}
                  disabled={submitting || uploading || draftStatus === "saving"}
                  onClick={() => setConfirmOpen(true)}
                >
                  Submit assignment
                </button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600">{catalog.submitBlockReason}</p>
            )}
          </>
        )}
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}

        {attempts.length > 1 ? (
          <div className="mt-10">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Previous attempts</p>
            <ul className="mt-3 space-y-3">
              {attempts.map((attempt) => (
                <li key={attempt.id ?? attempt.revision} className="text-sm">
                  <p className="font-medium text-slate-900">
                    Attempt {attempt.revision} · {statusLabel(attempt.status)}
                    {attempt.isLate ? " · late" : ""}
                    {attempt.score !== null ? ` · ${attempt.score}/${catalog.assignment.maxScore}` : ""}
                  </p>
                  {attempt.trainerComment ? <p className="mt-1 text-slate-600">{attempt.trainerComment}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <aside className="h-fit text-sm text-slate-600 lg:border-l lg:border-slate-100 lg:pl-6">
        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Details</p>
        <dl className="mt-3 space-y-3">
          <div>
            <dt className="text-xs text-slate-400">Status</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{statusLabel(catalog.submission.status)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Max score</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{catalog.assignment.maxScore}</dd>
          </div>
          {catalog.assignment.dueDate ? (
            <div>
              <dt className="text-xs text-slate-400">Due</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {new Date(catalog.assignment.dueDate).toLocaleDateString()}
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs text-slate-400">Attempts</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {catalog.assignment.attemptCount ?? 0}
              {catalog.assignment.maxAttempts ? ` / ${catalog.assignment.maxAttempts}` : ""}
            </dd>
          </div>
          {catalog.canSubmit ? (
            <div>
              <dt className="text-xs text-slate-400">Draft</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {draftStatus === "saving"
                  ? "Saving…"
                  : draftStatus === "saved" || catalog.submission.updatedAt
                    ? formatWhen(catalog.submission.updatedAt) || "Saved"
                    : "Autosaves as you type"}
              </dd>
            </div>
          ) : null}
          {catalog.submission.submittedAt ? (
            <div>
              <dt className="text-xs text-slate-400">Submitted</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{formatWhen(catalog.submission.submittedAt)}</dd>
            </div>
          ) : null}
          {catalog.submission.gradedAt ? (
            <div>
              <dt className="text-xs text-slate-400">Graded</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {formatWhen(catalog.submission.gradedAt)}
                {catalog.submission.gradedBy ? ` · ${catalog.submission.gradedBy.name}` : ""}
              </dd>
            </div>
          ) : null}
        </dl>
      </aside>

      <Dialog open={confirmOpen} title="Submit assignment?" onClose={() => setConfirmOpen(false)}>
        <p className="text-sm text-slate-600">
          Once submitted, you may not be able to edit this work unless resubmission is enabled.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={submitting}
            onClick={() => setConfirmOpen(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={submitting}
            onClick={() => void persist(true)}
          >
            {submitting ? "Submitting…" : "Submit assignment"}
          </button>
        </div>
      </Dialog>
    </section>
  );
}
