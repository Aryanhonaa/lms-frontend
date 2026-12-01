"use client";

import { useEffect, useMemo, useState } from "react";
import { Maximize2, Minimize2, PenLine } from "lucide-react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerCourseBatchFilters } from "@/components/trainer-course-batch-filters";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { useTrainerCourseBatch } from "@/hooks/use-trainer-course-batch";
import { getTrainerAssignment, reviewAssignmentSubmission } from "@/lib/api/assignments";
import { FileActionsRow } from "@/components/files/file-viewer";
import { getAttachmentAccess, getSubmissionFileAccess } from "@/lib/api/files";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { RequiredMark } from "@/components/ui/required-mark";
import { useAuth } from "@/providers/auth-provider";
import type { AssignmentSubmissionStatus, TrainerRosterRow, TrainerSubmission } from "@/types/assignment";

type StatusFilter = AssignmentSubmissionStatus | "ALL";

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "SUBMITTED", label: "To review" },
  { id: "CHANGES_REQUESTED", label: "Changes requested" },
  { id: "GRADED", label: "Graded" },
  { id: "COMPLETED", label: "Completed" },
  { id: "NOT_STARTED", label: "Not submitted" },
];

function statusLabel(status: string): string {
  return STATUS_FILTERS.find((item) => item.id === status)?.label ?? status.replaceAll("_", " ").toLowerCase();
}

function isGradedStatus(status: string): boolean {
  return status === "GRADED" || status === "COMPLETED";
}

function statusTone(status: string): string {
  if (status === "SUBMITTED" || status === "CHANGES_REQUESTED") {
    return "bg-amber-50 text-amber-800";
  }
  if (isGradedStatus(status)) {
    return "bg-emerald-50 text-emerald-800";
  }
  return "bg-slate-50 text-slate-600";
}

function hasWork(row: TrainerRosterRow): boolean {
  return row.status !== "NOT_STARTED" && row.status !== "IN_PROGRESS";
}

export default function TrainerAssignmentDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlProgramId = searchParams.get("programId") ?? "";
  const urlBatchId = searchParams.get("batchId") ?? "";
  const [resolvedProgramId, setResolvedProgramId] = useState(urlProgramId);
  const filters = useTrainerCourseBatch({
    programId: urlProgramId || resolvedProgramId || undefined,
    batchId: urlBatchId || undefined,
  });
  const [payload, setPayload] = useState<Awaited<ReturnType<typeof getTrainerAssignment>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [answerExpanded, setAnswerExpanded] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const requestedSubmissionId = searchParams.get("submissionId");

  const scope = useMemo(
    () =>
      filters.programId && filters.batchId
        ? { programId: filters.programId, batchId: filters.batchId }
        : undefined,
    [filters.batchId, filters.programId],
  );

  useEffect(() => {
    if (urlProgramId || !params.id) {
      return;
    }
    let cancelled = false;
    getTrainerAssignment(params.id)
      .then((data) => {
        if (!cancelled) {
          setResolvedProgramId(data.assignment.programId);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load assignment");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, urlProgramId]);

  useEffect(() => {
    if (!params.id || !filters.ready || !scope) {
      return;
    }
    let cancelled = false;
    getTrainerAssignment(params.id, scope)
      .then((data) => {
        if (!cancelled) {
          setPayload(data);
          setResolvedProgramId(data.assignment.programId);
          setError(null);
          setEditing(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load assignment");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, filters.ready, scope]);

  function onProgramChange(programId: string) {
    if (programId === filters.programId) {
      return;
    }
    router.push(`/trainer/assignments?programId=${encodeURIComponent(programId)}`);
  }

  function onBatchChange(batchId: string) {
    filters.setBatchId(batchId);
    setSelectedId(null);
    setEditing(false);
    const next = new URLSearchParams();
    if (filters.programId) {
      next.set("programId", filters.programId);
    }
    next.set("batchId", batchId);
    router.replace(`${pathname}?${next.toString()}`);
  }

  async function review(
    submission: TrainerSubmission,
    status: "GRADED" | "CHANGES_REQUESTED" | "COMPLETED",
    form: HTMLFormElement,
    enrollmentId: string,
  ) {
    const data = new FormData(form);
    setBusyId(submission.id);
    setError(null);
    setFlash(null);
    try {
      await reviewAssignmentSubmission(submission.id, {
        status,
        score: data.get("score") ? Number(data.get("score")) : undefined,
        comment: String(data.get("comment") ?? ""),
      });
      const next = await getTrainerAssignment(payload!.assignment.id, scope);
      setPayload(next);
      setEditing(false);
      const nextPending =
        next.roster.find(
          (row) =>
            row.enrollmentId !== enrollmentId &&
            (row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED"),
        )?.enrollmentId ?? null;
      if (nextPending) {
        setSelectedId(nextPending);
        setStatusFilter("ALL");
      }
      setFlash(
        status === "COMPLETED"
          ? "Marked complete."
          : nextPending
            ? "Grade saved. Opened the next submission to review."
            : "Grade saved.",
      );
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save review");
    } finally {
      setBusyId(null);
    }
  }

  const roster: TrainerRosterRow[] = useMemo(() => payload?.roster ?? [], [payload?.roster]);
  const visibleRoster = useMemo(() => {
    if (statusFilter === "ALL") {
      return roster;
    }
    return roster.filter((row) => row.status === statusFilter);
  }, [roster, statusFilter]);
  const filterCounts = useMemo(() => {
    const counts = new Map<StatusFilter, number>();
    counts.set("ALL", roster.length);
    for (const row of roster) {
      counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
    }
    return counts;
  }, [roster]);

  useEffect(() => {
    if (!payload) {
      return;
    }
    if (visibleRoster.length === 0) {
      if (selectedId) setSelectedId(null);
      return;
    }
    if (selectedId && visibleRoster.some((row) => row.enrollmentId === selectedId)) {
      return;
    }
    const fromQuery = requestedSubmissionId
      ? visibleRoster.find((row) => row.latest?.id === requestedSubmissionId)?.enrollmentId
      : undefined;
    const preferred =
      fromQuery ??
      visibleRoster.find((row) => row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED")?.enrollmentId ??
      visibleRoster.find((row) => hasWork(row))?.enrollmentId ??
      visibleRoster[0]?.enrollmentId ??
      null;
    setSelectedId(preferred);
  }, [payload, visibleRoster, selectedId, requestedSubmissionId]);

  const selectedRow = visibleRoster.find((row) => row.enrollmentId === selectedId) ?? null;
  const selectedLatest = selectedRow?.latest ?? null;
  const selectedSubmission =
    selectedLatest && payload ? payload.submissions.find((item) => item.id === selectedLatest.id) : undefined;
  const graded = selectedRow ? isGradedStatus(selectedRow.status) : false;
  const showGradeForm = Boolean(selectedSubmission) && (!graded || editing);
  const selectedBatch = filters.batches.find((row) => row.id === filters.batchId);
  const loadError = error ?? filters.error;

  if (!user) {
    return null;
  }

  return (
    <TrainerShell title={payload?.assignment.title ?? "Assignment"} user={user} crumbLabel={payload?.assignment.title}>
      {loadError ? <ErrorState message={loadError} /> : null}
      {flash ? (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{flash}</p>
      ) : null}
      {!payload && !loadError ? <LoadingState label="Loading submissions…" /> : null}
      {filters.ready && filters.batches.length === 0 && !loadError ? (
        <EmptyState title="No batches yet." description="Create a batch for this course to review submissions." />
      ) : null}
      {payload ? (
        <div className="grid gap-4">
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="border-b border-slate-100 px-5 py-5 text-slate-900">
              <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Assignment review</p>
              <h2 className="mt-1 text-xl font-semibold">{payload.assignment.title}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {payload.assignment.programTitle} · {selectedBatch?.name} · {payload.assignment.location}
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-950/5">
                  <p className="text-xs text-slate-500">Submitted</p>
                  <p className="mt-0.5 font-semibold">
                    {payload.roster.filter((row) => row.status !== "NOT_STARTED").length} trainees
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-950/5">
                  <p className="text-xs text-slate-500">Waiting for review</p>
                  <p className="mt-0.5 font-semibold">
                    {payload.roster.filter((row) => row.status === "SUBMITTED").length} submissions
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-950/5">
                  <p className="text-xs text-slate-500">Maximum score</p>
                  <p className="mt-0.5 font-semibold">{payload.assignment.maxScore} points</p>
                </div>
              </div>
            </div>

            {payload.assignment.attachments?.length ? (
              <div className="border-b border-slate-100 px-5 py-4">
                <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">Attachments</p>
                <ul className="mt-2 space-y-2">
                  {payload.assignment.attachments.map((attachment) => (
                    <li key={attachment.id} className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <FileActionsRow
                        loader={() => getAttachmentAccess("trainer", attachment.id)}
                        fileName={attachment.title || attachment.fileName}
                        fileSize={attachment.fileSize}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="space-y-4 px-5 py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <TrainerCourseBatchFilters
                  programs={filters.programs}
                  batches={filters.batches}
                  programId={filters.programId}
                  batchId={filters.batchId}
                  hideProgram
                  onProgramChange={onProgramChange}
                  onBatchChange={onBatchChange}
                />
                <label
                  className="block text-xs font-medium tracking-wide text-slate-500 uppercase"
                  htmlFor="assignment-trainee"
                >
                  Trainee
                  <select
                    id="assignment-trainee"
                    className={`${fieldClass} mt-1 font-normal normal-case`}
                    value={selectedRow?.enrollmentId ?? ""}
                    disabled={visibleRoster.length === 0}
                    onChange={(event) => {
                      setSelectedId(event.target.value || null);
                      setEditing(false);
                      setAnswerExpanded(false);
                      setFlash(null);
                    }}
                  >
                    {visibleRoster.length === 0 ? <option value="">No trainees in this filter</option> : null}
                    {visibleRoster.map((row) => (
                      <option key={row.enrollmentId} value={row.enrollmentId}>
                        {row.trainee.name}
                        {row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED"
                          ? " · needs review"
                          : isGradedStatus(row.status)
                            ? ` · ${row.latest?.score ?? "—"}/${payload.assignment.maxScore}`
                            : ` · ${statusLabel(row.status).toLowerCase()}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {roster.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTERS.map((item) => {
                    const count = filterCounts.get(item.id) ?? 0;
                    if (item.id !== "ALL" && count === 0) {
                      return null;
                    }
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          statusFilter === item.id
                            ? "bg-violet-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        onClick={() => {
                          setStatusFilter(item.id);
                          setEditing(false);
                        }}
                      >
                        {item.label}
                        <span className={statusFilter === item.id ? "ml-1.5 text-white/80" : "ml-1.5 text-slate-400"}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            {roster.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No trainees enrolled in this batch."
                  description="Enroll trainees in this batch to collect submissions."
                />
              </div>
            ) : visibleRoster.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No trainees in this filter."
                  description="Try another status, or choose All to see every trainee."
                />
              </div>
            ) : !selectedRow ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-900">Choose a trainee</p>
                <p className="mt-1 text-sm text-slate-500">Pick someone from the trainee list to review their work.</p>
              </div>
            ) : (
              <div className="p-6">
                <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-slate-900">{selectedRow.trainee.name}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {selectedLatest?.submittedAt
                        ? new Date(selectedLatest.submittedAt).toLocaleString()
                        : "No submission time"}
                      {selectedLatest?.isLate ? " · late" : ""}
                      {selectedLatest ? ` · attempt ${selectedLatest.revision}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium tracking-wide uppercase ${statusTone(selectedRow.status)}`}
                  >
                    {statusLabel(selectedRow.status)}
                  </span>
                </div>

                {!selectedSubmission ? (
                  <p className="rounded-xl bg-slate-50 px-4 py-6 text-sm text-slate-600">
                    This trainee has not submitted yet.
                  </p>
                ) : (
                  <div className="space-y-8">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Answer</p>
                        {selectedSubmission.body?.trim() ? (
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                            onClick={() => setAnswerExpanded((open) => !open)}
                          >
                            {answerExpanded ? (
                              <>
                                <Minimize2 className="h-3.5 w-3.5" />
                                Collapse
                              </>
                            ) : (
                              <>
                                <Maximize2 className="h-3.5 w-3.5" />
                                Maximize
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                      <div
                        className={`mt-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-5 py-5 text-[15px] leading-8 text-slate-800 ${
                          answerExpanded ? "min-h-[70vh]" : "min-h-64 max-h-[28rem] overflow-y-auto"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {selectedSubmission.body?.trim() || (
                            <span className="text-slate-500">No written answer.</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {(selectedSubmission.files ?? selectedLatest?.files ?? []).length > 0 ? (
                      <div>
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Files</p>
                        <ul className="mt-3 space-y-2">
                          {(selectedSubmission.files ?? selectedLatest?.files ?? []).map((file) => (
                            <li key={file.id} className="rounded-xl bg-slate-50 px-3 py-2.5">
                              <FileActionsRow
                                loader={() =>
                                  getSubmissionFileAccess("trainer", selectedSubmission.id, file.id)
                                }
                                fileName={file.fileName}
                                fileSize={file.fileSize}
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {selectedRow.attempts.length > 1 ? (
                      <div className="text-sm text-slate-500">
                        <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                          Earlier attempts
                        </p>
                        <ul className="mt-2 space-y-1">
                          {selectedRow.attempts
                            .filter((attempt) => attempt.id !== selectedSubmission.id)
                            .map((attempt) => (
                              <li key={attempt.id}>
                                Attempt {attempt.revision}: {statusLabel(attempt.status)}
                                {attempt.score !== null
                                  ? ` · ${attempt.score}/${payload.assignment.maxScore}`
                                  : ""}
                              </li>
                            ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="border-t border-slate-100 pt-6">
                      {graded && !showGradeForm ? (
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Grade</p>
                            <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">
                              {selectedSubmission.score ?? "—"}
                              <span className="text-lg font-medium text-slate-500">
                                /{payload.assignment.maxScore}
                              </span>
                            </p>
                            {selectedSubmission.gradedBy ? (
                              <p className="mt-2 text-sm text-slate-600">
                                Graded by {selectedSubmission.gradedBy.name}
                                {selectedSubmission.gradedAt
                                  ? ` · ${new Date(selectedSubmission.gradedAt).toLocaleString()}`
                                  : ""}
                              </p>
                            ) : null}
                            {selectedSubmission.trainerComment ? (
                              <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-slate-700">
                                {selectedSubmission.trainerComment}
                              </p>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            onClick={() => setEditing(true)}
                          >
                            <PenLine className="h-4 w-4" />
                            Update grade
                          </button>
                        </div>
                      ) : (
                        <form
                          className="max-w-xl space-y-4"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void review(
                              selectedSubmission,
                              "GRADED",
                              event.currentTarget,
                              selectedRow.enrollmentId,
                            );
                          }}
                        >
                          <label className="block text-sm font-medium text-slate-800">
                            Score
                            <RequiredMark />
                            <span className="mt-1 flex items-center gap-2">
                              <input
                                name="score"
                                type="number"
                                min={0}
                                max={payload.assignment.maxScore}
                                defaultValue={selectedSubmission.score ?? ""}
                                placeholder="0"
                                className={`${fieldClass} w-28`}
                                disabled={busyId === selectedSubmission.id}
                                aria-label={`Score out of ${payload.assignment.maxScore}`}
                                required
                              />
                              <span className="text-sm text-slate-500">/ {payload.assignment.maxScore}</span>
                            </span>
                          </label>
                          <label className="block text-sm font-medium text-slate-800">
                            Feedback
                            <textarea
                              name="comment"
                              rows={4}
                              defaultValue={selectedSubmission.trainerComment}
                              placeholder="Optional notes for the trainee"
                              className={`${fieldClass} mt-1`}
                              disabled={busyId === selectedSubmission.id}
                            />
                          </label>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="submit"
                              className={primaryButtonClass}
                              disabled={busyId === selectedSubmission.id}
                            >
                              {busyId === selectedSubmission.id
                                ? "Saving…"
                                : graded
                                  ? "Save update"
                                  : "Save grade"}
                            </button>
                            {graded ? (
                              <button
                                type="button"
                                className={secondaryButtonClass}
                                disabled={busyId === selectedSubmission.id}
                                onClick={() => setEditing(false)}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </TrainerShell>
  );
}
