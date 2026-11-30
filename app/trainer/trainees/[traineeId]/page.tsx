"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { SwotEditor } from "@/components/swot/swot-editor";
import { AuditHistoryPanel } from "@/features/audits/audit-history-panel";
import { TrainerShell } from "@/components/trainer-shell";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import { UserAvatar } from "@/components/user-avatar";
import { getTraineeAudits } from "@/lib/api/audits";
import { getEnrollmentProgress } from "@/lib/api/enrollments";
import { getTrainerSwot } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import type { AuditTraineeSummary } from "@/types/audit";
import type { ProgressView } from "@/types/progress";
import type { SwotBatchOption, TrainerSwotView } from "@/types/swot";

type Tab = "courses" | "swot" | "audits";

function initialTab(value: string | null): Tab {
  if (value === "swot" || value === "audits") {
    return value;
  }
  return "courses";
}

type EnrollmentProgress = {
  enrollmentId: string;
  enrolledAt: string;
  trainee: { id: string; name: string; email: string };
  batch: { id: string; name: string } | null;
  progress: ProgressView;
};

function TraineeDetail() {
  const { user } = useAuth();
  const params = useParams<{ traineeId: string }>();
  const searchParams = useSearchParams();
  const initialBatch = searchParams.get("batchId") ?? "";
  const [tab, setTab] = useState<Tab>(initialTab(searchParams.get("tab")));
  const [view, setView] = useState<TrainerSwotView | null>(null);
  const [batchId, setBatchId] = useState(initialBatch);
  const [courses, setCourses] = useState<EnrollmentProgress[]>([]);
  const [audits, setAudits] = useState<AuditTraineeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.traineeId) {
      return;
    }
    let cancelled = false;
    getTrainerSwot(params.traineeId, batchId || undefined)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        setView(payload);
        setError(null);
        if (payload.batchId !== batchId) {
          setBatchId(payload.batchId);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainee");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, params.traineeId]);

  const families = new Map<string, { id: string; name: string; swotBatchId: string; courses: SwotBatchOption[] }>();
  for (const row of view?.batches ?? []) {
    const id = row.rootBatchId || row.id;
    const current = families.get(id);
    if (current) {
      current.courses.push(row);
      if (row.id === id) {
        current.swotBatchId = row.id;
      }
    } else {
      families.set(id, {
        id,
        name: row.rootBatchName || row.name,
        swotBatchId: row.id,
        courses: [row],
      });
    }
  }
  const batchList = [...families.values()];
  const activeId = batchId || view?.batchId || "";
  const active =
    batchList.find((family) => family.swotBatchId === activeId || family.courses.some((row) => row.id === activeId)) ??
    batchList[0];
  const courseKey = view?.batches.map((row) => row.enrollmentId).join(",") ?? "";

  useEffect(() => {
    if (!view || view.batches.length === 0) {
      setCourses([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      view.batches.map((row) =>
        getEnrollmentProgress(row.enrollmentId).catch(() => null),
      ),
    ).then((rows) => {
      if (!cancelled) {
        setCourses(rows.filter((row): row is EnrollmentProgress => row !== null));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [courseKey, view]);

  useEffect(() => {
    if (!params.traineeId || !batchId || tab !== "audits") {
      return;
    }
    let cancelled = false;
    getTraineeAudits(params.traineeId, batchId)
      .then((payload) => {
        if (!cancelled) {
          setAudits(payload);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAudits(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, params.traineeId, tab]);

  if (!user) {
    return null;
  }

  return (
    <TrainerShell
      title={view?.trainee.name ?? "Trainee"}
      user={user}
      crumbLabel={view?.trainee.name}
      actions={
        <Link href="/trainer/trainees" className="text-sm font-medium text-violet-700">
          Back to trainees
        </Link>
      }
    >
      {error ? <ErrorState message={error} /> : null}
      {!view && !error ? <LoadingState label="Loading trainee..." /> : null}
      {view && active ? (
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl bg-violet-50/80 ring-1 ring-violet-100">
            <div className="flex items-center gap-3 px-5 py-4">
              <UserAvatar name={view.trainee.name} size="row" />
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-700">{view.trainee.email}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {batchList.length} {batchList.length === 1 ? "batch" : "batches"}
                </p>
              </div>
            </div>
            <div className="border-t border-violet-100/80 bg-white/70 px-5 py-4">
              <p className="text-xs font-medium tracking-wide text-violet-700 uppercase">Batch</p>
              {batchList.length === 1 ? (
                <div className="mt-2 flex items-end justify-between gap-3">
                  <p className="text-xl font-semibold tracking-tight text-slate-900">{active.name}</p>
                  <p className="text-sm text-slate-500">
                    {active.courses.length} {active.courses.length === 1 ? "course" : "courses"}
                  </p>
                </div>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {batchList.map((family) => {
                    const selected = family.id === active.id;
                    const sharedName = batchList.filter((row) => row.name === family.name).length > 1;
                    return (
                      <button
                        key={family.id}
                        type="button"
                        onClick={() => setBatchId(family.swotBatchId)}
                        className={`rounded-xl px-4 py-3 text-left ring-1 ${
                          selected
                            ? "bg-white ring-violet-400"
                            : "bg-white/60 ring-violet-100 hover:bg-white"
                        }`}
                      >
                        <p className={`font-semibold ${selected ? "text-violet-900" : "text-slate-900"}`}>
                          {family.name}
                          {sharedName
                            ? ` · ${family.courses.length === 1 ? family.courses[0]?.programTitle : `${family.courses.length} courses`}`
                            : ""}
                        </p>
                        <p className="mt-0.5 text-sm text-slate-500">
                          {family.courses.length} {family.courses.length === 1 ? "course" : "courses"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <div role="tablist" aria-label="Trainee record" className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {(
              [
                ["courses", "Courses"],
                ["swot", "SWOT"],
                ["audits", "Audits"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium ${
                  tab === id ? "border-violet-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "courses" ? (
            <ul className="space-y-3">
              {active.courses.map((option) => {
                const record = courses.find((row) => row.enrollmentId === option.enrollmentId);
                const percent = record ? Math.round(record.progress.overall.percent) : null;
                return (
                  <li key={option.enrollmentId} className="rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900">{option.programTitle}</p>
                      </div>
                      {record?.progress.course ? (
                        <CourseOutcomeBadge course={record.progress.course} progress={percent ?? 0} />
                      ) : null}
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="h-2 flex-1">
                        <ProgressBar value={percent ?? 0} tone="violet" size="md" />
                      </div>
                      <span className="w-12 text-right text-sm font-semibold text-slate-900">
                        {percent === null ? "—" : `${percent}%`}
                      </span>
                    </div>
                    <Link
                      href={`/trainer/programs/${option.programId}/trainees/${option.enrollmentId}`}
                      className="mt-3 inline-block text-sm font-medium text-violet-700"
                    >
                      Open course record
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {tab === "swot" ? (
            <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <SwotEditor
                key={`${view.batchId}:${view.latest?.id ?? "new"}`}
                traineeId={view.trainee.id}
                batchId={view.batchId}
                latest={view.latest}
                history={view.history}
                onSaved={() => {
                  void getTrainerSwot(view.trainee.id, view.batchId).then(setView);
                }}
              />
            </section>
          ) : null}

          {tab === "audits" && audits ? (
            <AuditHistoryPanel
              key={`${view.trainee.id}:${active.swotBatchId}:${audits.summary.total}`}
              traineeId={view.trainee.id}
              traineeName={view.trainee.name}
              batchId={active.swotBatchId}
              batchName={active.name}
              initial={audits}
            />
          ) : null}
          {tab === "audits" && !audits ? <LoadingState label="Loading audits…" /> : null}
        </div>
      ) : null}
    </TrainerShell>
  );
}

export default function TrainerTraineeDetailPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading trainee…</p>}>
      <TraineeDetail />
    </Suspense>
  );
}
