"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";
import { getGivenAssignment, gradeGivenSubmission, type GivenReviewSubmission } from "@/lib/api/given-assignments";
import { getTrainerAssessment, gradeAssessmentAttempt } from "@/lib/api/assessments";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { GradingQueueItem } from "@/types/assessment";

const FEEDBACK_CHIPS = ["Great work", "Add more detail", "Check the checklist again", "Clear and concise"];

export type ReviewTarget =
  | { kind: "assignment"; item: GivenReviewSubmission; href: string }
  | { kind: "quiz"; item: GradingQueueItem; href: string };

export function ReviewDrawer({
  target,
  onClose,
  onDone,
}: {
  target: ReviewTarget;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState("Loading the submission…");
  const [marks, setMarks] = useState("");
  const [maxMarks, setMaxMarks] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [questionGrades, setQuestionGrades] = useState<Array<{ questionId: string; prompt: string; points: number; awarded: string }>>([]);
  const [objective, setObjective] = useState({ awarded: 0, max: 0 });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (target.kind === "assignment") {
      getGivenAssignment(target.item.assignmentId)
        .then((detail) => {
          if (cancelled) return;
          const row = detail.trainees.find((entry) => entry.trainee.id === target.item.trainee.id);
          const submission = row?.submission;
          setMaxMarks(detail.assignment.maxMarks);
          setMarks(submission?.marks?.toString() ?? "");
          setFeedback(submission?.feedback ?? "");
          setBody(submissionText(submission?.text, submission?.linkUrl, submission?.fileUrls));
          setQuestionGrades([]);
          setObjective({ awarded: 0, max: 0 });
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load this submission");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      getTrainerAssessment(target.item.quiz.id, {
        programId: target.item.programId,
        batchId: target.item.batch?.id,
      })
        .then((detail) => {
          if (cancelled) return;
          const roster = detail.roster.find((entry) => entry.enrollmentId === target.item.enrollmentId);
          const answers = roster?.latest?.answers ?? [];
          const lines = answers.map((answer) => {
            const question = detail.assessment.questions.find((entry) => entry.id === answer.questionId);
            const chosen = question?.options.filter((option) => answer.selectedOptionIds.includes(option.id)).map((option) => option.label) ?? [];
            const written = answer.textAnswer?.trim();
            return `${question?.prompt ?? "Question"}\n${written || chosen.join(", ") || "No answer"}`;
          });
          setBody(lines.join("\n\n") || "No answers recorded for this attempt.");
          const manual = detail.assessment.questions
            .filter((question) => {
              const answer = answers.find((entry) => entry.questionId === question.id);
              return Boolean(answer?.needsReview) || Boolean(answer?.textAnswer);
            })
            .map((question) => {
              const answer = answers.find((entry) => entry.questionId === question.id);
              return {
                questionId: question.id,
                prompt: question.prompt,
                points: question.points,
                awarded: answer ? String(answer.pointsAwarded) : "0",
              };
            });
          setQuestionGrades(manual);
          const manualIds = new Set(manual.map((row) => row.questionId));
          const auto = detail.assessment.questions.filter((question) => !manualIds.has(question.id));
          setObjective({
            awarded: auto.reduce((sum, question) => {
              const answer = answers.find((entry) => entry.questionId === question.id);
              return sum + (answer?.pointsAwarded ?? 0);
            }, 0),
            max: auto.reduce((sum, question) => sum + question.points, 0),
          });
          setMaxMarks(null);
          setMarks("");
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load this attempt");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [target]);

  const writtenAwarded = questionGrades.reduce((sum, row) => sum + (Number(row.awarded) || 0), 0);
  const writtenMax = questionGrades.reduce((sum, row) => sum + row.points, 0);
  const scorePercent = scoreLabel(target.kind, marks, maxMarks, questionGrades, objective);
  const name = target.item.trainee.name;
  const batch =
    target.kind === "assignment"
      ? (target.item.batch?.name ?? "Sales Executives")
      : (target.item.batch?.name ?? target.item.programTitle);
  const kindLabel = target.kind === "assignment" ? "Assignment" : "Quiz";

  async function saveGrade() {
    setBusy(true);
    setError(null);
    try {
      if (target.kind === "assignment") {
        if (!/^\d+$/.test(marks)) {
          setError("Enter marks as a whole number.");
          return;
        }
        const value = Number(marks);
        if (maxMarks !== null && value > maxMarks) {
          setError(`Marks cannot be higher than ${maxMarks}.`);
          return;
        }
        await gradeGivenSubmission(target.item.assignmentId, target.item.id, {
          action: "GRADE",
          marks: value,
          feedback,
        });
      } else {
        if (questionGrades.length === 0) {
          setError("This attempt has no written answers to score here. Open the full view to review it.");
          return;
        }
        await gradeAssessmentAttempt(
          target.item.attemptId,
          questionGrades.map((row) => ({
            questionId: row.questionId,
            pointsAwarded: Number(row.awarded) || 0,
            comment: feedback || undefined,
          })),
        );
      }
      onDone("Grade saved.");
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save the grade");
    } finally {
      setBusy(false);
    }
  }

  async function requestResubmission() {
    if (target.kind !== "assignment") return;
    setBusy(true);
    setError(null);
    try {
      await gradeGivenSubmission(target.item.assignmentId, target.item.id, {
        action: "RETURN",
        feedback,
      });
      onDone("Resubmission requested.");
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to request a resubmission");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex justify-end">
      <button type="button" className="absolute inset-0 bg-[#1b1630]/40" aria-label="Close review" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="grading-slide-in relative flex h-full w-full max-w-[760px] flex-col bg-white shadow-[0_8px_24px_-12px_rgba(40,20,90,0.18)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#e8e4f2] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar name={name} avatarUrl={target.item.trainee.avatarUrl} size="row" />
            <div className="min-w-0">
              <h2 id={titleId} className="truncate font-[family-name:var(--font-display)] text-xl text-[#1b1630]">{name}</h2>
              <p className="truncate text-sm text-[#6d6785]">{kindLabel} · {batch}</p>
            </div>
          </div>
          <button
            type="button"
            autoFocus
            className="rounded-xl p-2 text-[#6d6785] hover:bg-[#f6f7fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
            aria-label="Close"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
          <section className="border-[#e8e4f2] px-5 py-4 lg:overflow-y-auto lg:border-r">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#1b1630]">Submission</h3>
              <Link href={target.href} className="text-sm font-medium text-violet-700 underline-offset-2 hover:underline">
                Open full view
              </Link>
            </div>
            <div className="mt-3 rounded-xl border border-[#e8e4f2] border-l-4 border-l-violet-600 bg-[#f6f7fb] px-4 py-3 text-sm leading-6 whitespace-pre-wrap text-[#1b1630]">
              {loading ? "Loading the submission…" : body}
            </div>
          </section>
          <section className="px-5 py-4 lg:overflow-y-auto">
            <h3 className="text-sm font-semibold text-[#1b1630]">Score</h3>
            {target.kind === "assignment" ? (
              <label className="mt-3 block text-sm font-medium text-[#1b1630]">
                Marks{maxMarks === null ? "" : ` / ${maxMarks}`}
                <span className="mt-1 flex items-center gap-2">
                  <input
                    inputMode="numeric"
                    className={`${fieldClass} w-28 rounded-xl`}
                    value={marks}
                    aria-label={maxMarks === null ? "Marks" : `Marks out of ${maxMarks}`}
                    onChange={(event) => setMarks(event.target.value.replace(/\D/g, ""))}
                  />
                  {maxMarks === null ? null : <span className="font-normal text-[#6d6785]">/ {maxMarks}</span>}
                </span>
              </label>
            ) : questionGrades.length === 0 ? (
              <p className="mt-3 text-sm text-[#6d6785]">Multiple-choice questions are already scored. Written answers, when there are any, are scored here.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {questionGrades.map((row) => (
                  <li key={row.questionId}>
                    <label className="block text-sm text-[#1b1630]">
                      <span className="line-clamp-2 font-medium">{row.prompt}</span>
                      <span className="mt-1 flex items-center gap-2">
                        <input
                          inputMode="numeric"
                          className={`${fieldClass} w-24 rounded-xl`}
                          value={row.awarded}
                          aria-label={`Points for ${row.prompt}`}
                          onChange={(event) => {
                            const digits = event.target.value.replace(/\D/g, "");
                            const next = digits && Number(digits) > row.points ? String(row.points) : digits;
                            setQuestionGrades((current) => current.map((entry) => entry.questionId === row.questionId ? { ...entry, awarded: next } : entry));
                          }}
                        />
                        <span className="text-[#6d6785]">/ {row.points}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {target.kind === "quiz" ? (
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-[#f6f7fb] px-3 py-2">
                  <dt className="text-xs font-medium tracking-wide text-[#6d6785] uppercase">Objective</dt>
                  <dd className="mt-1 font-semibold text-[#1b1630]">{objective.max === 0 ? "—" : `${objective.awarded}/${objective.max}`}</dd>
                </div>
                <div className="rounded-xl bg-[#f6f7fb] px-3 py-2">
                  <dt className="text-xs font-medium tracking-wide text-[#6d6785] uppercase">Written</dt>
                  <dd className="mt-1 font-semibold text-[#1b1630]">{writtenMax === 0 ? "—" : `${writtenAwarded}/${writtenMax}`}</dd>
                </div>
              </dl>
            ) : null}
            <div className="mt-4 rounded-xl bg-violet-50 px-4 py-3">
              <p className="text-xs font-medium tracking-wide text-violet-800 uppercase">Total</p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-3xl text-violet-800">{scorePercent}</p>
              {target.kind === "quiz" && objective.max + writtenMax > 0 ? (
                <p className="mt-1 text-sm text-violet-800">
                  {objective.awarded + writtenAwarded}/{objective.max + writtenMax} points
                </p>
              ) : null}
            </div>
            <label className="mt-4 block text-sm font-medium text-[#1b1630]">
              Feedback
              <span className="mt-0.5 block text-xs font-normal text-[#6d6785]">Optional. The trainee sees this when you save a grade or ask for a resubmission.</span>
              <textarea
                rows={4}
                className={`${fieldClass} mt-1 rounded-xl font-normal`}
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
              />
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEEDBACK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="rounded-full border border-[#e8e4f2] bg-white px-2.5 py-1 text-xs font-medium text-[#6d6785] hover:border-violet-300 hover:text-violet-800"
                  onClick={() => setFeedback((current) => (current.trim() ? `${current.trim()} ${chip}` : chip))}
                >
                  {chip}
                </button>
              ))}
            </div>
            {error ? <p className="mt-3 text-sm text-red-700" role="alert">{error}</p> : null}
          </section>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-[#e8e4f2] px-5 py-4">
          {target.kind === "assignment" ? (
            <button type="button" className={`${secondaryButtonClass} rounded-xl`} disabled={busy || loading} onClick={() => void requestResubmission()}>
              Ask for resubmission
            </button>
          ) : null}
          <button type="button" className={`${primaryButtonClass} rounded-xl`} disabled={busy || loading} onClick={() => void saveGrade()}>
            {busy ? "Saving…" : "Save grade"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function submissionText(text?: string, linkUrl?: string, fileUrls?: string[]): string {
  const parts = [text?.trim(), linkUrl?.trim(), ...(fileUrls ?? [])].filter((part): part is string => Boolean(part));
  return parts.join("\n\n") || "No written response.";
}

function scoreLabel(
  kind: ReviewTarget["kind"],
  marks: string,
  maxMarks: number | null,
  questions: Array<{ points: number; awarded: string }>,
  objective: { awarded: number; max: number },
): string {
  if (kind === "quiz") {
    const max = objective.max + questions.reduce((sum, row) => sum + row.points, 0);
    const awarded = objective.awarded + questions.reduce((sum, row) => sum + (Number(row.awarded) || 0), 0);
    if (max === 0) return "—";
    return `${Math.round((awarded / max) * 100)}%`;
  }
  if (!marks) return "—";
  if (maxMarks === null || maxMarks === 0) return marks;
  return `${Math.round((Number(marks) / maxMarks) * 100)}%`;
}
