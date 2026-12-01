"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarClock,
  Check,
  ChevronRight,
  Download,
  LogOut,
  MoreHorizontal,
  RotateCcw,
  BookOpen,
  Send,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  UserX,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { AdminSwotDrawer } from "@/components/swot/admin-swot-drawer";
import { SwotDrawer } from "@/components/swot/swot-drawer";
import { relativeSwotTime } from "@/components/swot/swot-grid";
import { Dialog } from "@/components/ui/dialog";
import { ResultDialog } from "@/components/ui/result-dialog";
import { ReassignHandoverDialog, RevokeHandoverDialog } from "@/features/batch-tracker/handover-manage-dialogs";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  getBatchTrackerDetail,
  reinstateEnrollment,
  undoHandover,
  updateTrackedBatch,
  type TrackerRole,
} from "@/lib/api/batch-tracker";
import { getBatchSwotStatus } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import { EnrollTraineesDialog } from "@/features/trainer/enroll-trainees-dialog";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { TrackerBatch, TrackerDetail, TrackerTrainee } from "@/types/batch-tracker";
import { BatchStatusBadge, LateTag, LobChip, TraineeStageBadge } from "./badges";
import { DeleteBatchDialog } from "./delete-batch-dialog";
import { EditBatchCoursesDialog } from "./edit-batch-courses-dialog";
import { EditBatchTeamDialog } from "./edit-batch-team-dialog";
import { GLOSSARY, STAGE_META, batchTitle, copyPlainTable, formatDay, formatPct, isExited } from "./format";
import { ExitDialog, HandoverDialog, JoinedDateDialog, RemoveEnrollmentDialog } from "./trainee-actions";

type Filter =
  | "all"
  | "inTraining"
  | "hrAttrition"
  | "day7"
  | "trainingAttrition"
  | "appeared"
  | "certified"
  | "handedOver"
  | "exited"
  | "late";

const FILTERS: Record<Filter, { label: string; match: (row: TrackerTrainee) => boolean }> = {
  all: { label: "All", match: () => true },
  inTraining: { label: "In training", match: (row) => row.stage === "IN_TRAINING" || row.stage === "EXAM_PENDING" },
  hrAttrition: { label: "HR attrition", match: (row) => row.attrition === "HR" || row.attrition === "EARLY" },
  day7: { label: "Day 7 HC", match: (row) => row.attrition !== "HR" && row.attrition !== "EARLY" },
  trainingAttrition: { label: "Training attrition", match: (row) => row.attrition === "TRAINING" },
  appeared: { label: "Appeared", match: (row) => row.appeared },
  certified: { label: "Certified", match: (row) => row.certified },
  handedOver: { label: "Handed over", match: (row) => row.stage === "HANDED_OVER" },
  exited: { label: "Exited", match: (row) => isExited(row) },
  late: { label: "Joined late", match: (row) => row.joinedLate },
};

const CHIPS: Filter[] = ["all", "inTraining", "certified", "exited", "late"];

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

function Timeline({ batch }: { batch: TrackerBatch }) {
  const marks = [
    { day: 3, label: "Joining closes", date: batch.milestones.joinWindowCloses },
    { day: 7, label: "HC locked", date: batch.milestones.headcountLocks },
    { day: 15, label: "Evaluation", date: batch.milestones.evaluation },
    { day: 25, label: "Final exam", date: batch.milestones.exam },
  ];
  const progress = (batch.trainingDay / batch.totalDays) * 100;
  return (
    <div className={`${cardClass} px-5 pt-5 pb-4`}>
      <div className="relative h-1.5 rounded-full bg-slate-100">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet-500 to-indigo-500"
          style={{ width: `${progress}%` }}
        />
        {marks.map((mark) => {
          const reached = batch.trainingDay >= mark.day;
          return (
            <span
              key={mark.day}
              className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${
                reached ? "bg-violet-600" : "bg-slate-300"
              }`}
              style={{ left: `${(mark.day / batch.totalDays) * 100}%` }}
              aria-hidden
            />
          );
        })}
      </div>
      <ol className="relative mt-3 h-9 text-xs">
        {marks.map((mark) => (
          <li
            key={mark.day}
            className={`absolute -translate-x-1/2 text-center whitespace-nowrap ${mark.day === 25 ? "-translate-x-full text-right" : ""}`}
            style={{ left: `${(mark.day / batch.totalDays) * 100}%` }}
          >
            <span className="block font-medium text-slate-700">
              Day {mark.day} · {formatDay(mark.date)}
            </span>
            <span className="block text-slate-400">{mark.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function FunnelStrip({
  batch,
  active,
  onSelect,
}: {
  batch: TrackerBatch;
  active: Filter;
  onSelect: (filter: Filter) => void;
}) {
  const funnel = batch.funnel;
  const exitsBefore7 = funnel.hrAttrition + funnel.earlyExits;
  const steps: Array<{ filter: Filter; label: string; value: string; detail?: string; hint: string; loss?: boolean }> = [
    { filter: "all", label: "Received", value: String(funnel.actualHc), detail: funnel.joinedLate ? `${funnel.joinedLate} late` : undefined, hint: GLOSSARY.actualHc },
    {
      filter: "hrAttrition",
      label: "HR attrition",
      value: exitsBefore7 ? `−${exitsBefore7}` : "0",
      detail: funnel.earlyExits ? `${funnel.earlyExits} after day 3` : undefined,
      hint: GLOSSARY.hrAttrition,
      loss: true,
    },
    {
      filter: "day7",
      label: "Day 7 HC",
      value: String(funnel.day7Hc),
      detail: funnel.day7Locked ? undefined : "Not locked yet",
      hint: GLOSSARY.day7Hc,
    },
    {
      filter: "trainingAttrition",
      label: "Training attrition",
      value: funnel.trainingAttrition ? `−${funnel.trainingAttrition}` : "0",
      hint: GLOSSARY.trainingAttrition,
      loss: true,
    },
    { filter: "appeared", label: "Appeared", value: String(funnel.appeared), hint: GLOSSARY.appeared },
    {
      filter: "certified",
      label: "Certified",
      value: String(funnel.certified),
      detail: formatPct(funnel.certifiedPct),
      hint: GLOSSARY.certified,
    },
    {
      filter: "handedOver",
      label: "Handed over",
      value: String(funnel.handover),
      detail: funnel.handoverPending ? `${funnel.handoverPending} pending` : undefined,
      hint: GLOSSARY.handover,
    },
  ];
  return (
    <section className={`${cardClass} overflow-x-auto`} aria-label="Batch funnel">
      <ol className="flex min-w-max items-stretch">
        {steps.map((step, index) => {
          const selected = active === step.filter;
          return (
            <li key={step.filter} className="flex items-center">
              {index > 0 ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden /> : null}
              <button
                type="button"
                title={step.hint}
                aria-pressed={selected}
                onClick={() => onSelect(selected ? "all" : step.filter)}
                className={`m-1.5 rounded-xl px-4 py-3 text-left transition duration-150 ${
                  selected ? "bg-violet-50 ring-1 ring-violet-200" : "hover:bg-slate-50"
                }`}
              >
                <span className="block text-xs text-slate-500">{step.label}</span>
                <span
                  className={`mt-1 block text-xl font-semibold tabular-nums ${
                    step.loss && step.value !== "0" ? "text-rose-600" : "text-slate-900"
                  }`}
                >
                  {step.value}
                </span>
                <span className="block h-4 text-xs text-slate-400 tabular-nums">{step.detail ?? ""}</span>
              </button>
            </li>
          );
        })}
        <li className="ml-auto flex items-center border-l border-slate-100 px-5">
          <div title={GLOSSARY.throughput}>
            <span className="block text-xs text-slate-500">Throughput</span>
            <span className="mt-1 block text-xl font-semibold text-violet-700 tabular-nums">
              {formatPct(funnel.throughputPct)}
            </span>
            <span className="block h-4 text-xs text-slate-400">Certified ÷ Day 7</span>
          </div>
        </li>
      </ol>
    </section>
  );
}

type MenuAction = {
  label: string;
  hint?: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
};

const MENU_GAP = 6;
const VIEWPORT_MARGIN = 8;

function RowMenu({ actions, label }: { actions: MenuAction[]; label: string }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !button || !menu) {
      return;
    }
    function place() {
      if (!button || !menu) {
        return;
      }
      const anchor = button.getBoundingClientRect();
      const { width, height } = menu.getBoundingClientRect();
      const roomBelow = window.innerHeight - anchor.bottom;
      const openUp = roomBelow < height + MENU_GAP + VIEWPORT_MARGIN && anchor.top > roomBelow;
      const top = openUp ? anchor.top - height - MENU_GAP : anchor.bottom + MENU_GAP;
      const left = Math.min(
        Math.max(VIEWPORT_MARGIN, anchor.right - width),
        window.innerWidth - width - VIEWPORT_MARGIN,
      );
      menu.style.top = `${Math.max(VIEWPORT_MARGIN, top)}px`;
      menu.style.left = `${left}px`;
      menu.style.transformOrigin = openUp ? "bottom right" : "top right";
      menu.style.visibility = "visible";
    }
    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();

    function close() {
      setOpen(false);
    }
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (!menu?.contains(target) && !button?.contains(target)) {
        close();
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        button?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
      }
      event.preventDefault();
      const items = Array.from(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? current + 1 : current - 1;
      items[(next + items.length) % items.length]?.focus();
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  if (actions.length === 0) {
    return null;
  }

  const safe = actions.filter((action) => !action.danger);
  const danger = actions.filter((action) => action.danger);

  function item(action: MenuAction) {
    const Icon = action.icon;
    return (
      <button
        key={action.label}
        type="button"
        role="menuitem"
        onClick={() => {
          setOpen(false);
          action.onSelect();
        }}
        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition duration-150 ${
          action.danger
            ? "text-rose-300 hover:bg-rose-500/15 focus-visible:bg-rose-500/15"
            : "text-slate-100 hover:bg-white/10 focus-visible:bg-white/10"
        }`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${action.danger ? "text-rose-300" : "text-slate-300"}`} />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{action.label}</span>
          {action.hint ? (
            <span className={`block text-xs ${action.danger ? "text-rose-200/80" : "text-slate-300"}`}>{action.hint}</span>
          ) : null}
        </span>
      </button>
    );
  }

  return (
    <div onClick={(event) => event.stopPropagation()}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${label}`}
        onClick={() => setOpen((value) => !value)}
        className={`rounded-lg p-1.5 transition duration-150 hover:bg-slate-900 hover:text-white ${
          open ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-800"
        }`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${label}`}
              style={{ position: "fixed", top: 0, left: 0, visibility: "hidden" }}
              className="z-50 w-64 rounded-xl bg-slate-950 p-1.5 text-slate-100 shadow-xl ring-1 ring-white/10"
              onClick={(event) => event.stopPropagation()}
            >
              {safe.map(item)}
              {safe.length > 0 && danger.length > 0 ? <div className="my-1 h-px bg-white/15" role="separator" /> : null}
              {danger.map(item)}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function JourneyStep({ done, title, detail }: { done: boolean; title: string; detail?: string }) {
  return (
    <li className="relative pb-5 pl-6 last:pb-0">
      <span
        className={`absolute top-1 left-0 h-2.5 w-2.5 rounded-full ${done ? "bg-violet-600" : "bg-slate-200"}`}
        aria-hidden
      />
      <p className={`text-sm font-medium ${done ? "text-slate-900" : "text-slate-400"}`}>{title}</p>
      {detail ? <p className="text-xs text-slate-500">{detail}</p> : null}
    </li>
  );
}

function TraineeJourney({ row, batch }: { row: TrackerTrainee; batch: TrackerBatch }) {
  const exited = isExited(row);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <TraineeStageBadge stage={row.stage} />
        {row.joinedLate ? <LateTag /> : null}
      </div>
      <p className="text-sm text-slate-600">{STAGE_META[row.stage].hint}</p>
      <ol className="border-l border-slate-100 pl-0">
        <JourneyStep done title="Joined" detail={`${formatDay(row.joinedAt, true)} · Day ${row.joinDay} of the batch`} />
        {exited ? (
          <JourneyStep
            done
            title={row.stage === "TERMINATED" ? "Terminated" : row.stage === "HR_ATTRITION" ? "Left (HR attrition)" : "Left"}
            detail={[
              row.exitedAt ? `${formatDay(row.exitedAt, true)}${row.exitDay ? ` · Day ${row.exitDay}` : ""}` : null,
              row.exitReason || null,
              row.exitedBy ? `Recorded by ${row.exitedBy.name}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        ) : (
          <>
            <JourneyStep
              done={batch.funnel.day7Locked}
              title="Counted in Day 7 HC"
              detail={formatDay(batch.milestones.headcountLocks, true)}
            />
            <JourneyStep
              done={(row.averageProgress ?? row.progress) >= 100}
              title="Training"
              detail={`${Math.round(row.averageProgress ?? row.progress)}% complete${
                row.courses && row.courses.length > 1 ? " average across courses" : ""
              }`}
            />
            <JourneyStep
              done={row.appeared}
              title="Final exam"
              detail={
                row.exam
                  ? row.exam.needsReview
                    ? "Waiting for grading"
                    : `${row.exam.score ?? "–"}% · ${row.exam.passed ? "Passed" : "Not passed"}`
                  : formatDay(batch.milestones.exam, true)
              }
            />
            <JourneyStep
              done={row.certified}
              title="Certified"
              detail={row.certificate ? `${row.certificate.certificateId} · ${formatDay(row.certificate.issuedAt.slice(0, 10), true)}` : row.certified ? "Certificate issues when the trainee opens it" : undefined}
            />
            <JourneyStep
              done={Boolean(row.handedOverAt)}
              title="Handed over"
              detail={row.handedOverAt ? `${row.team?.name ?? "Team"} · ${formatDay(row.handedOverAt, true)}` : undefined}
            />
          </>
        )}
      </ol>
      {row.courses && row.courses.length > 1 ? (
        <div className="rounded-xl bg-slate-50 px-3 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Courses</p>
          <ul className="mt-2 space-y-2">
            {row.courses.map((course) => (
              <li key={course.programId} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-800">{course.title}</span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  {Math.round(course.progress)}%
                  {course.exam?.score != null ? ` · exam ${course.exam.score}%` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-slate-400">{row.trainee.email}</p>
    </div>
  );
}

function startVerb(batch: { startDate: string | null; status: string }): string {
  if (!batch.startDate || batch.status === "UPCOMING") {
    return "Starts";
  }
  const start = new Date(`${batch.startDate.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return start.getTime() > today.getTime() ? "Starts" : "Started";
}

export function BatchTrackerDetail({
  role,
  batchId,
  onLoaded,
}: {
  role: TrackerRole;
  batchId: string;
  onLoaded?: (title: string) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<TrackerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [viewing, setViewing] = useState<TrackerTrainee | null>(null);
  const [exitTarget, setExitTarget] = useState<{ row: TrackerTrainee; type: "LEFT" | "TERMINATED" } | null>(null);
  const [joinedTarget, setJoinedTarget] = useState<TrackerTrainee | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ enrollmentId: string; name: string } | null>(null);
  const [handover, setHandover] = useState<{ key: number; preselected: string[] } | null>(null);
  const [teamLeadNotice, setTeamLeadNotice] = useState<string | null>(null);
  const [manageHandover, setManageHandover] = useState<{ action: "revoke" | "reassign"; row: TrackerTrainee } | null>(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [coursesOpen, setCoursesOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);
  const [swotStatus, setSwotStatus] = useState<Record<string, { hasSwot: boolean; lastUpdatedAt: string | null }>>({});
  const [swotTrainee, setSwotTrainee] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    const payload = await getBatchTrackerDetail(role, batchId);
    setData(payload);
    setError(null);
    onLoaded?.(payload.batch.name);
  }, [batchId, onLoaded, role]);

  useEffect(() => {
    let cancelled = false;
    getBatchTrackerDetail(role, batchId)
      .then((payload) => {
        if (!cancelled) {
          setData(payload);
          setError(null);
          onLoaded?.(payload.batch.name);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(errorText(err, "Unable to load this batch."));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, onLoaded, role]);

  useEffect(() => {
    let cancelled = false;
    getBatchSwotStatus(batchId, role)
      .then((payload) => {
        if (cancelled) {
          return;
        }
        const next: Record<string, { hasSwot: boolean; lastUpdatedAt: string | null }> = {};
        for (const row of payload.trainees) {
          next[row.traineeId] = { hasSwot: row.hasSwot, lastUpdatedAt: row.lastUpdatedAt };
        }
        setSwotStatus(next);
      })
      .catch(() => {
        if (!cancelled) {
          setSwotStatus({});
        }
      });
    return () => {
      cancelled = true;
    };
  }, [batchId, role]);

  const refresh = useCallback(
    async (message?: string) => {
      try {
        await load();
        setNotice(message ?? null);
      } catch (err: unknown) {
        setError(errorText(err, "Unable to refresh."));
      }
    },
    [load],
  );

  const courseOptions = useMemo(() => {
    if (!data) {
      return [] as Array<{ id: string; title: string }>;
    }
    const fromBatch = data.batch.courses?.length ? data.batch.courses : [data.batch.program];
    const fromTrainees = data.trainees.flatMap((row) => row.courses ?? []);
    const merged = new Map<string, string>();
    for (const course of fromBatch) {
      merged.set(course.id, course.title);
    }
    for (const course of fromTrainees) {
      merged.set(course.programId, course.title);
    }
    return [...merged.entries()].map(([id, title]) => ({ id, title }));
  }, [data]);

  const activeCourseId = courseFilter === "all" ? "all" : courseOptions.some((c) => c.id === courseFilter) ? courseFilter : (courseOptions[0]?.id ?? "all");

  const rows = useMemo(() => (data ? data.trainees.filter(FILTERS[filter].match) : []), [data, filter]);
  const handoverCandidates = useMemo(
    () =>
      data
        ? data.trainees.filter((row) => !isExited(row) && !row.handedOverAt && row.certified)
        : [],
    [data],
  );
  const handoverDisabledReason =
    handoverCandidates.length > 0
      ? null
      : "Hand over opens after a trainee is certified. None are certified yet.";

  function progressFor(row: TrackerTrainee): number {
    if (activeCourseId === "all") {
      return row.averageProgress ?? row.progress;
    }
    return row.courses?.find((course) => course.programId === activeCourseId)?.progress ?? row.progress;
  }

  function examFor(row: TrackerTrainee) {
    if (activeCourseId === "all") {
      return row.exam;
    }
    return row.courses?.find((course) => course.programId === activeCourseId)?.exam ?? null;
  }


  async function runAction(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh(message);
    } catch (err: unknown) {
      setError(errorText(err, "Unable to save."));
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) {
    return <ErrorState message={error} />;
  }
  if (!data) {
    return <LoadingState label="Loading batch…" />;
  }

  const { batch, today } = data;
  const evaluationSoon =
    batch.status === "ONGOING" && batch.trainingDay >= 12 && batch.trainingDay < 15 && batch.milestones.evaluation;
  const trainingOver = batch.status === "ONGOING" && batch.trainingDay >= batch.totalDays;

  function actionsFor(row: TrackerTrainee): MenuAction[] {
    if (isExited(row)) {
      return [
        {
          label: "Reinstate",
          hint: "Bring them back into this batch",
          icon: RotateCcw,
          onSelect: () =>
            void runAction(() => reinstateEnrollment(role, row.enrollmentId), `${row.trainee.name} is back in the batch.`),
        },
      ];
    }
    const actions: MenuAction[] = [
      { label: "Change joining date", icon: CalendarClock, onSelect: () => setJoinedTarget(row) },
    ];
    if (role === "admin" && user?.role === "SUPER_ADMIN" && row.teamLeadHandover) {
        actions.push(
          {
            label: "Reassign Team Lead",
            hint: `Currently with ${row.teamLeadHandover.teamLeadName}`,
            icon: Users,
            onSelect: () => setManageHandover({ action: "reassign", row }),
          },
          {
            label: "Revoke Team Lead handover",
            hint: "Remove this trainee from the Team Lead",
            icon: Undo2,
            onSelect: () => setManageHandover({ action: "revoke", row }),
            danger: true,
          },
        );
    }
    if (!row.handedOverAt && row.certified) {
      actions.push({
        label: "Hand over",
        hint: "Send them to a team. That team's Team Lead can view them.",
        icon: Send,
        onSelect: () => setHandover({ key: Date.now(), preselected: [row.enrollmentId] }),
      });
    }
    if (row.handedOverAt) {
      actions.push({
        label: "Undo handover",
        icon: Undo2,
        onSelect: () =>
          void runAction(() => undoHandover(role, row.enrollmentId), `Handover undone for ${row.trainee.name}.`),
      });
    }
    actions.push(
      {
        label: "Mark as left",
        hint: "Resigned or stopped attending",
        icon: LogOut,
        onSelect: () => setExitTarget({ row, type: "LEFT" }),
        danger: true,
      },
      {
        label: "Terminate",
        hint: "Removed from training",
        icon: UserX,
        onSelect: () => setExitTarget({ row, type: "TERMINATED" }),
        danger: true,
      },
    );
    if (row.canRemove) {
      actions.push({
        label: "Remove from batch",
        hint: "Enrolled by mistake · no attrition",
        icon: Trash2,
        onSelect: () => setRemoveTarget({ enrollmentId: row.enrollmentId, name: row.trainee.name }),
        danger: true,
      });
    }
    return actions;
  }

  function exportTrainees() {
    void copyPlainTable(
      ["Name", "Email", "Batch", "Sales Trainer", "Support Trainer", "Joined", "Status", "Progress %", "Final Exam", "Certified", "Team", "Handed Over", "Exit Date", "Exit Reason"],
      data!.trainees.map((row) => [
        row.trainee.name,
        row.trainee.email,
        batchTitle(batch),
        batch.salesTrainer?.name ?? "",
        batch.supportTrainer?.name ?? "",
        row.joinedAt ?? "",
        STAGE_META[row.stage].label,
        Math.round(row.progress),
        row.exam?.score ?? "",
        row.certified ? "Yes" : "No",
        row.team?.name ?? "",
        row.handedOverAt ?? "",
        row.exitedAt ?? "",
        row.exitReason,
      ]),
    ).then((ok) => {
      if (!ok) return;
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 1600);
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">{batch.name}</h2>
            <LobChip value={batch.lineOfBusiness} />
            <BatchStatusBadge status={batch.status} />
          </div>
          {batch.code ? (
            <p className="mt-1 font-mono text-sm font-medium tracking-wide text-violet-700">{batch.code}</p>
          ) : null}
          <p className="mt-1 text-sm text-slate-500">
            {[
              (batch.courses?.length ? batch.courses.map((course) => course.title).join(" · ") : batch.program.title),
              batch.salesTrainer ? `${batch.salesTrainer.name} (Lead)` : null,
              ...(batch.collaborators?.length
                ? batch.collaborators.map((row) => `${row.name} (Co-trainer)`)
                : batch.supportTrainer
                  ? [`${batch.supportTrainer.name} (Co-trainer)`]
                  : []),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
            {batch.startDate ? `${startVerb(batch)} ${formatDay(batch.startDate, true)}` : "No start date"}
            {batch.targetCompletionDate ? ` · Target ${formatDay(batch.targetCompletionDate, true)}` : ""}
            {batch.actualCompletionDate
              ? ` · Completed ${formatDay(batch.actualCompletionDate, true)}`
              : batch.status === "ONGOING"
                ? ` · Day ${batch.trainingDay} of ${batch.totalDays}`
                : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {role === "trainer" && data.canManage ? (
            <>
              {data.canEditTeam ? (
                <button type="button" className={secondaryButtonClass} onClick={() => setTeamOpen(true)}>
                  <Users className="h-4 w-4" />
                  Edit team
                </button>
              ) : null}
              <button type="button" className={secondaryButtonClass} onClick={() => setCoursesOpen(true)}>
                <BookOpen className="h-4 w-4" />
                Edit courses
              </button>
              <Link href={`/trainer/given-assignments/new?batchId=${batch.id}`} className={secondaryButtonClass}>
                Give assignment
              </Link>
              <button type="button" className={secondaryButtonClass} onClick={() => setEnrollOpen(true)}>
                <UserPlus className="h-4 w-4" />
                Enroll trainees
              </button>
            </>
          ) : null}
          <button type="button" className={secondaryButtonClass} onClick={exportTrainees}>
            <Download className="h-4 w-4" />
            {copiedExport ? "Copied" : "Export"}
          </button>
          {batch.actualCompletionDate ? (
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => updateTrackedBatch(role, batch.id, { actualCompletionDate: null }),
                  "Batch reopened.",
                )
              }
            >
              Reopen
            </button>
          ) : batch.status === "ONGOING" ? (
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => updateTrackedBatch(role, batch.id, { actualCompletionDate: today }),
                  "Batch marked as completed.",
                )
              }
            >
              Mark completed
            </button>
          ) : null}
          {data.canManage ? (
            <span title={handoverDisabledReason ?? undefined} className={handoverDisabledReason ? "inline-flex" : undefined}>
              <button
                type="button"
                className={primaryButtonClass}
                disabled={handoverCandidates.length === 0}
                onClick={() =>
                  setHandover({ key: Date.now(), preselected: handoverCandidates.map((row) => row.enrollmentId) })
                }
              >
                Hand over{handoverCandidates.length > 0 ? ` (${handoverCandidates.length})` : ""}
              </button>
            </span>
          ) : null}
          {role === "trainer" && data.canManage ? (
            <button
              type="button"
              className={`${secondaryButtonClass} border-rose-200 text-rose-700 hover:border-rose-300 hover:bg-rose-50`}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          ) : null}
        </div>
      </header>

      <section className={`${cardClass} px-5 py-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Courses in this batch</h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Trainees take these courses in this order. Select a course to see its progress and exams below.
            </p>
          </div>
          {role === "trainer" && data.canManage ? (
            <button type="button" className={secondaryButtonClass} onClick={() => setCoursesOpen(true)}>
              Change order
            </button>
          ) : null}
        </div>
        {courseOptions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No courses assigned yet.</p>
        ) : (
          <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {courseOptions.length > 1 ? (
              <li>
                <button
                  type="button"
                  aria-pressed={activeCourseId === "all"}
                  onClick={() => setCourseFilter("all")}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    activeCourseId === "all"
                      ? "bg-violet-50 ring-1 ring-violet-200"
                      : "bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-violet-800 ring-1 ring-slate-200">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">All courses</span>
                    <span className="text-[11px] font-medium text-slate-400">Average across the batch</span>
                  </span>
                </button>
              </li>
            ) : null}
            {courseOptions.map((course, index) => {
              const active = activeCourseId === course.id;
              const label = batch.courses?.find((row) => row.id === course.id)?.label;
              return (
                <li key={course.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCourseFilter(course.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      active ? "bg-violet-50 ring-1 ring-violet-200" : "bg-slate-50 hover:bg-slate-100"
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-xs font-semibold text-violet-800 ring-1 ring-slate-200">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">{course.title}</span>
                      <span className="text-[11px] font-medium text-slate-400">
                        {label ?? (index === 0 ? "First" : `Course ${index + 1}`)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {!data.canManage ? (
        <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
          You can view this batch. Only its assigned trainers can mark trainees as left, terminate, reinstate or hand
          them over.
        </p>
      ) : null}

      {batch.startDate ? <Timeline batch={batch} /> : null}

      {evaluationSoon ? (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Day-15 evaluation is on {formatDay(batch.milestones.evaluation)}. Review{" "}
          {batch.funnel.inTraining + batch.funnel.examPending} trainees in training.
        </p>
      ) : null}
      {trainingOver ? (
        <p className="rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-800">
          All 25 training days are done. Mark the batch completed once the final exam is over.
        </p>
      ) : null}
      {notice ? <p className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{notice}</p> : null}
      {error ? <ErrorState message={error} /> : null}

      <FunnelStrip batch={batch} active={filter} onSelect={setFilter} />

      <section className={`${cardClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          {CHIPS.map((chip) => {
            const count = data.trainees.filter(FILTERS[chip].match).length;
            const active = filter === chip;
            return (
              <button
                key={chip}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(chip)}
                className={`rounded-full px-3 py-1 text-sm transition duration-150 ${
                  active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {FILTERS[chip].label} <span className="tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
          {!CHIPS.includes(filter) ? (
            <span className="rounded-full bg-violet-50 px-3 py-1 text-sm text-violet-700">
              {FILTERS[filter].label} <span className="tabular-nums opacity-70">{rows.length}</span>
            </span>
          ) : null}
        </div>

        {data.trainees.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No trainees in this batch yet"
              description="Enroll trainees from the program's Trainees page. Their joining date starts the count."
            />
          </div>
        ) : rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Nobody in this group.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-left text-xs text-slate-800">
                  <th scope="col" className="px-5 py-2.5 font-semibold">Name</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Joined</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Progress</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Final exam</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Team</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">SWOT</th>
                  <th scope="col" className="px-3 py-2.5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row) => {
                  const exited = isExited(row);
                  const progress = progressFor(row);
                  const exam = examFor(row);
                  return (
                    <tr
                      key={row.enrollmentId}
                      className="cursor-pointer transition duration-150 hover:bg-slate-100"
                      onClick={() =>
                        router.push(
                          role === "trainer"
                            ? `/trainer/trainees/${row.trainee.id}?batchId=${batch.id}`
                            : `/admin/trainees/${row.trainee.id}`,
                        )
                      }
                    >
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-950">{row.trainee.name}</span>
                          {row.joinedLate ? <LateTag /> : null}
                        </div>
                        {exited && (row.exitedAt || row.exitReason) ? (
                          <p className="mt-0.5 text-xs font-medium text-slate-700">
                            {[row.exitedAt ? `Left ${formatDay(row.exitedAt)}` : null, row.exitReason || null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-800 tabular-nums">
                        {formatDay(row.joinedAt)}
                        <span className="text-slate-600"> · Day {row.joinDay}</span>
                      </td>
                      <td className="px-3 py-3">
                        <TraineeStageBadge stage={row.stage} />
                      </td>
                      <td className="px-3 py-3">
                        {exited ? (
                          <span className="font-medium text-slate-600 tabular-nums">{Math.round(progress)}%</span>
                        ) : (
                          <div className="flex w-32 items-center gap-2">
                            <div className="flex-1">
                              <ProgressBar value={progress} />
                            </div>
                            <span className="w-9 text-right text-xs font-semibold text-slate-800 tabular-nums">
                              {Math.round(progress)}%
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap font-medium text-slate-800 tabular-nums">
                        {exam ? (exam.needsReview ? "Grading" : `${exam.score ?? "–"}%`) : "–"}
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-800">{row.team?.name ?? "–"}</td>
                      <td className="px-3 py-3">
                        {(() => {
                          const status = swotStatus[row.trainee.id];
                          const filled = Boolean(status?.hasSwot);
                          const tip = filled && status?.lastUpdatedAt
                            ? `SWOT updated ${relativeSwotTime(status.lastUpdatedAt)}`
                            : "No SWOT yet";
                          return (
                            <button
                              type="button"
                              title={tip}
                              aria-label={tip}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSwotTrainee({ id: row.trainee.id, name: row.trainee.name });
                              }}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition ${
                                filled
                                  ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-200"
                                  : "bg-slate-100 text-slate-400 ring-1 ring-slate-200 hover:bg-slate-200"
                              }`}
                            >
                              {filled ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <span className="text-sm font-semibold">–</span>}
                            </button>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {data.canManage ? <RowMenu actions={actionsFor(row)} label={row.trainee.name} /> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {role === "trainer" ? (
      <SwotDrawer
        traineeId={swotTrainee?.id ?? null}
        traineeName={swotTrainee?.name}
        batchId={batch.id}
        onClose={() => setSwotTrainee(null)}
        onSaved={() => {
          void getBatchSwotStatus(batchId, role).then((payload) => {
            const next: Record<string, { hasSwot: boolean; lastUpdatedAt: string | null }> = {};
            for (const row of payload.trainees) {
              next[row.traineeId] = { hasSwot: row.hasSwot, lastUpdatedAt: row.lastUpdatedAt };
            }
            setSwotStatus(next);
          });
        }}
      />
      ) : (
        <AdminSwotDrawer
          traineeId={swotTrainee?.id ?? null}
          traineeName={swotTrainee?.name}
          batchId={batch.id}
          onClose={() => setSwotTrainee(null)}
        />
      )}

      <Dialog open={Boolean(viewing)} title={viewing?.trainee.name ?? ""} onClose={() => setViewing(null)} side>
        {viewing ? <TraineeJourney row={viewing} batch={batch} /> : null}
      </Dialog>

      <ExitDialog
        role={role}
        trainee={exitTarget?.row ?? null}
        type={exitTarget?.type ?? "LEFT"}
        today={today}
        onClose={() => setExitTarget(null)}
        onDone={() => {
          const name = exitTarget?.row.trainee.name ?? "Trainee";
          const terminated = exitTarget?.type === "TERMINATED";
          setExitTarget(null);
          void refresh(terminated ? `${name} was terminated.` : `${name} was marked as left.`);
        }}
      />
      <RemoveEnrollmentDialog
        role={role}
        target={removeTarget}
        onClose={() => setRemoveTarget(null)}
        onDone={() => {
          const name = removeTarget?.name ?? "Trainee";
          setRemoveTarget(null);
          setViewing(null);
          void refresh(`${name} was removed from this batch.`);
        }}
      />
      <JoinedDateDialog
        role={role}
        trainee={joinedTarget}
        today={today}
        onClose={() => setJoinedTarget(null)}
        onDone={() => {
          setJoinedTarget(null);
          void refresh("Joining date updated.");
        }}
      />
      {role === "trainer" && data.canManage ? (
        <>
          {coursesOpen ? (
            <EditBatchCoursesDialog
              key={`${batch.id}-courses`}
              open
              batchId={batch.id}
              primaryProgramId={batch.program.id}
              currentCourseIds={(batch.courses?.length ? batch.courses : [batch.program]).map((course) => course.id)}
              onClose={() => setCoursesOpen(false)}
              onSaved={() => void refresh("Courses updated.")}
            />
          ) : null}
          {teamOpen && data.canEditTeam ? (
            <EditBatchTeamDialog
              key={`${batch.id}-team`}
              open
              batchId={batch.id}
              lead={batch.salesTrainer}
              collaborators={
                batch.collaborators?.length
                  ? batch.collaborators
                  : batch.supportTrainer
                    ? [batch.supportTrainer]
                    : []
              }
              onClose={() => setTeamOpen(false)}
              onSaved={() => void refresh("Team updated.")}
            />
          ) : null}
          <DeleteBatchDialog
            open={deleteOpen}
            batch={batch}
            onClose={() => setDeleteOpen(false)}
            onDeleted={() => {
              setDeleteOpen(false);
              router.push(`/${role}/batch-tracker`);
            }}
          />
          <EnrollTraineesDialog
            open={enrollOpen}
            programId={batch.program.id}
            programTitle={batch.program.title}
            batchId={batch.id}
            batchName={batch.name}
            batchStart={batch.startDate}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => void refresh()}
          />
        </>
      ) : null}
      {handover ? (
        <HandoverDialog
          key={handover.key}
          role={role}
          batchId={batch.id}
          open
          candidates={handoverCandidates}
          preselected={handover.preselected}
          today={today}
          canManageTeams={role === "admin"}
          onClose={() => setHandover(null)}
          onDone={() => {
            setHandover(null);
            void refresh("Handed over.");
          }}
        />
      ) : null}
      {manageHandover?.action === "revoke" && manageHandover.row.teamLeadHandover ? (
        <RevokeHandoverDialog
          handoverId={manageHandover.row.teamLeadHandover.id}
          traineeName={manageHandover.row.trainee.name}
          teamLeadName={manageHandover.row.teamLeadHandover.teamLeadName}
          onClose={() => setManageHandover(null)}
          onDone={(message) => {
            setTeamLeadNotice(message);
            void refresh();
          }}
        />
      ) : null}
      {manageHandover?.action === "reassign" && manageHandover.row.teamLeadHandover ? (
        <ReassignHandoverDialog
          handoverId={manageHandover.row.teamLeadHandover.id}
          traineeName={manageHandover.row.trainee.name}
          teamLeadName={manageHandover.row.teamLeadHandover.teamLeadName}
          onClose={() => setManageHandover(null)}
          onDone={(message) => {
            setTeamLeadNotice(message);
            void refresh();
          }}
        />
      ) : null}
      <ResultDialog
        open={Boolean(teamLeadNotice)}
        tone="success"
        title="Handover complete"
        description={teamLeadNotice ?? ""}
        onPrimary={() => setTeamLeadNotice(null)}
      />
    </div>
  );
}
