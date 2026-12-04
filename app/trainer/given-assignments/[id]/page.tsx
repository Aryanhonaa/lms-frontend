"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
  ExternalLink,
  FileText,
  Link2,
  Maximize2,
  Minimize2,
  Paperclip,
  UserRound,
} from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import {
  getGivenAssignment,
  givenFileLabel,
  givenFileOpenUrl,
  gradeGivenSubmission,
  notifyAssignmentsChanged,
} from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { formatKathmandu } from "@/lib/assignments/given-time";
import { ScoreInput } from "@/components/ui/score-input";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GivenAssignmentDetail, GivenTraineeRow } from "@/types/given-assignment";

type StatusFilter = "ALL" | GivenTraineeRow["state"];

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "SUBMITTED", label: "To review" },
  { id: "LATE", label: "Late" },
  { id: "GRADED", label: "Graded" },
  { id: "RETURNED_FOR_CHANGES", label: "Returned" },
  { id: "NOT_SUBMITTED", label: "Not submitted" },
];

const labelClass = "text-xs font-semibold tracking-wide text-slate-500 uppercase";

export default function GivenAssignmentDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const openTraineeId = searchParams.get("open") ?? "";
  const [detail, setDetail] = useState<GivenAssignmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [marks, setMarks] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingGrade, setEditingGrade] = useState(false);
  const [traineesCollapsed, setTraineesCollapsed] = useState(false);
  const [answerMaximized, setAnswerMaximized] = useState(false);

  useEffect(() => {
    getGivenAssignment(params.id)
      .then((payload) => {
        setDetail(payload);
        setError(null);
      })
      .catch((err: unknown) =>
        setError(err instanceof ApiClientError ? err.message : "Unable to load assignment"),
      );
  }, [params.id]);

  useEffect(() => {
    setAnswerMaximized(false);
  }, [activeId]);

  const counts = useMemo(() => {
    const trainees = detail?.trainees ?? [];
    return {
      assigned: trainees.length,
      waiting: trainees.filter((row) => row.state === "SUBMITTED").length,
      graded: trainees.filter((row) => row.state === "GRADED").length,
      notSubmitted: trainees.filter((row) => row.state === "NOT_SUBMITTED").length,
    };
  }, [detail?.trainees]);

  const filterCounts = useMemo(() => {
    const map = new Map<StatusFilter, number>();
    map.set("ALL", detail?.trainees.length ?? 0);
    for (const item of STATUS_FILTERS) {
      if (item.id === "ALL") continue;
      map.set(item.id, detail?.trainees.filter((row) => row.state === item.id).length ?? 0);
    }
    return map;
  }, [detail?.trainees]);

  const visibleTrainees = useMemo(() => {
    if (!detail) return [];
    if (statusFilter === "ALL") return detail.trainees;
    return detail.trainees.filter((row) => row.state === statusFilter);
  }, [detail, statusFilter]);

  useEffect(() => {
    if (!detail) return;
    if (activeId && visibleTrainees.some((row) => row.trainee.id === activeId)) return;
    if (activeId && detail.trainees.some((row) => row.trainee.id === activeId) && statusFilter !== "ALL") {
      return;
    }

    const fromOpen = openTraineeId
      ? visibleTrainees.find((row) => row.trainee.id === openTraineeId)?.trainee.id ??
        detail.trainees.find((row) => row.trainee.id === openTraineeId)?.trainee.id
      : undefined;
    const preferred =
      fromOpen ??
      visibleTrainees.find((row) => row.state === "SUBMITTED")?.trainee.id ??
      visibleTrainees[0]?.trainee.id ??
      null;
    setActiveId(preferred);
  }, [detail, visibleTrainees, activeId, openTraineeId, statusFilter]);

  const active =
    detail?.trainees.find((row) => row.trainee.id === activeId) ??
    detail?.trainees.find((row) => row.trainee.id === openTraineeId) ??
    detail?.trainees.find((row) => row.state === "SUBMITTED") ??
    detail?.trainees[0] ??
    null;

  const activeIndex = active ? visibleTrainees.findIndex((row) => row.trainee.id === active.trainee.id) : -1;
  const previousTrainee = activeIndex > 0 ? visibleTrainees[activeIndex - 1] : null;
  const nextTrainee =
    activeIndex >= 0 && activeIndex < visibleTrainees.length - 1 ? visibleTrainees[activeIndex + 1] : null;

  useEffect(() => {
    if (!active) return;
    if (active.submission) {
      setMarks(active.submission.marks?.toString() ?? "");
      setFeedback(active.submission.feedback ?? "");
      setEditingGrade(active.submission.status !== "GRADED");
    } else {
      setMarks("");
      setFeedback("");
      setEditingGrade(false);
    }
  }, [active?.trainee.id, active?.submission?.id, active?.submission?.status]);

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
      notifyAssignmentsChanged();
      setNotice("Grade saved.");
      setEditingGrade(false);
      if (advance) {
        const index = next.trainees.findIndex((row) => row.trainee.id === active.trainee.id);
        const following = next.trainees.slice(index + 1).find((row) => row.state === "SUBMITTED");
        setActiveId(following?.trainee.id ?? active.trainee.id);
      }
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save the grade");
    } finally {
      setBusy(false);
    }
  }

  function selectTrainee(traineeId: string) {
    setActiveId(traineeId);
    setNotice(null);
  }

  if (!user) return null;

  return (
    <TrainerShell title={detail?.assignment.title ?? "Assignment"} user={user} crumbLabel={detail?.assignment.title}>
      {error ? <ErrorState message={error} /> : null}
      {notice ? (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800" role="status">
          {notice}
        </p>
      ) : null}
      {!detail && !error ? <LoadingState label="Loading submissions…" /> : null}

      {detail ? (
        <div className="grid gap-4">
          <header className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="border-b border-slate-100 px-5 py-5">
              <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">
                Batch assignment review
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">{detail.assignment.title}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {detail.assignment.batch?.name ?? "Sales Executives"}
                {detail.assignment.program ? ` · ${detail.assignment.program.title}` : ""}
                {" · "}Due {formatKathmandu(detail.assignment.dueAt)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {detail.assignment.status}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {detail.assignment.submissionType}
                </span>
                {detail.assignment.maxMarks !== null ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    Max {detail.assignment.maxMarks}
                  </span>
                ) : null}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <Stat label="Assigned" value={`${counts.assigned} trainees`} />
                <Stat label="Waiting for review" value={`${counts.waiting} submissions`} />
                <Stat label="Graded" value={`${counts.graded} submissions`} />
              </div>
            </div>

            {detail.trainees.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 px-5 py-4">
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
          </header>

          {detail.trainees.length === 0 ? (
            <EmptyState
              title="No trainees in this batch."
              description="Enroll trainees in the batch to collect submissions."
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
                      {visibleTrainees.length} shown
                      {statusFilter !== "ALL"
                        ? ` · ${STATUS_FILTERS.find((f) => f.id === statusFilter)?.label}`
                        : ""}
                      {active ? ` · reviewing ${active.trainee.name}` : ""}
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
                  {visibleTrainees.length === 0 ? (
                    <p className="border-t border-slate-100 px-4 py-8 text-center text-sm text-slate-500">
                      No trainees in this filter.
                    </p>
                  ) : (
                    <ul className="max-h-[min(50vh,420px)] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100 lg:max-h-[calc(100vh-12rem)]">
                      {visibleTrainees.map((row) => {
                        const selected = active?.trainee.id === row.trainee.id;
                        const graded = row.state === "GRADED";
                        return (
                          <li key={row.trainee.id}>
                            <button
                              type="button"
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                                selected ? "bg-violet-50" : "hover:bg-slate-50"
                              }`}
                              onClick={() => selectTrainee(row.trainee.id)}
                            >
                              <span
                                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                  graded ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {graded ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <UserRound className="h-4 w-4" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-slate-900">
                                  {row.trainee.name}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-slate-500">
                                  {row.trainee.email}
                                </span>
                                {row.submission?.marks !== null && row.submission?.marks !== undefined ? (
                                  <span className="mt-1 block text-xs font-semibold tabular-nums text-slate-700">
                                    {row.submission.marks}
                                    {detail.assignment.maxMarks !== null
                                      ? `/${detail.assignment.maxMarks}`
                                      : ""}
                                  </span>
                                ) : null}
                              </span>
                              <span
                                className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusTone(row)}`}
                              >
                                {labelFor(row)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </aside>

              <section className="rounded-2xl bg-white ring-1 ring-slate-950/5">
                {!active ? (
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
                              active.state === "GRADED"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {active.state === "GRADED" ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Clock3 className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{active.trainee.name}</p>
                            <p className="mt-0.5 text-sm text-slate-500">{active.trainee.email}</p>
                            {active.submission ? (
                              <p className="mt-1 text-sm text-slate-600">
                                Submitted {new Date(active.submission.submittedAt).toLocaleString()}
                                {active.submission.isLate ? " · late" : ""}
                              </p>
                            ) : (
                              <p className="mt-1 text-sm text-slate-500">No submission yet</p>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusTone(active)}`}>
                            {labelFor(active)}
                          </span>
                          {visibleTrainees.length > 1 ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className={`${secondaryButtonClass} !px-2.5`}
                                disabled={!previousTrainee}
                                onClick={() => previousTrainee && selectTrainee(previousTrainee.trainee.id)}
                                aria-label="Previous trainee"
                              >
                                <ChevronLeft className="h-4 w-4" />
                              </button>
                              <span className="px-1 text-xs tabular-nums text-slate-500">
                                {Math.max(activeIndex, 0) + 1}/{visibleTrainees.length}
                              </span>
                              <button
                                type="button"
                                className={`${secondaryButtonClass} !px-2.5`}
                                disabled={!nextTrainee}
                                onClick={() => nextTrainee && selectTrainee(nextTrainee.trainee.id)}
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
                        <p className="mt-1.5 text-base font-semibold text-slate-900">{detail.assignment.title}</p>
                        <div className="mt-4">
                          <p className={labelClass}>Instructions</p>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                            {detail.assignment.instructions.trim()
                              ? detail.assignment.instructions
                              : "No extra instructions were added for this assignment."}
                          </p>
                        </div>
                        {detail.assignment.attachments.length > 0 ? (
                          <div className="mt-4">
                            <p className={labelClass}>Reference links</p>
                            <ul className="mt-2 space-y-2">
                              {detail.assignment.attachments.map((attachment) => (
                                <li key={attachment.url}>
                                  <a
                                    href={attachment.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-medium text-violet-800 ring-1 ring-slate-950/5 hover:bg-violet-50"
                                  >
                                    <Paperclip className="h-4 w-4" />
                                    {attachment.label || attachment.url}
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>

                      {!active.submission ? (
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
                                onClick={() => setAnswerMaximized((value) => !value)}
                              >
                                {answerMaximized ? (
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
                                answerMaximized ? "max-h-[min(70vh,720px)] min-h-80" : "max-h-64"
                              }`}
                            >
                              <SubmissionAnswer
                                assignmentId={detail.assignment.id}
                                text={active.submission.text}
                                linkUrl={active.submission.linkUrl}
                                fileUrls={active.submission.fileUrls ?? []}
                              />
                            </div>
                          </div>

                          {active.submission.status === "GRADED" && !editingGrade ? (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">Grade</p>
                                  <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                                    {active.submission.marks ?? "—"}
                                    {detail.assignment.maxMarks !== null ? (
                                      <span className="text-base font-medium text-emerald-800/80">
                                        /{detail.assignment.maxMarks}
                                      </span>
                                    ) : null}
                                  </p>
                                  {active.submission.gradedBy ? (
                                    <p className="mt-1 text-sm text-emerald-900">
                                      Graded by {active.submission.gradedBy.name}
                                      {active.submission.gradedAt
                                        ? ` · ${new Date(active.submission.gradedAt).toLocaleString()}`
                                        : ""}
                                    </p>
                                  ) : null}
                                </div>
                                <button
                                  type="button"
                                  className={secondaryButtonClass}
                                  onClick={() => setEditingGrade(true)}
                                >
                                  Update grade
                                </button>
                              </div>
                              {active.submission.feedback.trim() ? (
                                <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white/80 px-3 py-2.5 text-sm text-slate-700 ring-1 ring-emerald-100">
                                  {active.submission.feedback}
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <div className="rounded-xl border border-slate-200 bg-white p-5">
                              <p className="text-sm font-semibold text-slate-900">Grade</p>
                              <div className="mt-4 space-y-4">
                                <ScoreInput
                                  label="Marks"
                                  value={marks}
                                  max={detail.assignment.maxMarks}
                                  disabled={busy}
                                  onChange={setMarks}
                                />
                                <label className="block">
                                  <span className={labelClass}>Feedback</span>
                                  <textarea
                                    className={`${fieldClass} mt-2 min-h-28 resize-y`}
                                    placeholder="Optional notes for the trainee"
                                    value={feedback}
                                    onChange={(event) => setFeedback(event.target.value)}
                                  />
                                </label>
                              </div>
                              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                                <button
                                  type="button"
                                  className={primaryButtonClass}
                                  disabled={busy || marks === ""}
                                  onClick={() => void grade(false)}
                                >
                                  {busy ? "Saving…" : "Save"}
                                </button>
                                {nextTrainee?.state === "SUBMITTED" ||
                                detail.trainees.some(
                                  (row) =>
                                    row.trainee.id !== active.trainee.id && row.state === "SUBMITTED",
                                ) ? (
                                  <button
                                    type="button"
                                    className={secondaryButtonClass}
                                    disabled={busy || marks === ""}
                                    onClick={() => void grade(true)}
                                  >
                                    Save & next
                                  </button>
                                ) : null}
                                {active.submission.status === "GRADED" ? (
                                  <button
                                    type="button"
                                    className={secondaryButtonClass}
                                    disabled={busy}
                                    onClick={() => {
                                      setEditingGrade(false);
                                      setMarks(active.submission?.marks?.toString() ?? "");
                                      setFeedback(active.submission?.feedback ?? "");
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

function SubmissionAnswer({
  assignmentId,
  text,
  linkUrl,
  fileUrls,
}: {
  assignmentId: string;
  text: string;
  linkUrl: string;
  fileUrls: string[];
}) {
  return (
    <div className="space-y-3">
      {text.trim() ? (
        <p className="whitespace-pre-wrap">{text}</p>
      ) : (
        <p className="text-slate-500">No written response.</p>
      )}
      {linkUrl ? (
        <a
          className="inline-flex items-center gap-2 break-all font-medium text-violet-800 underline-offset-2 hover:underline"
          href={linkUrl}
          target="_blank"
          rel="noreferrer"
        >
          <Link2 className="h-4 w-4 shrink-0" />
          {linkUrl}
        </a>
      ) : null}
      {fileUrls.length > 0 ? (
        <ul className="space-y-2">
          {fileUrls.map((url) => (
            <li key={url}>
              <a
                className="inline-flex items-center gap-2 break-all rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-medium text-violet-800 hover:bg-violet-50"
                href={givenFileOpenUrl("trainer", assignmentId, url)}
                target="_blank"
                rel="noreferrer"
              >
                <Paperclip className="h-4 w-4 shrink-0" />
                {givenFileLabel(url)}
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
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

function labelFor(row: GivenTraineeRow) {
  if (row.state === "NOT_SUBMITTED") return "Not submitted";
  if (row.state === "LATE") return "Late";
  if (row.state === "GRADED") return "Graded";
  if (row.state === "RETURNED_FOR_CHANGES") return "Returned";
  return "To review";
}

function statusTone(row: GivenTraineeRow) {
  if (row.state === "LATE") return "bg-amber-50 text-amber-800";
  if (row.state === "GRADED") return "bg-emerald-50 text-emerald-800";
  if (row.state === "RETURNED_FOR_CHANGES") return "bg-sky-50 text-sky-800";
  if (row.state === "SUBMITTED") return "bg-violet-50 text-violet-800";
  return "bg-slate-100 text-slate-600";
}
