"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CopyTableButton } from "@/components/copy-table-button";
import { SwotDrawer } from "@/components/swot/swot-drawer";
import { CourseOutcomeBadge } from "@/components/course-outcome";
import { TrainerShell } from "@/components/trainer-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { listTrainerTrainees, type TrainerProgramOption, type TrainerTraineeRow, type TraineeRosterCounts } from "@/lib/api/enrollments";
import { ApiClientError } from "@/lib/api/client";
import { courseOutcomeLabel } from "@/lib/learning/course-outcome";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";

export default function TrainerTraineesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const programFilter = searchParams.get("programId") ?? "";

  const [programs, setPrograms] = useState<TrainerProgramOption[]>([]);
  const [trainees, setTrainees] = useState<TrainerTraineeRow[] | null>(null);
  const [counts, setCounts] = useState<TraineeRosterCounts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const swotTrainee = searchParams.get("swot");
  const swotBatch = searchParams.get("batchId");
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
    listTrainerTrainees(programFilter || undefined)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        setPrograms(payload.programs);
        setTrainees(payload.trainees);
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
  }, [programFilter]);

  const visiblePrograms = useMemo(
    () => [...new Map(programs.map((program) => [program.id, program])).values()],
    [programs],
  );

  const people = useMemo(() => {
    const grouped = new Map<string, { trainee: TrainerTraineeRow["trainee"]; rows: TrainerTraineeRow[] }>();
    for (const row of trainees ?? []) {
      const current = grouped.get(row.trainee.id);
      if (current) {
        current.rows.push(row);
      } else {
        grouped.set(row.trainee.id, { trainee: row.trainee, rows: [row] });
      }
    }
    return [...grouped.values()];
  }, [trainees]);

  function onProgramChange(nextProgramId: string) {
    const next = new URLSearchParams();
    if (nextProgramId) {
      next.set("programId", nextProgramId);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  if (!user) {
    return null;
  }

  return (
    <TrainerShell title="Trainees" user={user}>
      <p className="mb-4 text-sm text-slate-500">Trainees enrolled in your programs.</p>

      <div className="mb-6 max-w-sm">
        <label className="block text-xs font-medium tracking-wide text-slate-500 uppercase" htmlFor="trainer-trainee-program">
          Program
          <select
            id="trainer-trainee-program"
            className={`${fieldClass} mt-1 font-normal normal-case`}
            value={programFilter}
            disabled={visiblePrograms.length === 0}
            onChange={(event) => onProgramChange(event.target.value)}
          >
            <option value="">All programs</option>
            {visiblePrograms.map((program) => (
              <option key={program.id} value={program.id}>
                {program.title}
              </option>
            ))}
          </select>
        </label>
      </div>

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
            programFilter
              ? "No trainees are enrolled in this program yet."
              : "Enroll trainees into a program batch to see them here."
          }
        />
      ) : null}

      {people.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-950/5">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <p className="text-sm text-slate-500">{people.length} {people.length === 1 ? "trainee" : "trainees"}</p>
            <CopyTableButton tableRef={tableRef} />
          </div>
          <table ref={tableRef} className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Trainee</th>
                <th className="px-5 py-3 font-medium">Courses</th>
                <th className="px-5 py-3 font-medium">Progress</th>
                <th className="px-5 py-3 font-medium"><span className="sr-only">SWOT</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.map((person) => {
                const average = Math.round(person.rows.reduce((sum, row) => sum + row.progress, 0) / person.rows.length);
                const courseCopy = person.rows
                  .map((row) => `${row.program.title} · ${row.batch?.name ?? "No batch"} · ${Math.round(row.progress)}% · ${courseOutcomeLabel(row.courseOutcome, row.progress)}`)
                  .join("; ");
                const onlyBatch = person.rows.length === 1 ? person.rows[0]?.batch?.id : "";
                return (
                  <tr key={person.trainee.id}>
                    <td className="px-5 py-3" data-copy={`${person.trainee.name} / ${person.trainee.email}`}>
                      <Link
                        href={`/trainer/trainees/${person.trainee.id}`}
                        className="font-medium text-slate-900 hover:text-violet-700"
                        draggable={false}
                      >
                        {person.trainee.name}
                      </Link>
                      <p className="text-xs text-slate-500">{person.trainee.email}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-700" data-copy={courseCopy}>
                      {person.rows.length} {person.rows.length === 1 ? "course" : "courses"}
                    </td>
                    <td className="px-5 py-3 text-slate-700" data-copy={`${average}%`}>{average}%</td>
                    <td className="px-5 py-3" data-copy="">
                      <button
                        type="button"
                        aria-label={`SWOT for ${person.trainee.name}`}
                        title="SWOT"
                        onClick={() =>
                          router.push(
                            `/trainer/trainees/${person.trainee.id}?tab=swot${onlyBatch ? `&batchId=${onlyBatch}` : ""}`,
                          )
                        }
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
