"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { TrainerShell } from "@/components/trainer-shell";
import { ErrorState, LoadingState } from "@/components/ui/empty-state";
import { AddActivityDialog } from "@/features/calendar/add-activity-dialog";
import { CalendarBoard } from "@/features/calendar/calendar-board";
import { listTrainerCalendar } from "@/lib/api/calendar";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { CalendarEvent, TrainerCalendarFilters } from "@/types/calendar";

const NO_FILTERS: TrainerCalendarFilters = { courses: [], batches: [], trainees: [] };

type CascadeSelection = {
  courseId: string;
  batchId: string;
  traineeId: string;
};

const NO_SELECTION: CascadeSelection = { courseId: "", batchId: "", traineeId: "" };

export default function TrainerCalendarPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [filters, setFilters] = useState<TrainerCalendarFilters>(NO_FILTERS);
  const [selected, setSelected] = useState<CascadeSelection>(NO_SELECTION);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const payload = await listTrainerCalendar();
    setEvents(payload.events);
    setFilters(payload.filters ?? NO_FILTERS);
    setError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    listTrainerCalendar()
      .then((payload) => {
        if (!cancelled) {
          setEvents(payload.events);
          setFilters(payload.filters ?? NO_FILTERS);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : "Unable to load calendar");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableBatches = useMemo(
    () =>
      selected.courseId
        ? filters.batches.filter((batch) => batch.programId === selected.courseId)
        : [],
    [filters.batches, selected.courseId],
  );
  const availableTrainees = useMemo(
    () =>
      selected.batchId
        ? filters.trainees.filter((trainee) => trainee.batchId === selected.batchId)
        : [],
    [filters.trainees, selected.batchId],
  );

  const filteredEvents = useMemo(() => {
    const rows = events ?? [];
    if (!selected.courseId) {
      return rows;
    }
    return rows.filter((event) => {
      if (event.type === "HOLIDAY") {
        return true;
      }
      if (event.program.id && event.program.id !== selected.courseId) {
        return false;
      }
      if (selected.batchId) {
        const hasBatch =
          Boolean(event.batch && event.batch.id === selected.batchId) ||
          Boolean(event.batchIds?.includes(selected.batchId));
        // Course-level items (exams/sessions without a batch) stay visible when a batch is chosen.
        const isCourseLevel = Boolean(event.program.id) && !event.batch && !event.batchIds?.length;
        if (!hasBatch && !isCourseLevel) {
          return false;
        }
      }
      if (selected.traineeId) {
        const hasTrainee =
          Boolean(event.trainee && event.trainee.id === selected.traineeId) ||
          Boolean(event.traineeIds?.includes(selected.traineeId));
        // Batch-wide activities (no trainee) still show when filtering to one trainee.
        const isBatchWideActivity = event.type === "ACTIVITY" && !event.trainee && !event.traineeIds?.length;
        const isCourseOrBatchEvent = event.type !== "ACTIVITY";
        if (!hasTrainee && !isBatchWideActivity && !isCourseOrBatchEvent) {
          return false;
        }
        if (event.type === "ACTIVITY" && event.traineeIds?.length && !hasTrainee) {
          return false;
        }
      }
      return true;
    });
  }, [events, selected]);

  const selectedBatchNames = availableBatches
    .filter((batch) => batch.id === selected.batchId)
    .map((batch) => ({ id: batch.id, name: batch.name }));
  const selectedTraineeNames = availableTrainees
    .filter((trainee) => trainee.id === selected.traineeId)
    .map((trainee) => ({ id: trainee.id, name: trainee.name }));

  const hasFilters = Boolean(selected.courseId || selected.batchId || selected.traineeId);

  if (!user) {
    return null;
  }

  return (
    <TrainerShell
      title="Calendar"
      user={user}
      actions={
        <button type="button" className={primaryButtonClass} onClick={() => setAddOpen(true)} disabled={!events}>
          <Plus className="h-4 w-4" />
          Add activity
        </button>
      }
    >
      {error ? <ErrorState message={error} /> : null}
      {notice ? <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{notice}</p> : null}
      {events === null && !error ? <LoadingState /> : null}
      {events ? (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-950/5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Filter activities</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose a course first, then a batch, then optionally one trainee.
                </p>
              </div>
              {hasFilters ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-violet-700 transition hover:bg-violet-50"
                  onClick={() => setSelected(NO_SELECTION)}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Clear filters
                </button>
              ) : null}
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="block text-xs font-medium tracking-wide text-slate-500 uppercase">
                1. Course
                <select
                  className={`${fieldClass} mt-1.5 font-normal normal-case`}
                  value={selected.courseId}
                  onChange={(event) =>
                    setSelected({
                      courseId: event.target.value,
                      batchId: "",
                      traineeId: "",
                    })
                  }
                >
                  <option value="">All courses</option>
                  {filters.courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium tracking-wide text-slate-500 uppercase">
                2. Batch
                <select
                  className={`${fieldClass} mt-1.5 font-normal normal-case`}
                  value={selected.batchId}
                  disabled={!selected.courseId}
                  onChange={(event) =>
                    setSelected((current) => ({
                      ...current,
                      batchId: event.target.value,
                      traineeId: "",
                    }))
                  }
                >
                  <option value="">
                    {selected.courseId ? "All batches in this course" : "Select a course first"}
                  </option>
                  {availableBatches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium tracking-wide text-slate-500 uppercase">
                3. Trainee <span className="font-normal normal-case text-slate-400">(optional)</span>
                <select
                  className={`${fieldClass} mt-1.5 font-normal normal-case`}
                  value={selected.traineeId}
                  disabled={!selected.batchId}
                  onChange={(event) =>
                    setSelected((current) => ({
                      ...current,
                      traineeId: event.target.value,
                    }))
                  }
                >
                  <option value="">
                    {selected.batchId ? "All trainees in this batch" : "Select a batch first"}
                  </option>
                  {availableTrainees.map((trainee) => (
                    <option key={`${trainee.id}:${trainee.batchId}`} value={trainee.id}>
                      {trainee.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <CalendarBoard
            events={filteredEvents}
            selectedBatches={selectedBatchNames}
            selectedTrainees={selectedTraineeNames}
            showDayDetails
          />
        </div>
      ) : null}

      <AddActivityDialog
        open={addOpen}
        filters={filters}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setAddOpen(false);
          setNotice("Activity added. Only trainees in that batch will see it.");
          void load().catch((err: unknown) => {
            setError(err instanceof ApiClientError ? err.message : "Unable to refresh calendar");
          });
        }}
      />
    </TrainerShell>
  );
}
