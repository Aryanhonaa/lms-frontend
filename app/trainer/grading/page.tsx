"use client";

import { CheckCircle2, ClipboardList, Eye, ListChecks, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { PageBreadcrumb } from "@/components/page-breadcrumb";
import { ErrorState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/user-avatar";
import { GradingEmpty } from "@/features/grading/grading-empty";
import { ReviewDrawer, type ReviewTarget } from "@/features/grading/review-drawer";
import { StatCard, WeeklyGoalCard } from "@/features/grading/stat-card";
import { formatExact, formatRelative, SubmissionRow } from "@/features/grading/submission-row";
import { getGradingQueue, notifyGradingChanged } from "@/lib/api/assessments";
import { listGivenReviewQueue, type GivenReviewSubmission } from "@/lib/api/given-assignments";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GradingQueue, GradingQueueItem } from "@/types/assessment";

type WorkTab = "assignments" | "quizzes";
type HistoryKind = "assignments" | "quizzes";
type StatusFilter = "pending" | "all";

const WEEKLY_GOAL = 8;

function gradeHref(item: GradingQueueItem): string {
  const query = new URLSearchParams({ programId: item.programId, open: item.enrollmentId, from: "grading" });
  if (item.batch) query.set("batchId", item.batch.id);
  return `/trainer/assessments/${item.quiz.id}?${query.toString()}`;
}

function writtenLabel(item: GradingQueueItem): string {
  if (item.pendingAnswerCount === 0) return "Written answers graded";
  if (item.writtenAnswerCount > item.pendingAnswerCount) {
    return `${item.pendingAnswerCount} of ${item.writtenAnswerCount} awaiting review`;
  }
  return `${item.pendingAnswerCount} awaiting review`;
}

function quizTone(item: GradingQueueItem): "pending" | "graded" | "partial" {
  if (!item.needsReview || item.pendingAnswerCount === 0) return "graded";
  if (item.writtenAnswerCount > item.pendingAnswerCount) return "partial";
  return "pending";
}

export default function TrainerGradingPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);
  const tab: WorkTab = searchParams.get("tab") === "quizzes" ? "quizzes" : "assignments";
  const batchId = searchParams.get("batchId") ?? "";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [historyKind, setHistoryKind] = useState<HistoryKind>("assignments");
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [pendingQuizzes, setPendingQuizzes] = useState<GradingQueue | null>(null);
  const [gradedQuizzes, setGradedQuizzes] = useState<GradingQueue | null>(null);
  const [pendingAssignments, setPendingAssignments] = useState<GivenReviewSubmission[]>([]);
  const [pendingAssignmentTotal, setPendingAssignmentTotal] = useState(0);
  const [gradedAssignments, setGradedAssignments] = useState<GivenReviewSubmission[]>([]);
  const [assignmentGradedThisWeek, setAssignmentGradedThisWeek] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(!loaded.current);
    Promise.all([
      getGradingQueue({ view: "pending" }),
      getGradingQueue({ view: "graded" }),
      listGivenReviewQueue("SUBMITTED"),
      listGivenReviewQueue("GRADED"),
    ])
      .then(([pending, graded, assignments, assignmentHistory]) => {
        if (cancelled) return;
        setPendingQuizzes(pending);
        setGradedQuizzes(graded);
        setPendingAssignments(assignments.submissions);
        setPendingAssignmentTotal(assignments.total);
        setGradedAssignments(assignmentHistory.submissions);
        setAssignmentGradedThisWeek(assignmentHistory.gradedThisWeek);
        setError(null);
        loaded.current = true;
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load grading");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function setTab(next: WorkTab) {
    const query = new URLSearchParams(searchParams.toString());
    if (next === "quizzes") query.set("tab", "quizzes");
    else query.delete("tab");
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname);
  }

  function setBatch(next: string) {
    const query = new URLSearchParams(searchParams.toString());
    if (next) query.set("batchId", next);
    else query.delete("batchId");
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname);
  }

  const batches = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of pendingAssignments) map.set(item.batch.id, item.batch.name);
    for (const item of gradedAssignments) map.set(item.batch.id, item.batch.name);
    for (const item of [...(pendingQuizzes?.items ?? []), ...(gradedQuizzes?.items ?? [])]) {
      if (item.batch) map.set(item.batch.id, item.batch.name);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [pendingAssignments, gradedAssignments, pendingQuizzes, gradedQuizzes]);

  const needle = search.trim().toLowerCase();
  const filtersActive = Boolean(needle || batchId);
  const assignments = useMemo(() => {
    const source = statusFilter === "all" ? [...pendingAssignments, ...gradedAssignments] : pendingAssignments;
    return source
      .filter((item) => !batchId || item.batch.id === batchId)
      .filter((item) => !needle || `${item.trainee.name} ${item.trainee.email} ${item.title}`.toLowerCase().includes(needle))
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  }, [statusFilter, pendingAssignments, gradedAssignments, batchId, needle]);

  const quizzes = useMemo(() => {
    const pending = pendingQuizzes?.items ?? [];
    const graded = gradedQuizzes?.items ?? [];
    const source = statusFilter === "all" ? [...pending, ...graded] : pending;
    return source
      .filter((item) => !batchId || item.batch?.id === batchId)
      .filter((item) => !needle || `${item.trainee.name} ${item.trainee.email} ${item.quiz.title} ${item.programTitle}`.toLowerCase().includes(needle))
      .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
  }, [statusFilter, pendingQuizzes, gradedQuizzes, batchId, needle]);

  const history = useMemo(() => {
    if (historyKind === "assignments") {
      return gradedAssignments
        .filter((item) => !batchId || item.batch.id === batchId)
        .map((item) => ({
          id: item.id,
          name: item.trainee.name,
          avatarUrl: item.trainee.avatarUrl ?? null,
          title: item.title,
          batch: item.batch.name,
          score: item.marks === null ? "—" : `${item.marks}${item.maxMarks ? ` / ${item.maxMarks}` : ""}`,
          when: item.gradedAt,
          href: `/trainer/given-assignments/${item.assignmentId}`,
        }));
    }
    return (gradedQuizzes?.items ?? [])
      .filter((item) => !batchId || item.batch?.id === batchId)
      .map((item) => ({
        id: item.attemptId,
        name: item.trainee.name,
        avatarUrl: item.trainee.avatarUrl,
        title: item.quiz.title,
        batch: item.batch?.name ?? item.programTitle,
        score: item.score === null ? "—" : `${item.score}%`,
        when: item.gradedAt,
        href: gradeHref(item),
      }));
  }, [historyKind, gradedAssignments, gradedQuizzes, batchId]);

  const gradedThisWeek = (pendingQuizzes?.summary.gradedThisWeek ?? gradedQuizzes?.summary.gradedThisWeek ?? 0) + assignmentGradedThisWeek;
  const quizCount = pendingQuizzes?.summary.pending ?? 0;

  if (!user) return null;

  return (
    <TrainerShell title="Grading" user={user} hideHeader>
      <div className="font-[family-name:var(--font-body)] text-[#1b1630]">
        <PageBreadcrumb />
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-[2.375rem] leading-none tracking-tight">Grading</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#6d6785]">
              Review trainee work, score it against the rubric, and send feedback in one place.
            </p>
          </div>
          <Link
            href="/trainer/answer-visibility"
            className="inline-flex items-center gap-2 rounded-xl border border-[#e8e4f2] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1b1630] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          >
            <Eye className="h-4 w-4" />
            Show answers
          </Link>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={ClipboardList} label="Pending assignments" value={loading ? "—" : pendingAssignmentTotal} />
          <StatCard icon={ListChecks} label="Quizzes to grade" value={loading ? "—" : quizCount} />
          <StatCard icon={CheckCircle2} label="Graded this week" value={loading ? "—" : gradedThisWeek} />
          <WeeklyGoalCard done={loading ? 0 : gradedThisWeek} goal={WEEKLY_GOAL} />
        </div>

        <div role="tablist" aria-label="What to grade" className="mb-4 flex gap-1 border-b border-[#e8e4f2]">
          <TabButton active={tab === "assignments"} count={pendingAssignmentTotal} onClick={() => setTab("assignments")}>Assignments</TabButton>
          <TabButton active={tab === "quizzes"} count={quizCount} onClick={() => setTab("quizzes")}>Quizzes</TabButton>
        </div>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6d6785]" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={tab === "assignments" ? "Search trainee or assignment" : "Search trainee or quiz"}
              aria-label="Search submissions"
              className={`${fieldClass} rounded-xl border-[#e8e4f2] pr-10 pl-9`}
            />
            <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-[#e8e4f2] px-1.5 text-xs text-[#6d6785]">/</kbd>
          </label>
          <select aria-label="Batch" className={`${fieldClass} rounded-xl border-[#e8e4f2] sm:w-56`} value={batchId} onChange={(event) => setBatch(event.target.value)}>
            <option value="">All batches</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>{batch.name}</option>
            ))}
          </select>
          <select
            aria-label="Status"
            className={`${fieldClass} rounded-xl border-[#e8e4f2] sm:w-40`}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value === "all" ? "all" : "pending")}
          >
            <option value="pending">Pending</option>
            <option value="all">All</option>
          </select>
        </div>

        {error ? <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} /> : null}
        {loading && !error ? <RowSkeleton /> : null}

        {!loading && !error && tab === "assignments" ? (
          <section aria-label="Assignment submissions" className="space-y-3">
            {statusFilter === "pending" && pendingAssignmentTotal > assignments.length && !filtersActive ? (
              <p className="text-xs text-[#6d6785]">Showing the oldest {assignments.length} of {pendingAssignmentTotal}.</p>
            ) : null}
            {assignments.length === 0 ? (
              <GradingEmpty
                title={filtersActive ? "No matches" : "You're all caught up"}
                description={filtersActive ? "Nothing in this list matches the search or batch." : "No assignments are waiting for review."}
              />
            ) : assignments.map((item) => (
                <SubmissionRow
                  key={item.id}
                  name={item.trainee.name}
                  avatarUrl={item.trainee.avatarUrl}
                  title={item.title}
                  batch={item.batch.name}
                  when={item.submittedAt}
                  late={item.isLate}
                  pending={item.status !== "GRADED"}
                  statusLabel="Graded"
                  statusTone="graded"
                  onReview={() => setReview({ kind: "assignment", item, href: `/trainer/given-assignments/${item.assignmentId}` })}
                />
              ))}
          </section>
        ) : null}

        {!loading && !error && tab === "quizzes" ? (
          <section aria-label="Quiz submissions" className="space-y-3">
            <p className="text-sm text-[#6d6785]">Multiple-choice questions are scored automatically. Written answers still need your mark.</p>
            {quizzes.length === 0 ? (
              <GradingEmpty
                title={filtersActive ? "No matches" : "You're all caught up"}
                description={filtersActive ? "Nothing in this list matches the search or batch." : "No quiz attempts are waiting for review."}
              />
            ) : quizzes.map((item) => {
              const tone = quizTone(item);
              return (
                <SubmissionRow
                  key={item.attemptId}
                  name={item.trainee.name}
                  avatarUrl={item.trainee.avatarUrl}
                  title={item.quiz.title}
                  meta={writtenLabel(item)}
                  batch={item.batch?.name ?? item.programTitle}
                  when={item.submittedAt}
                  pending={tone !== "graded"}
                  statusLabel={tone === "partial" ? "Partly graded" : "Graded"}
                  statusTone={tone === "graded" ? "graded" : "partial"}
                  onReview={() => setReview({ kind: "quiz", item, href: gradeHref(item) })}
                />
              );
            })}
          </section>
        ) : null}

        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-xl">Grading history</h2>
              {historyKind === "quizzes" ? <p className="mt-0.5 text-xs text-[#6d6785]">Quiz grades from the last 7 days.</p> : null}
            </div>
            <div role="group" aria-label="History type" className="inline-flex rounded-xl border border-[#e8e4f2] bg-white p-1">
              <Segment active={historyKind === "assignments"} onClick={() => setHistoryKind("assignments")}>Assignments</Segment>
              <Segment active={historyKind === "quizzes"} onClick={() => setHistoryKind("quizzes")}>Quizzes</Segment>
            </div>
          </div>
          {loading ? <RowSkeleton /> : null}
          {!loading && history.length === 0 ? (
            <GradingEmpty title="Nothing graded yet" description={historyKind === "quizzes" ? "Quiz grades from the last 7 days will show up here." : "Saved assignment grades will show up here."} />
          ) : null}
          {!loading && history.length > 0 ? (
            <ul className="space-y-2">
              {history.map((item) => (
                <li key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#e8e4f2] bg-white px-4 py-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UserAvatar name={item.name} avatarUrl={item.avatarUrl} size="row" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.name}</p>
                      <Link href={item.href} className="truncate text-sm text-[#6d6785] underline-offset-2 hover:text-violet-700 hover:underline">{item.title}</Link>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">{item.batch}</span>
                    <div className="min-w-24 text-sm">
                      <p>{formatRelative(item.when)}</p>
                      <p className="text-xs text-[#6d6785]">{formatExact(item.when)}</p>
                    </div>
                    <p className="min-w-16 text-right font-[family-name:var(--font-display)] text-lg">{item.score}</p>
                    {historyKind === "assignments" ? (
                      <button
                        type="button"
                        className="text-sm font-medium text-violet-700"
                        onClick={() => {
                          const source = gradedAssignments.find((row) => row.id === item.id);
                          if (source) {
                            setReview({ kind: "assignment", item: source, href: item.href });
                          }
                        }}
                      >
                        Review
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>
      {review ? (
        <ReviewDrawer
          key={review.kind === "assignment" ? review.item.id : review.item.attemptId}
          target={review}
          onClose={() => setReview(null)}
          onDone={(message) => {
            setReview(null);
            setToast(message);
            notifyGradingChanged();
            setReloadKey((value) => value + 1);
          }}
        />
      ) : null}
      {toast ? (
        <div role="status" className="fixed right-4 bottom-4 z-[80] rounded-xl bg-[#1b1630] px-4 py-2.5 text-sm text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </TrainerShell>
  );
}

function TabButton({ active, count, onClick, children }: { active: boolean; count: number; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
        active ? "border-violet-600 text-[#1b1630]" : "border-transparent text-[#6d6785] hover:text-[#1b1630]"
      }`}
    >
      {children}
      <span className={`rounded-full px-1.5 text-[11px] font-semibold ${active && count > 0 ? "bg-violet-600 text-white" : "bg-[#efe8ff] text-[#6d6785]"}`}>
        {count}
      </span>
    </button>
  );
}

function Segment({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-[10px] px-3 py-1.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
        active ? "bg-violet-600 text-white" : "text-[#6d6785] hover:text-[#1b1630]"
      }`}
    >
      {children}
    </button>
  );
}

function RowSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="h-[72px] animate-pulse rounded-2xl bg-white" />
      ))}
    </div>
  );
}
