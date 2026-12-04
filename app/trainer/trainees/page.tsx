"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CopyTableButton } from "@/components/copy-table-button";
import { SwotDrawer } from "@/components/swot/swot-drawer";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ScopeSelect } from "@/components/ui/scope-select";
import {
  listTrainerTrainees,
  type TrainerBatchOption,
  type TrainerTraineeRow,
  type TraineeRosterCounts,
} from "@/lib/api/enrollments";
import { ApiClientError } from "@/lib/api/client";
import { courseOutcomeLabel } from "@/lib/learning/course-outcome";
import { useAuth } from "@/providers/auth-provider";

export default function TrainerTraineesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const swotTrainee = searchParams.get("swot");
  const swotBatch = searchParams.get("batchId");
  const view = (searchParams.get("view") as "all" | "batch" | "sales" | null) ?? "all";
  // SWOT links also pass batchId; only treat it as a filter when SWOT is not open.
  const batchFilter = swotTrainee ? "" : (searchParams.get("batchId") ?? "");

  const [batches, setBatches] = useState<TrainerBatchOption[]>([]);
  const [trainees, setTrainees] = useState<TrainerTraineeRow[] | null>(null);
  const [counts, setCounts] = useState<TraineeRosterCounts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [drawer, setDrawer] = useState<{ traineeId: string; name: string; batchId: string | null } | null>(null);

  useEffect(() => {
    if (!swotTrainee) {
      return;
    }
    setDrawer({ traineeId: swotTrainee, name: "Trainee", batchId: swotBatch });
  }, [swotBatch, swotTrainee]);

  useEffect(() => {
    let cancelled = false;
    setTrainees(null);
    const requestBatchId =
      view === "sales" ? "direct" : view === "batch" ? batchFilter || undefined : undefined;
    listTrainerTrainees(requestBatchId)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        const nextBatches = payload.batches ?? [];
        setBatches(nextBatches);
        if (view === "batch" && !batchFilter && !swotTrainee && nextBatches[0]) {
          const next = new URLSearchParams(searchParams.toString());
          next.set("view", "batch");
          next.set("batchId", nextBatches[0].id);
          router.replace(`${pathname}?${next.toString()}`);
          return;
        }
        let nextTrainees = payload.trainees;
        if (view === "all") {
          // already all
        } else if (view === "batch") {
          nextTrainees = payload.trainees.filter((row) => Boolean(row.batch || row.batchFamily));
        } else if (view === "sales") {
          nextTrainees = payload.trainees.filter((row) => !row.batch && !row.batchFamily);
        }
        setTrainees(nextTrainees);
        setCounts(payload.counts);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load trainees.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchFilter, pathname, router, searchParams, swotTrainee, view]);

  const people = useMemo(() => {
    const grouped = new Map<
      string,
      {
        trainee: TrainerTraineeRow["trainee"];
        rows: TrainerTraineeRow[];
        batchNames: string[];
      }
    >();
    for (const row of trainees ?? []) {
      const batchName =
        row.batchFamily?.name ??
        row.batch?.name ??
        (row.trainee.role === "SALES_EXECUTIVE" || !row.batch ? "Direct Enrollment" : "No batch");
      const current = grouped.get(row.trainee.id);
      if (current) {
        current.rows.push(row);
        if (!current.batchNames.includes(batchName)) {
          current.batchNames.push(batchName);
        }
      } else {
        grouped.set(row.trainee.id, {
          trainee: row.trainee,
          rows: [row],
          batchNames: [batchName],
        });
      }
    }
    return [...grouped.values()];
  }, [trainees]);

  function onViewChange(nextView: "all" | "batch" | "sales") {
    const next = new URLSearchParams();
    next.set("view", nextView);
    if (nextView === "batch" && batchFilter) {
      next.set("batchId", batchFilter);
    }
    router.replace(`${pathname}?${next.toString()}`);
  }

  function onBatchChange(nextBatchId: string) {
    const next = new URLSearchParams();
    next.set("view", "batch");
    if (nextBatchId) {
      next.set("batchId", nextBatchId);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  const batchOptions = useMemo(
    () =>
      batches.map((batch) => ({
        id: batch.id,
        title: batch.name,
        subtitle: batch.code ? `Code ${batch.code}` : undefined,
        meta: batch.programTitle || undefined,
      })),
    [batches],
  );

  if (!user) {
    return null;
  }

  return (
    <TrainerShell title="Trainees" user={user}>
      <section className="mb-6 rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
        <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Roster</p>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">Trainees</h1>
        <p className="mt-1 text-sm text-slate-500">
          Batch trainees and Sales Executives assigned to you.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["batch", "Batch Trainees"],
              ["sales", "Sales Executives"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`rounded-full px-3 py-1.5 text-sm ${view === id ? "bg-violet-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
              onClick={() => onViewChange(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "batch" ? (
          <div className="mt-4 max-w-md">
            <ScopeSelect
              label="Batch"
              placeholder={batches.length ? "Choose batch" : "No batches available"}
              value={batchFilter || batches[0]?.id || ""}
              options={batchOptions}
              disabled={batches.length === 0}
              loading={trainees === null && !error && batches.length === 0}
              searchPlaceholder="Search batches…"
              emptyLabel={batches.length ? "No batches match" : "No batches available"}
              onChange={onBatchChange}
            />
          </div>
        ) : null}
      </section>

      {error ? <ErrorState message={error} /> : null}

      {counts ? (
        <section className="mb-6 grid gap-3 sm:grid-cols-4">
          <OutcomeStat label="Total enrollments" value={counts.total} />
          <OutcomeStat label="In progress" value={counts.inProgress} />
          <OutcomeStat label="Completed" value={counts.completed} />
          <OutcomeStat label="Failed" value={counts.failed} />
        </section>
      ) : null}

      {trainees === null && !error ? <LoadingState label="Loading trainees..." /> : null}

      {trainees && people.length === 0 ? (
        <EmptyState
          title="No trainees found"
          description={
            batchFilter
              ? "No trainees are enrolled in this batch yet."
              : "Enroll trainees into one of your batches to see them here."
          }
        />
      ) : null}

      {people.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-950/5">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <p className="text-sm text-slate-500">
              {people.length} {people.length === 1 ? "trainee" : "trainees"}
            </p>
            <CopyTableButton tableRef={tableRef} />
          </div>
          <table ref={tableRef} className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Trainee</th>
                <th className="px-5 py-3 font-medium">Batch</th>
                <th className="px-5 py-3 font-medium">Courses</th>
                <th className="px-5 py-3 font-medium">Progress</th>
                <th className="px-5 py-3 font-medium">
                  <span className="sr-only">SWOT</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.map((person) => {
                const average = Math.round(
                  person.rows.reduce((sum, row) => sum + row.progress, 0) / person.rows.length,
                );
                const batchLabel = person.batchNames.join(", ");
                const courseCopy = person.rows
                  .map(
                    (row) =>
                      `${row.program.title} · ${row.batch?.name ?? "No batch"} · ${Math.round(row.progress)}% · ${courseOutcomeLabel(row.courseOutcome, row.progress)}`,
                  )
                  .join("; ");
                const onlyBatch =
                  person.rows.length === 1
                    ? person.rows[0]?.batchFamily?.id ?? person.rows[0]?.batch?.id
                    : "";
                const detailHref = `/trainer/trainees/${person.trainee.id}${onlyBatch ? `?batchId=${onlyBatch}` : ""}`;
                return (
                  <tr
                    key={person.trainee.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(detailHref)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        router.push(detailHref);
                      }
                    }}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-5 py-3" data-copy={`${person.trainee.name} / ${person.trainee.email}`}>
                      <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                        {person.trainee.name}
                        {person.trainee.role === "SALES_EXECUTIVE" ? (
                          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-violet-700 uppercase">
                            Sales Executive
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500">{person.trainee.email}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-700" data-copy={batchLabel}>
                      {batchLabel}
                    </td>
                    <td className="px-5 py-3 text-slate-700" data-copy={courseCopy}>
                      {person.rows.length} {person.rows.length === 1 ? "course" : "courses"}
                    </td>
                    <td className="px-5 py-3 text-slate-700" data-copy={`${average}%`}>
                      {average}%
                    </td>
                    <td className="px-5 py-3" data-copy="">
                      <button
                        type="button"
                        aria-label={`SWOT for ${person.trainee.name}`}
                        title="SWOT"
                        onClick={(event) => {
                          event.stopPropagation();
                          router.push(
                            `/trainer/trainees/${person.trainee.id}?tab=swot${onlyBatch ? `&batchId=${onlyBatch}` : ""}`,
                          );
                        }}
                        className="rounded-lg px-2 py-1 text-xs font-semibold tracking-wide text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
                      >
                        SWOT
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      <SwotDrawer
        traineeId={drawer?.traineeId ?? null}
        traineeName={drawer?.name}
        batchId={drawer?.batchId}
        onClose={() => {
          setDrawer(null);
          if (swotTrainee) {
            router.replace(pathname);
          }
        }}
      />
    </TrainerShell>
  );
}

function OutcomeStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-950/5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}
