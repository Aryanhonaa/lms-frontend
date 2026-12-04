"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Plus, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { UserAvatar } from "@/components/user-avatar";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import {
  listCourseAssignmentReviewQueue,
  listTrainerAssignments,
  type CourseReviewSubmission,
} from "@/lib/api/assignments";
import { listProgramBatches, type ProgramBatch } from "@/lib/api/batches";
import { ApiClientError } from "@/lib/api/client";
import {
  listGivenAssignments,
  listGivenReviewQueue,
  type GivenReviewSubmission,
} from "@/lib/api/given-assignments";
import { listTrainerPrograms } from "@/lib/api/programs";
import { primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GivenAssignmentListItem } from "@/types/given-assignment";
import type { TrainerAssignmentSummary } from "@/types/assignment";
import type { ProgramSummary } from "@/types/program";

type AssignmentTab = "all" | "review" | "mine" | "course";
type AssignmentStatus = "all" | "PUBLISHED" | "CLOSED";
type AssignmentSource = "COURSE" | "TRAINER";

type UnifiedAssignment = {
  key: string;
  id: string;
  source: AssignmentSource;
  title: string;
  status: Exclude<AssignmentStatus, "all">;
  batchId: string;
  batchName: string;
  programId: string;
  programTitle: string;
  dueAt: string | null;
  assigned: number;
  submitted: number;
  graded: number;
  waiting: number;
  createdById?: string;
  href: string;
};

type WaitingReviewItem = {
  key: string;
  source: AssignmentSource;
  href: string;
  trainee: { name: string; avatarUrl?: string | null };
  title: string;
  batchId: string;
  batchName: string;
  programId: string;
  programTitle: string;
  submittedAt: string;
  isLate?: boolean;
};

type CourseContext = {
  rootBatchId: string;
  batchName: string;
  programId: string;
  programTitle: string;
  physicalBatchId: string;
};

const DIRECT_SCOPE = "__direct__";

const TABS: Array<{ id: AssignmentTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "review", label: "Needs Review" },
  { id: "mine", label: "New Assignments" },
  { id: "course", label: "From Course" },
];

function validTab(value: string | null): AssignmentTab {
  if (value === "all" || value === "mine" || value === "course") return value;
  return "review";
}

function validStatus(value: string | null): AssignmentStatus {
  return value === "PUBLISHED" || value === "CLOSED" ? value : "all";
}

function formatDue(value: string | null): string {
  if (!value) return "No due date";
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: new Date(value).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

function formatSubmitted(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function coursesForBatch(batch: ProgramBatch, programs: ProgramSummary[]): CourseContext[] {
  const programTitle = (id: string) => programs.find((program) => program.id === id)?.title ?? "Course";
  const courses =
    batch.courses && batch.courses.length > 0
      ? batch.courses
      : [{ id: batch.programId, title: programTitle(batch.programId), batchId: batch.id }];
  return courses.map((course) => ({
    rootBatchId: batch.id,
    batchName: batch.name,
    programId: course.id,
    programTitle: course.title || programTitle(course.id),
    physicalBatchId: course.batchId || batch.id,
  }));
}

function courseAssignmentRow(item: TrainerAssignmentSummary, context: CourseContext): UnifiedAssignment {
  const query = new URLSearchParams({
    programId: context.programId,
    batchId: context.physicalBatchId,
  });
  return {
    key: `course:${context.physicalBatchId}:${item.id}`,
    id: item.id,
    source: "COURSE",
    title: item.title,
    status: item.lifecycleStatus === "CLOSED" ? "CLOSED" : "PUBLISHED",
    batchId: context.rootBatchId,
    batchName: context.batchName,
    programId: context.programId,
    programTitle: item.programTitle || context.programTitle,
    dueAt: item.dueDate,
    assigned: item.assignedCount,
    submitted: item.submissionCount,
    graded: item.gradedCount,
    waiting: item.pendingReview,
    href: `/trainer/assignments/${item.id}?${query.toString()}`,
  };
}

function givenAssignmentRow(item: GivenAssignmentListItem): UnifiedAssignment {
  return {
    key: `trainer:${item.id}`,
    id: item.id,
    source: "TRAINER",
    title: item.title,
    status: item.status === "CLOSED" ? "CLOSED" : "PUBLISHED",
    batchId: item.batch?.id ?? DIRECT_SCOPE,
    batchName: item.batch?.name ?? "Direct / Sales Executives",
    programId: item.program?.id ?? "",
    programTitle: item.program?.title ?? "No course",
    dueAt: item.dueAt,
    assigned: item.counts.assigned,
    submitted: item.counts.submitted,
    graded: item.counts.graded,
    waiting: item.counts.waiting,
    createdById: item.createdBy.id,
    href: `/trainer/given-assignments/${item.id}`,
  };
}

function waitingItems(
  course: CourseReviewSubmission[],
  given: GivenReviewSubmission[],
  physicalToRoot: Map<string, string>,
): WaitingReviewItem[] {
  const courseRows: WaitingReviewItem[] = course.map((item) => ({
    key: `course:${item.id}`,
    source: "COURSE",
    href: item.href,
    trainee: { name: item.trainee.name, avatarUrl: item.trainee.avatarUrl },
    title: item.title,
    batchId: item.batch ? physicalToRoot.get(item.batch.id) ?? item.batch.id : "",
    batchName: item.batch?.name ?? "No batch",
    programId: item.programId,
    programTitle: item.programTitle,
    submittedAt: item.submittedAt,
    isLate: item.isLate,
  }));
  const givenRows: WaitingReviewItem[] = given.map((item) => ({
    key: `trainer:${item.id}`,
    source: "TRAINER",
    href: `/trainer/given-assignments/${item.assignmentId}?open=${encodeURIComponent(item.trainee.id)}`,
    trainee: { name: item.trainee.name, avatarUrl: item.trainee.avatarUrl },
    title: item.title,
    batchId: item.batch?.id ?? DIRECT_SCOPE,
    batchName: item.batch?.name ?? "Direct / Sales Executives",
    programId: item.program?.id ?? "",
    programTitle: item.program?.title ?? "No course",
    submittedAt: item.submittedAt,
    isLate: item.isLate,
  }));
  return [...courseRows, ...givenRows].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

export function UnifiedAssignmentBoard() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<AssignmentTab>(() => validTab(searchParams.get("tab")));
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [programId, setProgramId] = useState(searchParams.get("programId") ?? "");
  const [status, setStatus] = useState<AssignmentStatus>(() => validStatus(searchParams.get("status")));
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [batches, setBatches] = useState<ProgramBatch[]>([]);
  const [courseAssignments, setCourseAssignments] = useState<UnifiedAssignment[]>([]);
  const [givenAssignments, setGivenAssignments] = useState<UnifiedAssignment[]>([]);
  const [courseReview, setCourseReview] = useState<CourseReviewSubmission[]>([]);
  const [givenReview, setGivenReview] = useState<GivenReviewSubmission[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listTrainerPrograms()
      .then(async ({ programs: rows }) => {
        const responses = await Promise.allSettled(rows.map((program) => listProgramBatches(program.id)));
        if (cancelled) return;
        const byId = new Map<string, ProgramBatch>();
        responses.forEach((response) => {
          if (response.status === "fulfilled") {
            response.value.batches.forEach((batch) => byId.set(batch.id, batch));
          }
        });
        setPrograms(rows);
        setBatches(
          [...byId.values()].sort((a, b) =>
            (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt),
          ),
        );
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load assignment filters");
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCourseAssignmentReviewQueue(), listGivenReviewQueue("SUBMITTED")])
      .then(([course, given]) => {
        if (cancelled) return;
        setCourseReview(course.submissions);
        setGivenReview(given.submissions);
      })
      .catch(() => {
        if (cancelled) return;
        setCourseReview([]);
        setGivenReview([]);
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const courseContexts = useMemo(() => {
    const seen = new Set<string>();
    return batches
      .flatMap((batch) => coursesForBatch(batch, programs))
      .filter((context) => {
        const key = `${context.physicalBatchId}:${context.programId}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [batches, programs]);

  useEffect(() => {
    if (catalogLoading) return;
    let cancelled = false;
    Promise.all([
      Promise.allSettled(
        courseContexts.map(async (context) => ({
          context,
          payload: await listTrainerAssignments({
            programId: context.programId,
            batchId: context.physicalBatchId,
          }),
        })),
      ),
      listGivenAssignments(),
    ])
      .then(([courseResponses, given]) => {
        if (cancelled) return;
        const courseRows = courseResponses.flatMap((response) =>
          response.status === "fulfilled"
            ? response.value.payload.assignments.map((item) =>
                courseAssignmentRow(item, response.value.context),
              )
            : [],
        );
        setCourseAssignments(courseRows);
        setGivenAssignments(
          given.assignments
            .filter((item) => item.status !== "DRAFT")
            .map(givenAssignmentRow),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load assignments");
        }
      })
      .finally(() => {
        if (!cancelled) setAssignmentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [catalogLoading, courseContexts]);

  const physicalToRoot = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) {
      map.set(batch.id, batch.id);
      for (const course of coursesForBatch(batch, programs)) {
        map.set(course.physicalBatchId, batch.id);
      }
    }
    return map;
  }, [batches, programs]);

  const reviews = useMemo(
    () => waitingItems(courseReview, givenReview, physicalToRoot),
    [courseReview, givenReview, physicalToRoot],
  );
  const assignments = useMemo(
    () =>
      [...courseAssignments, ...givenAssignments].sort(
        (a, b) => b.waiting - a.waiting || a.title.localeCompare(b.title),
      ),
    [courseAssignments, givenAssignments],
  );
  const hasDirect = givenAssignments.some((item) => item.batchId === DIRECT_SCOPE);
  const selectedBatch = batches.find((batch) => batch.id === batchId);
  const courseOptions = useMemo(() => {
    if (selectedBatch) {
      return coursesForBatch(selectedBatch, programs).map((course) => ({
        id: course.programId,
        title: course.programTitle,
      }));
    }
    return programs.map((program) => ({ id: program.id, title: program.title }));
  }, [programs, selectedBatch]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredAssignments = useMemo(
    () =>
      assignments.filter((item) => {
        if (batchId && item.batchId !== batchId) return false;
        if (programId && item.programId !== programId) return false;
        if (status !== "all" && item.status !== status) return false;
        if (
          normalizedSearch &&
          !`${item.title} ${item.batchName} ${item.programTitle}`.toLowerCase().includes(normalizedSearch)
        ) {
          return false;
        }
        return true;
      }),
    [assignments, batchId, normalizedSearch, programId, status],
  );
  const filteredReviews = useMemo(
    () =>
      reviews.filter((item) => {
        if (batchId && item.batchId !== batchId) return false;
        if (programId && item.programId !== programId) return false;
        if (
          normalizedSearch &&
          !`${item.trainee.name} ${item.title} ${item.batchName} ${item.programTitle}`
            .toLowerCase()
            .includes(normalizedSearch)
        ) {
          return false;
        }
        return true;
      }),
    [batchId, normalizedSearch, programId, reviews],
  );
  const mine = filteredAssignments.filter(
    (item) => item.source === "TRAINER" && item.createdById === user?.id,
  );
  const fromCourse = filteredAssignments.filter((item) => item.source === "COURSE");
  const submittedAssignments = filteredAssignments.filter((item) => item.submitted > 0);
  const visibleAssignments =
    tab === "mine" ? mine : tab === "course" ? fromCourse : submittedAssignments;
  const counts: Record<AssignmentTab, number> = {
    all: submittedAssignments.length,
    review: filteredReviews.length,
    mine: mine.length,
    course: fromCourse.length,
  };

  function replaceQuery(updates: Record<string, string>) {
    const query = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value && value !== "all") query.set(key, value);
      else query.delete(key);
    }
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname, { scroll: false });
  }

  function chooseTab(next: AssignmentTab) {
    setTab(next);
    replaceQuery({ tab: next });
  }

  function chooseBatch(next: string) {
    setBatchId(next);
    setProgramId("");
    replaceQuery({ batchId: next, programId: "" });
  }

  function chooseCourse(next: string) {
    setProgramId(next);
    replaceQuery({ programId: next });
  }

  function chooseStatus(next: AssignmentStatus) {
    setStatus(next);
    replaceQuery({ status: next });
  }

  function updateSearch(next: string) {
    setSearch(next);
    replaceQuery({ q: next.trim() });
  }

  if (!user) return null;

  const newAssignmentHref =
    batchId && batchId !== DIRECT_SCOPE
      ? `/trainer/given-assignments/new?batchId=${encodeURIComponent(batchId)}`
      : "/trainer/given-assignments/new";
  const loading = tab === "review" ? reviewLoading : assignmentsLoading;

  return (
    <TrainerShell
      title="Assignments"
      user={user}
      actions={
        <Link href={newAssignmentHref} className={primaryButtonClass}>
          <Plus className="h-4 w-4" />
          New assignment
        </Link>
      }
    >
      <div className="space-y-4">
        <section className="rounded-2xl bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-slate-950/5">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto p-0.5">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    tab === item.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                  onClick={() => chooseTab(item.id)}
                >
                  {item.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      tab === item.id ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {counts[item.id]}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 xl:border-t-0 xl:pt-0">
              <FilterSelect
                label="Batch"
                value={batchId}
                disabled={catalogLoading}
                onChange={chooseBatch}
              >
                <option value="">All batches</option>
                {hasDirect ? <option value={DIRECT_SCOPE}>Direct / Sales Executives</option> : null}
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Course"
                value={programId}
                disabled={catalogLoading || batchId === DIRECT_SCOPE}
                onChange={chooseCourse}
              >
                <option value="">All courses</option>
                {courseOptions.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                label="Status"
                value={status}
                disabled={tab === "review"}
                onChange={(value) => chooseStatus(value as AssignmentStatus)}
              >
                <option value="all">All statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="CLOSED">Closed</option>
              </FilterSelect>
              <label className="relative min-w-[190px] flex-1 xl:w-56 xl:flex-none">
                <span className="sr-only">Search assignments or learners</span>
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  placeholder="Search title or learner"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-violet-400"
                  onChange={(event) => updateSearch(event.target.value)}
                />
              </label>
            </div>
          </div>
        </section>

        {error ? <ErrorState message={error} /> : null}

        <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-slate-950/5">
          {loading ? (
            <div className="px-5">
              <LoadingState label={tab === "review" ? "Loading submissions…" : "Loading assignments…"} />
            </div>
          ) : tab === "review" ? (
            filteredReviews.length > 0 ? (
              <ReviewList items={filteredReviews} />
            ) : (
              <AssignmentEmpty href={newAssignmentHref} review />
            )
          ) : visibleAssignments.length > 0 ? (
            <AssignmentList items={visibleAssignments} />
          ) : (
            <AssignmentEmpty href={newAssignmentHref} submittedOnly={tab === "all"} />
          )}
        </section>
      </div>
    </TrainerShell>
  );
}

function FilterSelect({
  label,
  value,
  disabled,
  onChange,
  children,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        className="h-9 max-w-48 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition hover:border-slate-300 focus:border-violet-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function AssignmentList({ items }: { items: UnifiedAssignment[] }) {
  return (
    <>
      <div className="hidden grid-cols-[minmax(240px,1fr)_minmax(150px,0.7fr)_120px_minmax(210px,0.7fr)_88px] gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase md:grid">
        <span>Assignment</span>
        <span>Batch & course</span>
        <span>Due</span>
        <span>Progress</span>
        <span className="text-right">Action</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map((item) => (
          <li
            key={item.key}
            className="grid gap-3 px-4 py-4 transition hover:bg-slate-50/70 md:grid-cols-[minmax(240px,1fr)_minmax(150px,0.7fr)_120px_minmax(210px,0.7fr)_88px] md:items-center md:gap-4 md:px-5"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900">{item.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <SourcePill source={item.source} />
                <StatusPill status={item.status} />
              </div>
            </div>
            <div className="min-w-0 text-sm text-slate-500">
              <p className="truncate">{item.batchName}</p>
              <p className="truncate text-xs text-slate-400">{item.programTitle}</p>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-slate-600">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400 md:hidden" />
              {formatDue(item.dueAt)}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>{item.submitted}/{item.assigned} submitted</span>
              <span aria-hidden>·</span>
              <span>{item.graded} graded</span>
              {item.waiting > 0 ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                  {item.waiting} to review
                </span>
              ) : null}
            </div>
            <Link
              href={item.href}
              className={`inline-flex w-fit items-center justify-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold transition md:ml-auto ${
                item.waiting > 0
                  ? "bg-violet-600 text-white shadow-sm hover:bg-violet-700"
                  : "text-violet-700 hover:bg-violet-50"
              }`}
            >
              {item.waiting > 0 ? "Review" : item.status === "CLOSED" ? "View" : "Open"}
              {item.waiting === 0 ? <ArrowRight className="h-3.5 w-3.5" /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function ReviewList({ items }: { items: WaitingReviewItem[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex flex-col gap-3 px-4 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <UserAvatar name={item.trainee.name} avatarUrl={item.trainee.avatarUrl} size="row" />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <p className="font-medium text-slate-900">{item.trainee.name}</p>
                <span className="text-slate-300" aria-hidden>·</span>
                <p className="min-w-0 truncate text-sm text-slate-700">{item.title}</p>
                <SourcePill source={item.source} />
              </div>
              <p className="mt-1 truncate text-xs text-slate-400">
                {item.batchName} · {item.programTitle} · Submitted {formatSubmitted(item.submittedAt)}
                {item.isLate ? " · Late" : ""}
              </p>
            </div>
          </div>
          <Link
            href={item.href}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700"
          >
            Review
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SourcePill({ source }: { source: AssignmentSource }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
        source === "COURSE" ? "bg-sky-50 text-sky-700" : "bg-violet-50 text-violet-700"
      }`}
    >
      {source === "COURSE" ? "Course" : "Added"}
    </span>
  );
}

function StatusPill({ status }: { status: Exclude<AssignmentStatus, "all"> }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
        status === "CLOSED" ? "bg-slate-100 text-slate-500" : "bg-emerald-50 text-emerald-700"
      }`}
    >
      {status === "CLOSED" ? "Closed" : "Published"}
    </span>
  );
}

function AssignmentEmpty({
  href,
  review = false,
  submittedOnly = false,
}: {
  href: string;
  review?: boolean;
  submittedOnly?: boolean;
}) {
  return (
    <div className="px-5 py-14 text-center">
      <p className="font-medium text-slate-900">
        {review
          ? "Nothing needs review"
          : submittedOnly
            ? "No submitted assignments yet"
            : "No assignments match these filters"}
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {review
          ? "You’re all caught up."
          : submittedOnly
            ? "Assignments will appear here after a learner submits."
            : "Try another filter or add a new assignment."}
      </p>
      {!review && !submittedOnly ? (
        <Link href={href} className={`${primaryButtonClass} mt-5`}>
          <Plus className="h-4 w-4" />
          New assignment
        </Link>
      ) : null}
    </div>
  );
}
