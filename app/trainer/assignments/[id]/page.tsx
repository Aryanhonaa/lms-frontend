"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  FileText,
  Maximize2,
  Minimize2,
  UserRound,
} from "lucide-react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerCourseBatchFilters } from "@/components/trainer-course-batch-filters";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { FileActionsRow } from "@/components/files/file-viewer";
import { useTrainerCourseBatch } from "@/hooks/use-trainer-course-batch";
import { getTrainerAssignment, reviewAssignmentSubmission } from "@/lib/api/assignments";
import { notifyAssignmentsChanged } from "@/lib/api/given-assignments";
import { getAttachmentAccess, getSubmissionFileAccess } from "@/lib/api/files";
import { ApiClientError } from "@/lib/api/client";
import { ScoreInput } from "@/components/ui/score-input";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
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

const labelClass = "text-xs font-semibold tracking-wide text-slate-500 uppercase";

function statusLabel(status: string): string {
  return STATUS_FILTERS.find((item) => item.id === status)?.label ?? status.replaceAll("_", " ").toLowerCase();
}

function isGradedStatus(status: string): boolean {
  return status === "GRADED" || status === "COMPLETED";
}

function statusTone(status: string): string {
  if (status === "SUBMITTED" || status === "CHANGES_REQUESTED") return "bg-violet-50 text-violet-800";
  if (isGradedStatus(status)) return "bg-emerald-50 text-emerald-800";
  if (status === "NOT_STARTED" || status === "IN_PROGRESS") return "bg-slate-100 text-slate-600";
  return "bg-amber-50 text-amber-800";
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
  const openTraineeId = searchParams.get("open") ?? "";
  const requestedSubmissionId = searchParams.get("submissionId");
  const [resolvedProgramId, setResolvedProgramId] = useState(urlProgramId);
  const filters = useTrainerCourseBatch({
    programId: urlProgramId || resolvedProgramId || undefined,
    batchId: urlBatchId || undefined,
  });
  const [payload, setPayload] = useState<Awaited<ReturnType<typeof getTrainerAssignment>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [answerExpanded, setAnswerExpanded] = useState(false);
  const [traineesCollapsed, setTraineesCollapsed] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("SUBMITTED");
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");

  const scope = useMemo(
    () =>
      filters.programId && filters.batchId
        ? { programId: filters.programId, batchId: filters.batchId }
        : undefined,
    [filters.batchId, filters.programId],
  );

  useEffect(() => {
    if (urlProgramId || !params.id) return;
    let cancelled = false;
    getTrainerAssignment(params.id)
      .then((data) => {
        if (!cancelled) setResolvedProgramId(data.assignment.programId);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load assignment");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, urlProgramId]);

  useEffect(() => {
    if (!params.id || !filters.ready || !scope) return;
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
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load assignment");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, filters.ready, scope]);

  useEffect(() => {
    setAnswerExpanded(false);
  }, [selectedId]);

  function onProgramChange(programId: string) {
    if (programId === filters.programId) return;
    router.push(`/trainer/assignments?programId=${encodeURIComponent(programId)}`);
  }

  function onBatchChange(batchId: string) {
    filters.setBatchId(batchId);
    setSelectedId(null);
    setEditing(false);
    const next = new URLSearchParams();
    if (filters.programId) next.set("programId", filters.programId);
    next.set("batchId", batchId);
    router.replace(`${pathname}?${next.toString()}`);
  }

  const roster: TrainerRosterRow[] = useMemo(() => payload?.roster ?? [], [payload?.roster]);
  const visibleRoster = useMemo(() => {
    if (statusFilter === "ALL") return roster;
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
  const counts = useMemo(
    () => ({
      assigned: roster.length,
      waiting: roster.filter((row) => row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED").length,
      graded: roster.filter((row) => isGradedStatus(row.status)).length,
    }),
    [roster],
  );

  useEffect(() => {
    if (!payload) return;
    if (visibleRoster.length === 0) {
      if (selectedId) setSelectedId(null);
      return;
    }
    if (selectedId && visibleRoster.some((row) => row.enrollmentId === selectedId)) return;

    const fromSubmission = requestedSubmissionId
      ? visibleRoster.find((row) => row.latest?.id === requestedSubmissionId)?.enrollmentId
      : undefined;
    const fromOpen = openTraineeId
      ? visibleRoster.find((row) => row.trainee.id === openTraineeId)?.enrollmentId
      : undefined;
    const preferred =
      fromSubmission ??
      fromOpen ??
      visibleRoster.find((row) => row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED")
        ?.enrollmentId ??
      visibleRoster.find((row) => hasWork(row))?.enrollmentId ??
      visibleRoster[0]?.enrollmentId ??
      null;
    setSelectedId(preferred);
  }, [payload, visibleRoster, selectedId, requestedSubmissionId, openTraineeId]);

  const selectedRow = visibleRoster.find((row) => row.enrollmentId === selectedId) ?? null;
  const selectedLatest = selectedRow?.latest ?? null;
  const selectedSubmission =
    selectedLatest && payload ? payload.submissions.find((item) => item.id === selectedLatest.id) : undefined;
  const graded = selectedRow ? isGradedStatus(selectedRow.status) : false;
  const showGradeForm = Boolean(selectedSubmission) && (!graded || editing);
  const selectedBatch = filters.batches.find((row) => row.id === filters.batchId);
  const loadError = error ?? filters.error;
  const selectedIndex = selectedRow
    ? visibleRoster.findIndex((row) => row.enrollmentId === selectedRow.enrollmentId)
    : -1;
  const previousTrainee = selectedIndex > 0 ? visibleRoster[selectedIndex - 1] : null;
  const nextTrainee =
    selectedIndex >= 0 && selectedIndex < visibleRoster.length - 1 ? visibleRoster[selectedIndex + 1] : null;
  const questionText = payload?.assignment.description?.trim() || payload?.assignment.title || "";
  const instructionsText = payload?.assignment.instructions?.trim() || "";

  function selectTrainee(enrollmentId: string) {
    setSelectedId(enrollmentId);
    setEditing(false);
    setFlash(null);
  }

  useEffect(() => {
    if (!selectedSubmission) {
      setScore("");
      setFeedback("");
      return;
    }
    setScore(selectedSubmission.score?.toString() ?? "");
    setFeedback(selectedSubmission.trainerComment ?? "");
    setEditing(!isGradedStatus(selectedSubmission.status));
  }, [selectedSubmission?.id, selectedSubmission?.status]);

  async function saveGrade(advance: boolean) {
    if (!payload || !selectedRow || !selectedSubmission) return;
    if (!/^\d+$/.test(score)) {
      setError("Enter score as a whole number.");
      setFlash(null);
      return;
    }
    setBusy(true);
    setError(null);
    setFlash(null);
    try {
      await reviewAssignmentSubmission(selectedSubmission.id, {
        status: "GRADED",
        score: Number(score),
        comment: feedback,
      });
      notifyAssignmentsChanged();
      const next = await getTrainerAssignment(payload.assignment.id, scope);
      setPayload(next);
      setEditing(false);
      if (advance) {
        const index = next.roster.findIndex((row) => row.enrollmentId === selectedRow.enrollmentId);
        const following = next.roster
          .slice(index + 1)
          .find((row) => row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED");
        if (following) {
          setSelectedId(following.enrollmentId);
          setStatusFilter("ALL");
          setFlash("Grade saved. Opened the next submission.");
        } else {
          setFlash("Grade saved.");
        }
      } else {
        setFlash("Grade saved.");
      }
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save review");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <TrainerShell title={payload?.assignment.title ?? "Assignment"} user={user} crumbLabel={payload?.assignment.title}>
      {loadError ? <ErrorState message={loadError} /> : null}
      {flash ? (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800" role="status">
          {flash}
        </p>
      ) : null}
      {!payload && !loadError ? <LoadingState label="Loading submissions…" /> : null}
      {filters.ready && filters.batches.length === 0 && !loadError ? (
        <EmptyState title="No batches yet." description="Create a batch for this course to review submissions." />
      ) : null}

      {payload ? (
        <div className="space-y-4">
          <header className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="border-b border-slate-100 px-5 py-5">
              <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">
                Course assignment review
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">{payload.assignment.title}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {payload.assignment.programTitle}
                {selectedBatch ? ` · ${selectedBatch.name}` : ""}
                {" · "}
                {payload.assignment.location}
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <Stat label="Assigned" value={`${counts.assigned} trainees`} />
                <Stat label="Waiting for review" value={`${counts.waiting} submissions`} />
                <Stat label="Graded" value={`${counts.graded} submissions`} />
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
              <TrainerCourseBatchFilters
                programs={filters.programs}
                batches={filters.batches}
                programId={filters.programId}
                batchId={filters.batchId}
                hideProgram
                onProgramChange={onProgramChange}
                onBatchChange={onBatchChange}
              />
              {roster.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTERS.map((item) => {
                    const count = filterCounts.get(item.id) ?? 0;
                    if (item.id !== "ALL" && count === 0) return null;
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
          </header>

          {roster.length === 0 ? (
            <EmptyState
              title="No trainees enrolled in this batch."
              description="Enroll trainees in this batch to collect submissions."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:items-start">
              <aside className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5 lg:sticky lg:top-4">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50/80 lg:cursor-default lg:hover:bg-transparent"
                  aria-expanded={!traineesCollapsed}
                  onClick={() => setTraineesCollapsed((value) => !value)}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Trainees</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {visibleRoster.length} shown
                      {statusFilter !== "ALL" ? ` · ${statusLabel(statusFilter)}` : ""}
                      {selectedRow ? ` · reviewing ${selectedRow.trainee.name}` : ""}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 lg:hidden">
                    {traineesCollapsed ? (
                      <>
                        Show list
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Hide list
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    )}
                  </span>
                </button>

                <div className={`${traineesCollapsed ? "hidden lg:block" : "block"}`}>
                  {visibleRoster.length === 0 ? (
                    <p className="border-t border-slate-100 px-4 py-8 text-center text-sm text-slate-500">
                      No trainees in this filter.
                    </p>
                  ) : (
                    <ul className="max-h-[min(50vh,420px)] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100 lg:max-h-[calc(100vh-12rem)]">
                      {visibleRoster.map((row) => {
                        const selected = selectedRow?.enrollmentId === row.enrollmentId;
                        const rowGraded = isGradedStatus(row.status);
                        return (
                          <li key={row.enrollmentId}>
                            <button
                              type="button"
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                                selected ? "bg-violet-50" : "hover:bg-slate-50"
                              }`}
                              onClick={() => selectTrainee(row.enrollmentId)}
                            >
                              <span
                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                  rowGraded ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {rowGraded ? <CheckCircle2 className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-slate-900">{row.trainee.name}</span>
                                <span className="mt-0.5 block truncate text-xs text-slate-500">{row.trainee.email}</span>
                                {row.latest?.score !== null && row.latest?.score !== undefined ? (
                                  <span className="mt-1 block text-xs font-semibold tabular-nums text-slate-700">
                                    {row.latest.score}/{payload.assignment.maxScore}
                                  </span>
                                ) : null}
                              </span>
                              <span
                                className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusTone(row.status)}`}
                              >
                                {statusLabel(row.status)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </aside>

              <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
                {!selectedRow ? (
                  <div className="px-5 py-16 text-center">
                    <p className="text-sm font-medium text-slate-800">Choose a trainee to review their work.</p>
                  </div>
                ) : (
                  <div className="flex flex-col">
                    <div className="border-b border-slate-100 px-5 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                              graded ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {graded ? <CheckCircle2 className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{selectedRow.trainee.name}</p>
                            <p className="mt-0.5 text-sm text-slate-500">{selectedRow.trainee.email}</p>
                            <p className="mt-1 text-sm text-slate-600">
                              {selectedLatest?.submittedAt
                                ? `Submitted ${new Date(selectedLatest.submittedAt).toLocaleString()}`
                                : selectedSubmission
                                  ? "No submission time"
                                  : "No submission yet"}
                              {selectedLatest?.isLate ? " · late" : ""}
                              {selectedLatest ? ` · attempt ${selectedLatest.revision}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusTone(selectedRow.status)}`}
                          >
                            {statusLabel(selectedRow.status)}
                          </span>
                          {visibleRoster.length > 1 ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className={`${secondaryButtonClass} !px-2.5`}
                                disabled={!previousTrainee}
                                onClick={() => previousTrainee && selectTrainee(previousTrainee.enrollmentId)}
                                aria-label="Previous trainee"
                              >
                                <ChevronLeft className="h-4 w-4" />
                              </button>
                              <span className="px-1 text-xs tabular-nums text-slate-500">
                                {Math.max(selectedIndex, 0) + 1}/{visibleRoster.length}
                              </span>
                              <button
                                type="button"
                                className={`${secondaryButtonClass} !px-2.5`}
                                disabled={!nextTrainee}
                                onClick={() => nextTrainee && selectTrainee(nextTrainee.enrollmentId)}
                                aria-label="Next trainee"
                              >
                                <ChevronRight className="h-4 w-4" />
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-5 px-5 py-5">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <p className={labelClass}>Question</p>
                        <p className="mt-1.5 whitespace-pre-wrap text-base font-semibold text-slate-900">
                          {questionText}
                        </p>
                        <div className="mt-4">
                          <p className={labelClass}>Instructions</p>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                            {instructionsText || "No extra instructions were added for this assignment."}
                          </p>
                        </div>
                        {payload.assignment.attachments?.length ? (
                          <div className="mt-4">
                            <p className={labelClass}>Attachments</p>
                            <ul className="mt-2 space-y-2">
                              {payload.assignment.attachments.map((attachment) => (
                                <li key={attachment.id} className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-950/5">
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

                      {!selectedSubmission ? (
                        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-950/5">
                          No submission yet. This trainee has not sent an answer.
                        </p>
                      ) : (
                        <>
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className={`flex items-center gap-2 ${labelClass}`}>
                            <FileText className="h-4 w-4" /> Trainee answer
                          </p>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                            onClick={() => setAnswerExpanded((value) => !value)}
                          >
                            {answerExpanded ? (
                              <>
                                <Minimize2 className="h-3.5 w-3.5" />
                                Shrink
                              </>
                            ) : (
                              <>
                                <Maximize2 className="h-3.5 w-3.5" />
                                Expand
                              </>
                            )}
                          </button>
                        </div>
                        <div
                          className={`overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-800 transition-[max-height] duration-200 ${
                            answerExpanded ? "max-h-[min(70vh,720px)]" : "max-h-64"
                          }`}
                        >
                          {selectedSubmission.body?.trim() ? (
                            <p className="whitespace-pre-wrap break-words">{selectedSubmission.body}</p>
                          ) : (
                            <p className="text-slate-500">No written answer.</p>
                          )}
                        </div>
                      </div>

                      {(selectedSubmission.files ?? selectedLatest?.files ?? []).length > 0 ? (
                        <div>
                          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Files</p>
                          <ul className="space-y-2">
                            {(selectedSubmission.files ?? selectedLatest?.files ?? []).map((file) => (
                              <li key={file.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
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

                      {graded && !showGradeForm ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">Grade</p>
                              <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                                {selectedSubmission.score ?? "—"}
                                <span className="text-base font-medium text-emerald-800/80">
                                  /{payload.assignment.maxScore}
                                </span>
                              </p>
                              {selectedSubmission.gradedBy ? (
                                <p className="mt-1 text-sm text-emerald-900">
                                  Graded by {selectedSubmission.gradedBy.name}
                                  {selectedSubmission.gradedAt
                                    ? ` · ${new Date(selectedSubmission.gradedAt).toLocaleString()}`
                                    : ""}
                                </p>
                              ) : null}
                            </div>
                            <button type="button" className={secondaryButtonClass} onClick={() => setEditing(true)}>
                              Update grade
                            </button>
                          </div>
                          {selectedSubmission.trainerComment.trim() ? (
                            <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white/80 px-3 py-2.5 text-sm text-slate-700 ring-1 ring-emerald-100">
                              {selectedSubmission.trainerComment}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-white p-5">
                          <p className="text-sm font-semibold text-slate-900">Grade</p>
                          <div className="mt-4 space-y-4">
                            <ScoreInput
                              label="Score"
                              value={score}
                              max={payload.assignment.maxScore}
                              disabled={busy}
                              onChange={setScore}
                            />
                            <label className="block">
                              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                Feedback
                              </span>
                              <textarea
                                className={`${fieldClass} mt-2 min-h-28 resize-y`}
                                placeholder="Optional notes for the trainee"
                                value={feedback}
                                onChange={(event) => setFeedback(event.target.value)}
                                disabled={busy}
                              />
                            </label>
                          </div>
                          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                            <button
                              type="button"
                              className={primaryButtonClass}
                              disabled={busy || score === ""}
                              onClick={() => void saveGrade(false)}
                            >
                              {busy ? "Saving…" : "Save"}
                            </button>
                            {roster.some(
                              (row) =>
                                row.enrollmentId !== selectedRow.enrollmentId &&
                                (row.status === "SUBMITTED" || row.status === "CHANGES_REQUESTED"),
                            ) ? (
                              <button
                                type="button"
                                className={secondaryButtonClass}
                                disabled={busy || score === ""}
                                onClick={() => void saveGrade(true)}
                              >
                                Save & next
                              </button>
                            ) : null}
                            {graded ? (
                              <button
                                type="button"
                                className={secondaryButtonClass}
                                disabled={busy}
                                onClick={() => {
                                  setEditing(false);
                                  setScore(selectedSubmission.score?.toString() ?? "");
                                  setFeedback(selectedSubmission.trainerComment ?? "");
                                }}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      ) : null}
    </TrainerShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-950/5">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 font-semibold text-slate-900">{value}</p>
    </div>
  );
}
