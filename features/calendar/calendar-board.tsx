"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CALENDAR_TYPE_COLOR, CALENDAR_TYPE_LABEL } from "@/lib/calendar/upcoming";
import { formatScheduleTime, isDateOnlyInstant } from "@/lib/datetime/format";
import type { CalendarEvent } from "@/types/calendar";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const COLOR: Record<string, string> = {
  violet: "bg-violet-500",
  blue: "bg-sky-500",
  orange: "bg-orange-500",
  pink: "bg-pink-500",
  green: "bg-emerald-500",
};

const CARD =
  "rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5";

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function eventDate(event: CalendarEvent): Date {
  return new Date(event.startsAt);
}

function eventTimeLabel(date: Date): string {
  return formatScheduleTime(date);
}

export function CalendarBoard({
  events,
  selectedBatches = [],
  selectedTrainees = [],
  showDayDetails = false,
  hidePastByDefault = false,
}: {
  events: CalendarEvent[];
  selectedBatches?: Array<{ id: string; name: string }>;
  selectedTrainees?: Array<{ id: string; name: string }>;
  showDayDetails?: boolean;
  hidePastByDefault?: boolean;
}) {
  const [showPast, setShowPast] = useState(false);
  const now = useMemo(() => new Date(), []);
  const visibleEvents = useMemo(() => {
    if (!hidePastByDefault || showPast) {
      return events;
    }
    const today = startOfDay(now);
    return events.filter((event) => startOfDay(eventDate(event)) >= today);
  }, [events, hidePastByDefault, now, showPast]);
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()));

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = Array.from({ length: firstWeekday }, () => null);
  const days = Array.from({ length: daysInMonth }, (_, index) => index + 1);
  const trailingCount = (7 - ((leading.length + days.length) % 7)) % 7;
  const cells = [...leading, ...days, ...Array.from({ length: trailingCount }, () => null)];
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const monthEvents = visibleEvents.filter((event) => {
    const at = eventDate(event);
    return at.getMonth() === month && at.getFullYear() === year;
  });
  const selectedDayEvents = visibleEvents
    .filter((event) => startOfDay(eventDate(event)) === startOfDay(selectedDate))
    .sort((left, right) => left.startsAt.localeCompare(right.startsAt));

  function changeMonth(offset: number) {
    const nextMonth = new Date(year, month + offset, 1);
    setCursor(nextMonth);
    const maxDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
    const keepDay = Math.min(selectedDate.getDate(), maxDay);
    setSelectedDate(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), keepDay));
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
      <section className={CARD}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{monthLabel}</h2>
            {hidePastByDefault ? (
              <button
                type="button"
                className="mt-1 text-xs font-medium text-violet-700 hover:text-violet-900"
                onClick={() => setShowPast((current) => !current)}
              >
                {showPast ? "Hide past" : "Show past"}
              </button>
            ) : null}
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-50"
              onClick={() => changeMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-50"
              onClick={() => changeMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium tracking-wide text-slate-400 uppercase">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2">
              {day}
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((day, index) => {
            if (!day) {
              return <div key={`empty-${index}`} className="h-20 rounded-xl" />;
            }
            const date = new Date(year, month, day);
            const isToday = startOfDay(date) === startOfDay(now);
            const isSelected = showDayDetails && startOfDay(date) === startOfDay(selectedDate);
            const dayEvents = visibleEvents.filter((event) => startOfDay(eventDate(event)) === startOfDay(date));
            return (
              <button
                type="button"
                key={day}
                disabled={!showDayDetails}
                aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${dayEvents.length} activities`}
                aria-pressed={showDayDetails ? isSelected : undefined}
                onMouseDown={(event) => {
                  // Keep the page from jumping when the day cell takes focus.
                  if (showDayDetails) {
                    event.preventDefault();
                  }
                }}
                onClick={() => setSelectedDate(date)}
                className={`h-20 rounded-xl border p-1.5 text-left ${
                  showDayDetails ? "transition hover:border-violet-200" : ""
                } ${
                  isSelected
                    ? "border-violet-300 bg-violet-100"
                    : isToday
                      ? "border-violet-200 bg-violet-50"
                      : "border-transparent bg-slate-50/70"
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    isToday || isSelected ? "text-violet-700" : "text-slate-700"
                  }`}
                >
                  {day}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {dayEvents.slice(0, 4).map((event) => (
                    <span
                      key={event.id}
                      className={`h-1.5 w-1.5 rounded-full ${COLOR[CALENDAR_TYPE_COLOR[event.type]]}`}
                    />
                  ))}
                  {dayEvents.length > 4 ? (
                    <span className="text-[9px] leading-3 text-slate-500">+{dayEvents.length - 4}</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>
      <section className={`${CARD} flex max-h-[min(36rem,70vh)] flex-col overflow-hidden xl:sticky xl:top-4`}>
        {showDayDetails ? (
          <>
            <h2 className="shrink-0 text-base font-semibold text-slate-900">
              {selectedDate.toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </h2>
            <ul className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
              {selectedDayEvents.length === 0 ? (
                <li className="text-sm text-slate-500">
                  Nothing on this day yet. Batch start and complete-by dates, exams, and activities you add will show
                  here.
                </li>
              ) : (
                selectedDayEvents.map((event) => {
                  const relatedBatchNames = event.batch
                    ? [event.batch.name]
                    : selectedBatches
                        .filter((batch) => event.batchIds?.includes(batch.id))
                        .map((batch) => batch.name);
                  const relatedTraineeNames = event.trainee
                    ? [event.trainee.name]
                    : selectedTrainees
                        .filter((trainee) => event.traineeIds?.includes(trainee.id))
                        .map((trainee) => trainee.name);
                  return (
                    <li key={event.id} className="rounded-xl bg-slate-50 px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${COLOR[CALENDAR_TYPE_COLOR[event.type]]}`} />
                        <p className="text-sm font-medium text-slate-900">{event.title}</p>
                      </div>
                      <p className="mt-1 pl-4 text-xs text-slate-500">
                        {CALENDAR_TYPE_LABEL[event.type]}
                        {event.program.title ? ` · ${event.program.title}` : ""}
                        {relatedBatchNames.length ? ` · ${relatedBatchNames.join(", ")}` : ""}
                        {relatedTraineeNames.length ? ` · ${relatedTraineeNames.join(", ")}` : ""}
                        {" · "}
                        {eventTimeLabel(eventDate(event))}
                      </p>
                      {event.description ? (
                        <p className="mt-2 pl-4 text-xs leading-5 text-slate-600">{event.description}</p>
                      ) : null}
                    </li>
                  );
                })
              )}
            </ul>
          </>
        ) : (
          <>
            <h2 className="shrink-0 text-base font-semibold text-slate-900">This month</h2>
            <ul className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
              {monthEvents.length === 0 ? (
                <li className="text-sm text-slate-500">
                  The calendar fills from batch dates, exams, holidays, and activities you add — it is not limited to
                  scheduled courses.
                </li>
              ) : (
                monthEvents.map((event) => (
                  <li key={event.id} className="rounded-xl bg-slate-50 px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${COLOR[CALENDAR_TYPE_COLOR[event.type]]}`} />
                      <p className="text-sm font-medium text-slate-900">{event.title}</p>
                    </div>
                    <p className="mt-1 pl-4 text-xs text-slate-500">
                      {CALENDAR_TYPE_LABEL[event.type]} · {event.program.title} ·{" "}
                      {eventDate(event).toLocaleDateString(undefined, {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                      {isDateOnlyInstant(event.startsAt)
                        ? ""
                        : ` · ${formatScheduleTime(event.startsAt)}`}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
