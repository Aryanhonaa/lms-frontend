"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, FileText, PenLine, UserRound } from "lucide-react";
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
  { id: "IN_PROGRESS", label: "Draft" },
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
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  const [editingId, setEditingId] = useState<string | null>(null);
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
      setEditingId(null);
      const nextPending =
        next.roster.find(
          (row) => row.enrollmentId !== enrollmentId && (row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED"),
        )?.enrollmentId ?? null;
      setOpenId(nextPending);
      setFlash(
        status === "COMPLETED"
          ? "Marked complete. Panel closed."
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
  const automaticOpenId =
    (requestedSubmissionId ? roster.find((row) => row.latest?.id === requestedSubmissionId)?.enrollmentId : undefined) ??
    roster.find((row) => row.status === "SUBMITTED")?.enrollmentId ??
    null;
  const effectiveOpenId = openId === undefined ? automaticOpenId : openId;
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
  const selectedBatch = filters.batches.find((row) => row.id === filters.batchId);
  const loadError = error ?? filters.error;

  if (!user) {
    return null;
  }

  return (
    <TrainerShell title={payload?.assignment.title ?? "Assignment"} user={user} crumbLabel={payload?.assignment.title}>
      <div className="mb-4">
        <TrainerCourseBatchFilters
          programs={filters.programs}
          batches={filters.batches}
          programId={filters.programId}
          batchId={filters.batchId}
          hideProgram
          onProgramChange={onProgramChange}
          onBatchChange={onBatchChange}
        />
      </div>
      {loadError ? <ErrorState message={loadError} /> : null}
      {flash ? (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{flash}</p>
      ) : null}
      {!payload && !loadError ? <LoadingState label="Loading submissions…" /> : null}
      {filters.ready && filters.batches.length === 0 && !loadError ? (
        <EmptyState title="No batches yet." description="Create a batch for this course to review submissions." />
      ) : null}
      {payload ? (
        <section className="grid gap-4">
          <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="border-b border-slate-100 bg-white px-5 py-5 text-slate-900">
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
            {roster.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 px-5 py-4">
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
                      onClick={() => setStatusFilter(item.id)}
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
            {payload.assignment.attachments?.length ? (
              <div className="border-t border-slate-100 px-5 py-4">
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
          </div>
          {roster.length === 0 ? (
            <EmptyState
              title="No trainees enrolled in this batch."
              description="Enroll trainees in this batch to collect submissions."
            />
          ) : visibleRoster.length === 0 ? (
            <EmptyState
              title="No trainees in this filter."
              description="Try another status, or choose All to see every trainee."
            />
          ) : (
            visibleRoster.map((row) => {
              const latest = row.latest;
              const submission = payload.submissions.find((item) => item.id === latest?.id);
              const open = effectiveOpenId === row.enrollmentId;
              const graded = isGradedStatus(row.status);
              const editing = editingId === row.enrollmentId || (!graded && Boolean(submission));
              return (
                <article
                  key={row.enrollmentId}
                  className={`overflow-hidden rounded-2xl bg-white transition ring-1 ${
                    open ? "ring-violet-300 shadow-md" : "ring-slate-950/5"
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full items-start justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50/70"
                    onClick={() => {
                      const nextOpen = open ? null : row.enrollmentId;
                      setOpenId(nextOpen);
                      if (nextOpen !== row.enrollmentId) {
                        setEditingId(null);
                      }
                    }}
                  >
                    <div className="flex min-w-0 gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                          graded ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700"
                        }`}
                      >
                        {graded ? <CheckCircle2 className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{row.trainee.name}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {latest?.submittedAt ? new Date(latest.submittedAt).toLocaleString() : "—"}
                          {latest?.isLate ? " · submitted late" : ""}
                          {latest ? ` · attempt ${latest.revision}` : ""}
                        </p>
                        {graded && latest?.score !== null && latest?.score !== undefined ? (
                          <p className="mt-1 text-sm font-semibold tabular-nums text-slate-800">
                            {latest.score}/{payload.assignment.maxScore}
                            {latest.gradedBy ? (
                              <span className="ml-2 font-medium text-emerald-700">· {latest.gradedBy.name}</span>
                            ) : null}
                          </p>
                        ) : latest?.gradedBy ? (
                          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Marked by {latest.gradedBy.name}
                          </p>
                        ) : latest?.submittedAt ? (
                          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Clock3 className="h-3.5 w-3.5" /> Waiting for a trainer
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium tracking-wide uppercase ${statusTone(row.status)}`}
                    >
                      {statusLabel(row.status)}
                    </span>
                  </button>
                  {open && submission ? (
                    <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-5">
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          <FileText className="h-4 w-4" /> Trainee response
                        </p>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                          {submission.body || "No text response."}
                        </p>
                      </div>
                      {(submission.files ?? latest?.files ?? []).length > 0 ? (
                        <ul className="mt-3 space-y-2">
                          {(submission.files ?? latest?.files ?? []).map((file) => (
                            <li key={file.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                              <FileActionsRow
                                loader={() => getSubmissionFileAccess("trainer", submission.id, file.id)}
                                fileName={file.fileName}
                                fileSize={file.fileSize}
                              />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-slate-500">No files uploaded.</p>
                      )}
                      {row.attempts.length > 1 ? (
                        <div className="mt-3 text-xs text-slate-500">
                          {row.attempts.length} attempts kept
                          {row.attempts
                            .filter((attempt) => attempt.id !== submission.id)
                            .map((attempt) => (
                              <p key={attempt.id}>
                                Attempt {attempt.revision}: {statusLabel(attempt.status)}
                                {attempt.score !== null ? ` · ${attempt.score}/${payload.assignment.maxScore}` : ""}
                              </p>
                            ))}
                        </div>
                      ) : null}

                      {graded && !editing ? (
                        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">Grade</p>
                              <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                                {submission.score ?? "—"}
                                <span className="text-base font-medium text-emerald-800/80">
                                  /{payload.assignment.maxScore}
                                </span>
                              </p>
                              {submission.gradedBy ? (
                                <p className="mt-1 text-sm text-emerald-900">
                                  Graded by {submission.gradedBy.name}
                                  {submission.gradedAt
                                    ? ` · ${new Date(submission.gradedAt).toLocaleString()}`
                                    : ""}
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              className={secondaryButtonClass}
                              onClick={() => setEditingId(row.enrollmentId)}
                            >
                              <PenLine className="h-4 w-4" />
                              Update grade
                            </button>
                          </div>
                          {submission.trainerComment ? (
                            <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white/80 px-3 py-2.5 text-sm text-slate-700 ring-1 ring-emerald-100">
                              {submission.trainerComment}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <form
                          className="mt-5"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void review(submission, "GRADED", event.currentTarget, row.enrollmentId);
                          }}
                        >
                          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
                            <label className="text-sm font-medium text-slate-800">
                              Score
                              <RequiredMark />
                              <input
                                name="score"
                                type="number"
                                min={0}
                                max={payload.assignment.maxScore}
                                defaultValue={submission.score ?? ""}
                                placeholder={`0 – ${payload.assignment.maxScore}`}
                                className={`${fieldClass} mt-1`}
                                disabled={busyId === submission.id}
                                aria-label={`Score out of ${payload.assignment.maxScore}`}
                              />
                            </label>
                            <label className="text-sm font-medium text-slate-800 md:col-span-2">
                              Feedback
                              <textarea
                                name="comment"
                                rows={4}
                                defaultValue={submission.trainerComment}
                                placeholder="Visible to the trainee"
                                className={`${fieldClass} mt-1`}
                                disabled={busyId === submission.id}
                              />
                            </label>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <button type="submit" className={primaryButtonClass} disabled={busyId === submission.id}>
                              {busyId === submission.id ? "Saving…" : graded ? "Save update" : "Save grade"}
                            </button>
                            {!graded ? (
                              <button
                                type="button"
                                className={secondaryButtonClass}
                                disabled={busyId === submission.id}
                                onClick={(event) =>
                                  void review(submission, "COMPLETED", event.currentTarget.form!, row.enrollmentId)
                                }
                              >
                                Mark complete
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={secondaryButtonClass}
                                disabled={busyId === submission.id}
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </form>
                      )}
                    </div>
                  ) : null}
                  {open && !submission ? (
                    <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
                      This trainee has not submitted yet.
                    </p>
                  ) : null}
                </article>
              );
            })
          )}
        </section>
      ) : null}
    </TrainerShell>
  );
}
