"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { ProgramReview } from "@/features/approvals/program-review";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { RequiredMark } from "@/components/ui/required-mark";
import { ResultDialog } from "@/components/ui/result-dialog";
import { addTeamLeadFeedback, getTeamLeadCourse, type TeamLeadFeedbackItem } from "@/lib/api/team-lead";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { ProgramTree } from "@/types/program";

export default function TeamLeadCoursePage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [program, setProgram] = useState<ProgramTree | null>(null);
  const [previous, setPrevious] = useState<TeamLeadFeedbackItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [rating, setRating] = useState(0);
  const [referenceId, setReferenceId] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error"; title: string; description: string } | null>(null);

  useEffect(() => {
    if (!params.id) return;
    getTeamLeadCourse(params.id)
      .then((payload) => {
        setProgram(payload.program);
        setPrevious(payload.feedback ?? []);
        setError(null);
      })
      .catch(() => setError("This course is not available to Team Leads."));
  }, [params.id]);

  if (!user) return null;

  const lessons = program?.weeks.flatMap((week) => week.days.flatMap((day) => day.lessons.map((lesson) => ({ id: lesson.id, kind: "lesson" as const, title: `${week.title} · ${lesson.title}` })))) ?? [];
  const quizzes = program?.weeks.flatMap((week) => [
    ...week.quizzes.map((quiz) => ({ id: quiz.id, kind: "quiz" as const, title: quiz.title })),
    ...week.days.flatMap((day) => day.quizzes.map((quiz) => ({ id: quiz.id, kind: "quiz" as const, title: quiz.title }))),
  ]) ?? [];

  return (
    <TeamLeadShell title={program?.title ?? "Course"} user={user} crumbLabel={program?.title}>
      {error ? <ErrorState message={error} /> : null}
      {!program && !error ? <LoadingState label="Opening course materials…" /> : null}
      {program ? (
        <div className="space-y-6">
          <ProgramReview program={program} viewer="team-lead" />
          {previous.length > 0 ? (
            <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
              <h2 className="text-base font-semibold text-slate-900">Your comments</h2>
              <ul className="mt-3 space-y-3">
                {previous.map((item) => (
                  <li key={item.id} className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
                    <p className="font-medium text-slate-900">
                      {item.rating ? `${item.rating}/5 · ` : ""}
                      {item.lesson?.title || item.quiz?.title || "Whole course"}
                      <span className="ml-2 text-xs font-normal text-slate-500">{item.status.toLowerCase()}</span>
                    </p>
                    <p className="mt-1 text-slate-700">{item.comment}</p>
                    {item.reply ? <p className="mt-2 text-violet-800">Reply: {item.reply}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <form
            className="space-y-4 rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!params.id) return;
              if (!comment.trim()) {
                setResult({
                  tone: "error",
                  title: "Add a comment",
                  description: "Tell the trainers what stood out. A rating is optional.",
                });
                return;
              }
              const reference = [...lessons, ...quizzes].find((item) => item.id === referenceId);
              setSending(true);
              addTeamLeadFeedback(params.id, {
                comment: comment.trim(),
                rating: rating || null,
                lessonId: reference?.kind === "lesson" ? reference.id : null,
                quizId: reference?.kind === "quiz" ? reference.id : null,
              })
                .then(() => {
                  setComment("");
                  setRating(0);
                  setReferenceId("");
                  setPrevious((current) => [
                    {
                      id: `local-${Date.now()}`,
                      rating: rating || null,
                      comment: comment.trim(),
                      status: "NEW",
                      reply: "",
                      createdAt: new Date().toISOString(),
                      lesson: reference?.kind === "lesson" ? { title: reference.title } : null,
                      quiz: reference?.kind === "quiz" ? { title: reference.title } : null,
                    },
                    ...current,
                  ]);
                  setResult({
                    tone: "success",
                    title: "Feedback sent",
                    description: `Your comment on ${program.title} is with the course trainers and admins. You'll see acknowledgements and replies under My Feedback.`,
                  });
                })
                .catch((err: unknown) => {
                  setResult({
                    tone: "error",
                    title: "Couldn't send feedback",
                    description: err instanceof ApiClientError ? err.message : "Try again in a moment.",
                  });
                })
                .finally(() => setSending(false));
            }}
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">Leave feedback</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">Share what worked in this course. A comment is required. Rating and a lesson or quiz are optional.</p>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-800">Rating</p>
              <div className="mt-2 flex items-center gap-1" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} out of 5`}
                    className="rounded-lg p-1 text-amber-400 hover:bg-amber-50"
                    onClick={() => setRating((current) => (current === value ? 0 : value))}
                  >
                    <Star className={`h-6 w-6 ${rating >= value ? "fill-amber-400" : "fill-transparent"}`} />
                  </button>
                ))}
                <span className="ml-2 text-sm text-slate-500">{rating ? `${rating} / 5` : "No rating"}</span>
              </div>
            </div>
            <label className="block text-sm font-medium text-slate-800">
              About
              <select className={`${fieldClass} mt-1 font-normal`} value={referenceId} onChange={(event) => setReferenceId(event.target.value)}>
                <option value="">Whole course</option>
                {lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
                {quizzes.map((quiz) => <option key={quiz.id} value={quiz.id}>Quiz · {quiz.title}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Comment
              <RequiredMark />
              <textarea required rows={4} className={`${fieldClass} mt-1 font-normal`} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="What should the trainers know?" />
            </label>
            <button type="submit" className={primaryButtonClass} disabled={sending}>{sending ? "Sending…" : "Send feedback"}</button>
          </form>
          <ResultDialog
            open={Boolean(result)}
            tone={result?.tone ?? "success"}
            title={result?.title ?? ""}
            description={result?.description ?? ""}
            primaryLabel={result?.tone === "success" ? "Done" : "Close"}
            onPrimary={() => setResult(null)}
            secondaryLabel={result?.tone === "success" ? "View my feedback" : undefined}
            onSecondary={result?.tone === "success" ? () => router.push("/team-lead/feedback") : undefined}
          />
        </div>
      ) : null}
    </TeamLeadShell>
  );
}
