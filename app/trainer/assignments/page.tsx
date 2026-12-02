"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileCheck2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { UserAvatar } from "@/components/user-avatar";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ScopeSelect } from "@/components/ui/scope-select";
import {
  listCourseAssignmentReviewQueue,
  listTrainerAssignments,
  type CourseReviewSubmission,
} from "@/lib/api/assignments";
import { GivenAssignmentBoard } from "@/features/assignments/given-assignment-board";
import { listProgramBatches, type ProgramBatch } from "@/lib/api/batches";
import { ApiClientError } from "@/lib/api/client";
import {
  listGivenReviewQueue,
  type GivenReviewSubmission,
} from "@/lib/api/given-assignments";
import { listTrainerPrograms } from "@/lib/api/programs";
import { useAuth } from "@/providers/auth-provider";
import type { TrainerAssignmentSummary } from "@/types/assignment";
import type { ProgramSummary } from "@/types/program";

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

type WaitingReviewItem = {
  key: string;
  source: "COURSE" | "TRAINER";
  href: string;
  trainee: { name: string; avatarUrl?: string | null };
  title: string;
  meta: string;
  submittedAt: string;
  isLate?: boolean;
};

function toWaitingItems(
  course: CourseReviewSubmission[],
  given: GivenReviewSubmission[],
): WaitingReviewItem[] {
  const courseItems = course.map((item) => ({
    key: `course:${item.id}`,
    source: "COURSE" as const,
    href: item.href,
    trainee: { name: item.trainee.name, avatarUrl: item.trainee.avatarUrl },
    title: item.title,
    meta: [item.batch?.name, item.programTitle, item.location].filter(Boolean).join(" · "),
    submittedAt: item.submittedAt,
    isLate: item.isLate,
  }));
  const givenItems = given.map((item) => ({
    key: `trainer:${item.id}`,
    source: "TRAINER" as const,
    href: `/trainer/given-assignments/${item.assignmentId}`,
    trainee: { name: item.trainee.name, avatarUrl: item.trainee.avatarUrl },
    title: item.title,
    meta: item.batch.name,
    submittedAt: item.submittedAt,
    isLate: item.isLate,
  }));
  return [...courseItems, ...givenItems].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

export default function TrainerAssignmentsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [batches, setBatches] = useState<ProgramBatch[]>([]);
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [programId, setProgramId] = useState(searchParams.get("programId") ?? "");
  const [assignments, setAssignments] = useState<TrainerAssignmentSummary[]>([]);
  const [waitingReview, setWaitingReview] = useState<WaitingReviewItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [contentLoading, setContentLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listCourseAssignmentReviewQueue(), listGivenReviewQueue("SUBMITTED")])
      .then(([course, given]) => {
        if (!cancelled) setWaitingReview(toWaitingItems(course.submissions, given.submissions));
      })
      .catch(() => {
        if (!cancelled) setWaitingReview([]);
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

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
        const nextBatches = [...byId.values()].sort((a, b) =>
          (b.startDate ?? b.createdAt).localeCompare(a.startDate ?? a.createdAt),
        );
        setPrograms(rows);
        setBatches(nextBatches);

        const urlBatchId = searchParams.get("batchId") ?? "";
        const urlProgramId = searchParams.get("programId") ?? "";
        if (urlBatchId && nextBatches.some((batch) => batch.id === urlBatchId)) {
          const batch = nextBatches.find((item) => item.id === urlBatchId)!;
          const courseIds = batch.courses?.map((course) => course.id) ?? [batch.programId];
          const nextProgramId = courseIds.includes(urlProgramId) ? urlProgramId : "";
          setBatchId(urlBatchId);
          setProgramId(nextProgramId);
        } else {
          setBatchId("");
          setProgramId("");
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load assignment workspace");
        }
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const selectedBatch = batches.find((batch) => batch.id === batchId);
  const courseIds = useMemo(() => {
    if (!selectedBatch) return [];
    const ids = selectedBatch.courses?.map((course) => course.id) ?? [];
    return ids.length ? ids : [selectedBatch.programId];
  }, [selectedBatch]);
  const batchPrograms = useMemo(
    () => programs.filter((program) => courseIds.includes(program.id)),
    [courseIds, programs],
  );
  const effectiveProgramId = courseIds.includes(programId) ? programId : "";
  const selectedCourse = programs.find((program) => program.id === effectiveProgramId);
  const selectionReady = Boolean(batchId && effectiveProgramId);
  const scopeLabel =
    selectedBatch && selectedCourse
      ? `${selectedBatch.name} · ${selectedCourse.title}`
      : selectedBatch
        ? selectedBatch.name
        : null;

  const batchOptions = useMemo(
    () =>
      batches.map((batch) => {
        const linked = batch.courses?.length
          ? batch.courses.length
          : batch.programId
            ? 1
            : 0;
        return {
          id: batch.id,
          title: batch.name,
          subtitle: `${linked} course${linked === 1 ? "" : "s"}${batch.code ? ` · ${batch.code}` : ""}`,
          meta: batch.startDate ? `Starts ${batch.startDate}` : undefined,
        };
      }),
    [batches],
  );

  const courseSelectOptions = useMemo(
    () =>
      batchPrograms.map((program) => ({
        id: program.id,
        title: program.title,
        subtitle: program.category || undefined,
        meta: program.durationWeeks ? `${program.durationWeeks} weeks` : undefined,
      })),
    [batchPrograms],
  );

  useEffect(() => {
    if (!selectionReady) {
      setAssignments([]);
      setContentLoading(false);
      return;
    }
    let cancelled = false;
    setContentLoading(true);
    listTrainerAssignments({ programId: effectiveProgramId, batchId })
      .then((payload) => {
        if (!cancelled) {
          setAssignments(payload.assignments);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : "Unable to load assignments");
      })
      .finally(() => {
        if (!cancelled) setContentLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, effectiveProgramId, selectionReady]);

  function updateUrl(nextBatchId: string, nextProgramId: string) {
    const query = new URLSearchParams();
    if (nextBatchId) query.set("batchId", nextBatchId);
    if (nextProgramId) query.set("programId", nextProgramId);
    const suffix = query.toString();
    router.replace(suffix ? `${pathname}?${suffix}` : pathname);
  }

  function chooseBatch(nextBatchId: string) {
    setBatchId(nextBatchId);
    setProgramId("");
    setAssignments([]);
    updateUrl(nextBatchId, "");
  }

  function chooseCourse(nextProgramId: string) {
    setProgramId(nextProgramId);
    updateUrl(batchId, nextProgramId);
  }

  if (!user) return null;

  return (
    <TrainerShell title="Assignments" user={user}>
      <div className="space-y-5">
        <section className="rounded-2xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-950/5">
          <p className="text-xs font-semibold tracking-[0.18em] text-violet-600 uppercase">Review workspace</p>
          <h2 className="mt-2 text-xl font-semibold">Choose a batch and course</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
            Course homework comes from the selected course. Trainer homework is work you give to this batch without
            editing the course.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <ScopeSelect
              label="Batch"
              placeholder={batches.length ? "Choose batch" : "No batches available"}
              value={batchId}
              options={batchOptions}
              disabled={catalogLoading || !batches.length}
              loading={catalogLoading}
              searchPlaceholder="Search batches…"
              emptyLabel={batches.length ? "No batches match" : "No batches available"}
              onChange={chooseBatch}
            />
            <ScopeSelect
              label="Course"
              placeholder={
                !batchId
                  ? "Choose a batch first"
                  : batchPrograms.length
                    ? "Choose course"
                    : "No courses in this batch"
              }
              value={effectiveProgramId}
              options={courseSelectOptions}
              disabled={!batchId || !batchPrograms.length}
              searchPlaceholder="Search courses…"
              emptyLabel={batchPrograms.length ? "No courses match" : "No courses in this batch"}
              onChange={chooseCourse}
            />
          </div>

          {scopeLabel ? (
            <p className="mt-4 text-sm text-slate-600">
              Viewing <span className="font-medium text-slate-900">{scopeLabel}</span>
            </p>
          ) : null}
        </section>

        {error ? <ErrorState message={error} /> : null}

        {!catalogLoading && waitingReview.length > 0 ? (
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="border-b border-slate-100 bg-gradient-to-br from-amber-50/80 via-white to-violet-50/40 px-5 py-4">
              <p className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">Needs review</p>
              <h2 className="mt-1 text-base font-semibold text-slate-900">
                Waiting submissions
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {waitingReview.length} waiting — course homework and trainer-given work, no batch filter needed.
              </p>
            </div>
            <ul className="divide-y divide-slate-100">
              {waitingReview.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar name={item.trainee.name} avatarUrl={item.trainee.avatarUrl} size="row" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.source === "COURSE"
                                ? "bg-slate-100 text-slate-700"
                                : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {item.source === "COURSE" ? "Course" : "Trainer"}
                          </span>
                          <p className="truncate font-semibold text-slate-900">{item.trainee.name}</p>
                        </div>
                        <p className="mt-0.5 truncate text-sm text-slate-600">{item.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {item.meta}
                          {item.isLate ? " · late" : ""}
                          {" · "}
                          {formatWhen(item.submittedAt)}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white">
                      Review
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {catalogLoading ? (
          <section className="rounded-2xl bg-white px-5 ring-1 ring-slate-950/5">
            <LoadingState label="Loading workspace…" />
          </section>
        ) : null}
        {!catalogLoading && !batches.length && !error ? (
          <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
            <EmptyState title="No batches available" description="Create a batch before reviewing submissions." />
          </section>
        ) : null}

        {!catalogLoading ? (
          <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-950/5">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                  <FileCheck2 className="h-4 w-4 text-violet-600" />
                  {scopeLabel ?? "Recent"}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {selectionReady
                    ? "Course assignments for this batch"
                    : "Choose a batch and course to review homework."}
                </p>
              </div>
              {selectionReady && !contentLoading ? (
                <span className="text-sm font-medium text-slate-500">{assignments.length} total</span>
              ) : null}
            </div>

            {!selectionReady ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                Select a batch and course above to load course assignments.
              </p>
            ) : contentLoading ? (
              <div className="px-5">
                <LoadingState label="Loading assignments…" />
              </div>
            ) : assignments.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">
                This course has no assignments in its curriculum yet. Add them in the course builder, or give batch-only
                work below.
              </p>
            ) : (
              <ul className="grid gap-3 p-4 md:grid-cols-2">
                {assignments.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/trainer/assignments/${item.id}?programId=${effectiveProgramId}&batchId=${batchId}`}
                      className="group flex h-full flex-col rounded-xl border border-slate-200 p-4 transition hover:border-violet-200 hover:bg-violet-50/30"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            Course
                          </span>
                          <p className="mt-1 font-medium text-slate-900">{item.title}</p>
                        </div>
                        {item.pendingReview ? (
                          <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                            {item.pendingReview} to review
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-slate-500">{item.location}</p>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                        <span className="text-slate-500">{item.submissionCount} submitted</span>
                        <span className="flex items-center gap-1 font-medium text-violet-700">
                          View <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        {!catalogLoading ? (
          <GivenAssignmentBoard batchId={batchId || undefined} batchName={selectedBatch?.name} />
        ) : null}
      </div>
    </TrainerShell>
  );
}
