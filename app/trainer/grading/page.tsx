"use client";

import { ArrowRight, ChevronDown, Eye, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { PageBreadcrumb } from "@/components/page-breadcrumb";
import { ErrorState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/user-avatar";
import { GradingEmpty } from "@/features/grading/grading-empty";
import { formatExact, formatRelative, SubmissionRow } from "@/features/grading/submission-row";
import { getGradingQueue } from "@/lib/api/assessments";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GradingQueue, GradingQueueItem } from "@/types/assessment";

type StatusFilter = "pending" | "all";

function gradeHref(item: GradingQueueItem): string {
  const query = new URLSearchParams({
    programId: item.programId,
    open: item.enrollmentId,
    attemptId: item.attemptId,
    from: "grading",
  });
  if (item.batch) query.set("batchId", item.batch.id);
  return `/trainer/assessments/${item.quiz.id}?${query.toString()}`;
}

function writtenLabel(item: GradingQueueItem): string {
  if (item.pendingAnswerCount === 0) return "Written answers graded";
  if (item.writtenAnswerCount > item.pendingAnswerCount) {
    return `${item.pendingAnswerCount} of ${item.writtenAnswerCount} written answers still need your mark`;
  }
  return item.pendingAnswerCount === 1
    ? "1 written answer needs your mark"
    : `${item.pendingAnswerCount} written answers need your mark`;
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
  const batchId = searchParams.get("batchId") ?? "";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingQuizzes, setPendingQuizzes] = useState<GradingQueue | null>(null);
  const [gradedQuizzes, setGradedQuizzes] = useState<GradingQueue | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(!loaded.current);
    Promise.all([getGradingQueue({ view: "pending" }), getGradingQueue({ view: "graded" })])
      .then(([pending, graded]) => {
        if (cancelled) return;
        setPendingQuizzes(pending);
        setGradedQuizzes(graded);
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

  function setBatch(next: string) {
    const query = new URLSearchParams(searchParams.toString());
    query.delete("tab");
    if (next) query.set("batchId", next);
    else query.delete("batchId");
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname);
  }

  const batches = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of [...(pendingQuizzes?.items ?? []), ...(gradedQuizzes?.items ?? [])]) {
      if (item.batch) map.set(item.batch.id, item.batch.name);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [pendingQuizzes, gradedQuizzes]);

  const needle = search.trim().toLowerCase();
  const filtersActive = Boolean(needle || batchId);

  const quizzes = useMemo(() => {
    const pending = pendingQuizzes?.items ?? [];
    const graded = gradedQuizzes?.items ?? [];
    const source = statusFilter === "all" ? [...pending, ...graded] : pending;
    return source
      .filter((item) => !batchId || item.batch?.id === batchId)
      .filter(
        (item) =>
          !needle ||
          `${item.trainee.name} ${item.trainee.email} ${item.quiz.title} ${item.programTitle}`.toLowerCase().includes(needle),
      )
      .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
  }, [statusFilter, pendingQuizzes, gradedQuizzes, batchId, needle]);

  const history = useMemo(() => {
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
        gradedBy: item.gradedBy?.name ?? (item.writtenAnswerCount > 0 ? "—" : "Auto-marked"),
        href: gradeHref(item),
      }));
  }, [gradedQuizzes, batchId]);

  if (!user) return null;

  return (
    <TrainerShell title="Grading" user={user} hideHeader>
      <div className="font-[family-name:var(--font-body)] text-[#1b1630]">
        <PageBreadcrumb />
        <div className="mb-6">
          <h1 className="font-[family-name:var(--font-display)] text-[2.375rem] leading-none tracking-tight">Grading</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#6d6785]">
            Review written quiz and exam answers, score them, and send feedback. Trainer-given assignments are reviewed
            under Assignments.
          </p>
        </div>

        <Link
          href="/trainer/answer-visibility"
          className="mb-6 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-4 transition hover:border-violet-300 hover:bg-violet-100/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm shadow-violet-600/20">
              <Eye className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-[#1b1630]">Show answers to trainees</p>
              <p className="mt-1 text-sm leading-6 text-[#5b5475]">
                After grading, release quiz answers for a batch. Trainees can then see their responses, the correct
                answers, and marks. Pick the course, batch, and quiz on the next screen.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-violet-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 sm:self-center">
            Open answer release
            <ArrowRight className="h-4 w-4" />
          </span>
        </Link>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6d6785]" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search trainee or quiz"
              aria-label="Search quiz submissions"
              className={`${fieldClass} rounded-xl border-[#e8e4f2] pr-10 pl-9`}
            />
            <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-[#e8e4f2] px-1.5 text-xs text-[#6d6785]">
              /
            </kbd>
          </label>
          <select
            aria-label="Batch"
            className={`${fieldClass} rounded-xl border-[#e8e4f2] sm:w-56`}
            value={batchId}
            onChange={(event) => setBatch(event.target.value)}
          >
            <option value="">Recent</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.name}
              </option>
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

        {!loading && !error ? (
          <section aria-label="Quiz submissions" className="space-y-3">
            <p className="text-sm text-[#6d6785]">
              Multiple-choice questions are scored automatically. Written answers still need your mark.
            </p>
            {quizzes.length === 0 ? (
              <GradingEmpty
                title={filtersActive ? "No matches" : "You're all caught up"}
                description={
                  filtersActive
                    ? "Nothing in this list matches the search or batch."
                    : "No quiz attempts are waiting for review."
                }
              />
            ) : (
              quizzes.map((item) => {
                const tone = quizTone(item);
                const href = gradeHref(item);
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
                    onReview={() => router.push(href)}
                  />
                );
              })
            )}
          </section>
        ) : null}

        <section className="mt-10 overflow-hidden rounded-2xl border border-[#e8e4f2] bg-white">
          <button
            type="button"
            aria-expanded={historyOpen}
            aria-controls="grading-history-panel"
            onClick={() => setHistoryOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#faf9fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          >
            <div className="min-w-0">
              <h2 className="font-[family-name:var(--font-display)] text-xl">Grading history</h2>
              <p className="mt-0.5 text-xs text-[#6d6785]">
                Quiz grades from the last 7 days
                {!loading ? ` · ${history.length}` : ""}
              </p>
            </div>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-[#6d6785] transition ${historyOpen ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {historyOpen ? (
            <div id="grading-history-panel" className="border-t border-[#e8e4f2] px-4 py-4">
              {loading ? <RowSkeleton /> : null}
              {!loading && history.length === 0 ? (
                <GradingEmpty
                  title="Nothing graded yet"
                  description="Quiz grades from the last 7 days will show up here."
                />
              ) : null}
              {!loading && history.length > 0 ? (
                <ul className="space-y-2">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => router.push(item.href)}
                        className="flex w-full flex-col gap-3 rounded-2xl border border-[#e8e4f2] bg-[#faf9fc] px-4 py-3 text-left transition hover:border-violet-300 hover:bg-violet-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <UserAvatar name={item.name} avatarUrl={item.avatarUrl} size="row" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#1b1630]">{item.name}</p>
                            <p className="truncate text-sm text-[#6d6785]">{item.title}</p>
                            <p className="mt-0.5 truncate text-xs text-[#6d6785]">
                              Marked by {item.gradedBy}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                          <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">
                            {item.batch}
                          </span>
                          <div className="min-w-24 text-sm">
                            <p>{formatRelative(item.when)}</p>
                            <p className="text-xs text-[#6d6785]">{formatExact(item.when)}</p>
                          </div>
                          <p className="min-w-16 text-right font-[family-name:var(--font-display)] text-lg">
                            {item.score}
                          </p>
                          <span className="text-sm font-semibold text-violet-700">View</span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </TrainerShell>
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
