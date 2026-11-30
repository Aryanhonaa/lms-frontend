"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Play,
} from "lucide-react";
import { completeTraineeItem } from "@/lib/api/learning";
import { ApiClientError } from "@/lib/api/client";
import { requestCourseReviewCheck } from "@/lib/course-review";
import { isYoutubeShortsUrl, youtubeEmbedSrc, youtubeVideoId } from "@/lib/media/youtube";
import { nextPathItem, traineeContinueHref, traineePathHref, traineeWorkHref, type PathItem } from "@/lib/learning/path";
import {
  continueActionLabel,
  currentDayItems,
  doThisFirst,
  exhaustedQuizContinueCopy,
  flattenLearnPath,
  friendlyLockReason,
  isActionableStatus,
  isDoneStatus,
  isQuizProgressionLock,
  locationLabel,
  lockCopyForItem,
  nextUnlockItem,
  pathItemStatusCopy,
  progressHeadline,
  quizActionLabel,
} from "@/lib/learning/ux";
import { ContentTypeChip, ContentTypeIcon } from "@/components/learning/content-type-chip";
import { FileViewer } from "@/components/files/file-viewer";
import { getAttachmentAccess, getItemFileAccess } from "@/lib/api/files";
import type { AttachmentView } from "@/types/files";
import { LockCard, UnlocksNextCard } from "@/components/learning/lock-card";
import { LearnSidebar } from "@/features/learning/learn-sidebar";
import { traineeCardClass, traineePrimaryCtaClass, traineeSecondaryCtaClass } from "@/lib/ui/trainee";
import type { LearnItem, LearnPathType, LearnView } from "@/types/learning";

function YoutubeEmbed({ title, url, vertical }: { title: string; url: string; vertical?: boolean }) {
  const id = youtubeVideoId(url);
  if (!id) {
    return null;
  }
  return (
    <div
      className={
        vertical
          ? "mx-auto aspect-[9/16] w-full max-w-sm overflow-hidden rounded-2xl bg-black shadow-lg"
          : "aspect-video overflow-hidden rounded-2xl bg-black shadow-lg"
      }
    >
      <iframe
        title={title}
        src={youtubeEmbedSrc(id)}
        className="h-full w-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

function AttachmentList({ attachments, batchId }: { attachments: AttachmentView[]; batchId?: string }) {
  return (
    <div className={`${traineeCardClass} px-5 py-4 md:px-6`}>
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Attachments</p>
      <ul className="mt-3 space-y-4">
        {attachments.map((attachment) => (
          <li key={attachment.id} className="rounded-xl bg-slate-50 px-3 py-3">
            <FileViewer
              key={attachment.id}
              resourceKey={attachment.id}
              loader={() => getAttachmentAccess("trainee", attachment.id, batchId)}
              fileName={attachment.title || attachment.fileName}
              mimeType={attachment.mimeType}
              fileSize={attachment.fileSize}
              title={attachment.title || attachment.fileName}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemBody({ item, batchId }: { item: LearnItem; batchId?: string }) {
  if (item.status === "LOCKED") {
    return null;
  }

  if (item.type === "LESSON") {
    return (
      <div className="space-y-4">
        <article className={`${traineeCardClass} px-5 py-5 text-sm leading-7 text-slate-700 md:px-6`}>
          {item.description ? <p className="whitespace-pre-wrap">{item.description}</p> : <p>Notes for this lesson will show up here.</p>}
        </article>
        {item.attachments?.length ? <AttachmentList attachments={item.attachments} batchId={batchId} /> : null}
      </div>
    );
  }

  // Files stored by the LMS resolve through a short-lived authorized URL.
  if (item.file && (item.type === "VIDEO" || item.type === "REEL" || item.type === "RESOURCE")) {
    return (
      <div className="space-y-4">
        {item.type === "RESOURCE" && item.description ? (
          <p className={`${traineeCardClass} px-5 py-4 text-sm whitespace-pre-wrap text-slate-700 md:px-6`}>{item.description}</p>
        ) : null}
        <FileViewer
          key={`${item.type}-${item.id}`}
          resourceKey={`${item.type}-${item.id}`}
          loader={() => getItemFileAccess("trainee", item.type as "VIDEO" | "RESOURCE" | "REEL", item.id, batchId)}
          fileName={item.file.fileName}
          mimeType={item.file.mimeType}
          fileSize={item.file.fileSize}
          title={item.title}
        />
      </div>
    );
  }

  if (item.type === "VIDEO" && item.url) {
    if (youtubeVideoId(item.url)) {
      return <YoutubeEmbed key={item.url} title={item.title} url={item.url} vertical={isYoutubeShortsUrl(item.url)} />;
    }
    return (
      <video className="w-full overflow-hidden rounded-2xl bg-black shadow-lg" src={item.url} controls>
        <a href={item.url} className="text-sm underline">
          Open video
        </a>
      </video>
    );
  }

  if (item.type === "REEL" && item.url) {
    if (youtubeVideoId(item.url)) {
      return <YoutubeEmbed key={item.url} title={item.title} url={item.url} vertical />;
    }
    return <video className="mx-auto max-h-[70vh] w-full overflow-hidden rounded-2xl bg-black shadow-lg" src={item.url} controls />;
  }

  if (item.type === "RESOURCE") {
    return (
      <div className={`${traineeCardClass} space-y-3 px-5 py-5 text-sm`}>
        {item.description ? <p className="whitespace-pre-wrap text-slate-700">{item.description}</p> : null}
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className={`${traineePrimaryCtaClass} w-fit`}
          >
            Open reading
          </a>
        ) : null}
      </div>
    );
  }

  return <p className="text-sm text-slate-500">This item has no preview yet.</p>;
}

function ActivityCard({
  item,
  programId,
  batchId,
}: {
  item: PathItem;
  programId: string;
  batchId?: string;
}) {
  const done = isDoneStatus(item.status);
  const action =
    item.type === "ASSIGNMENT"
      ? done
        ? "Review assignment"
        : item.status === "IN_PROGRESS"
          ? "Continue assignment"
          : "Start assignment"
      : quizActionLabel(item);

  return (
    <div className={`${traineeCardClass} overflow-hidden`}>
      <div className="bg-gradient-to-br from-white via-white to-violet-50/50 px-5 py-5 md:px-6">
        <ContentTypeChip type={item.type} kind={item.kind} />
        {item.description ? <p className="mt-3 text-sm leading-6 whitespace-pre-wrap text-slate-600">{item.description}</p> : null}
        <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-500">
          {item.dueDate ? <span>Due {new Date(item.dueDate).toLocaleDateString()}</span> : null}
          {item.maxScore ? <span>{item.maxScore} points</span> : null}
        </div>
        <Link href={traineeWorkHref(programId, item, batchId)} className={`${traineePrimaryCtaClass} mt-5`}>
          <Play className="h-4 w-4 fill-current" />
          {action}
        </Link>
        {item.status === "FAILED" && !item.canRetry ? (
          <p className="mt-3 text-sm text-slate-600">
            You have used all available attempts. You can continue with the course. This assessment was not passed.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function dayCounts(items: PathItem[]): { done: number; total: number } {
  return {
    done: items.filter((item) => isDoneStatus(item.status)).length,
    total: items.length,
  };
}

type LearnWorkspaceProps = {
  view: LearnView;
  batchId?: string;
  currentType?: LearnPathType | null;
  currentId?: string | null;
  onViewChange: (view: LearnView) => void;
  toolbar?: ReactNode;
};

export function LearnWorkspace({ view, batchId, currentType, currentId, onViewChange, toolbar }: LearnWorkspaceProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const advanceTimer = useRef<number | null>(null);
  const celebrateTimer = useRef<number | null>(null);

  const path = useMemo(() => flattenLearnPath(view), [view]);
  const current =
    path.find((item) => item.type === currentType && item.id === currentId) ??
    path.find((item) => isActionableStatus(item.status, item.canRetry)) ??
    path.find((item) => isDoneStatus(item.status)) ??
    path[0] ??
    null;
  const next = nextPathItem(path, current) ?? view.nextActivity;
  const unlocks = nextUnlockItem(path, current);
  const firstAction = doThisFirst(path);
  const today = currentDayItems(view, path, current);
  const todayStats = dayCounts(today);
  const contentItem =
    current && current.type !== "QUIZ" && current.type !== "ASSIGNMENT"
      ? view.weeks.flatMap((week) => week.days).flatMap((day) => day.items).find((item) => item.id === current.id && item.type === current.type)
      : null;
  const linkedAssignment =
    current && current.type !== "QUIZ" && current.type !== "ASSIGNMENT"
      ? path.find(
          (item) =>
            item.type === "ASSIGNMENT" && item.linkedItemId === current.id && item.linkedItemType === current.type,
        )
      : null;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current?.id, current?.type]);

  useEffect(() => {
    return () => {
      if (advanceTimer.current !== null) {
        window.clearTimeout(advanceTimer.current);
      }
      if (celebrateTimer.current !== null) {
        window.clearTimeout(celebrateTimer.current);
      }
    };
  }, []);

  function goToNextStep(from: PathItem, nextView: LearnView) {
    const following = nextPathItem(flattenLearnPath(nextView), from) ?? nextView.nextActivity;
    if (!following) {
      return;
    }
    const href = traineeContinueHref(view.program.id, following, batchId);
    if (following.type === "QUIZ" || following.type === "ASSIGNMENT") {
      advanceTimer.current = window.setTimeout(() => {
        router.push(href);
      }, 450);
      return;
    }
    router.replace(href);
  }

  async function complete() {
    if (!current || current.type === "QUIZ" || current.type === "ASSIGNMENT") {
      setError("This item is finished from its own page, not with Mark complete.");
      return;
    }
    if (current.status === "LOCKED") {
      setError(lockCopyForItem(current, path) || "This lesson is still locked.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const nextView = await completeTraineeItem(current.type, current.id, batchId);
      onViewChange(nextView);
      requestCourseReviewCheck();
      setToast("Marked complete");
      window.setTimeout(() => setToast(null), 2200);
      setCelebrate(true);
      if (celebrateTimer.current !== null) {
        window.clearTimeout(celebrateTimer.current);
      }
      celebrateTimer.current = window.setTimeout(() => setCelebrate(false), 1200);
      goToNextStep(current, nextView);
    } catch (err: unknown) {
      const message = err instanceof ApiClientError ? err.message : "Unable to save completion";
      setError(message);
      setToast(null);
    } finally {
      setPending(false);
    }
  }

  const currentStatus = current ? pathItemStatusCopy(current, true) : null;
  const lockMessage = current ? lockCopyForItem(current, path) : "";
  const exhaustedGate = Boolean(
    current &&
      current.status === "LOCKED" &&
      isQuizProgressionLock(current.reason) &&
      lockMessage === exhaustedQuizContinueCopy(),
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[#f6f7fb] md:flex-row">
      {toast ? (
        <div role="status" className="fixed right-4 bottom-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
          {toast}
        </div>
      ) : null}
      {celebrate ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-start justify-center pt-24">
          <div className="lms-check-pop flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20">
            <Check className="h-4 w-4" strokeWidth={3} />
            Completed
          </div>
        </div>
      ) : null}

      <div className="border-b border-slate-200/80 bg-white px-4 py-3 md:hidden">
        <button type="button" className={traineeSecondaryCtaClass} onClick={() => setSidebarOpen((open) => !open)}>
          {sidebarOpen ? "Hide course" : "Course roadmap"}
        </button>
      </div>

      <LearnSidebar
        view={view}
        path={path}
        current={current}
        batchId={batchId}
        sidebarOpen={sidebarOpen}
        toolbar={toolbar}
        onNavigate={() => setSidebarOpen(false)}
        activeRef={(node) => {
          activeRef.current = node;
        }}
      />

      <section className="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-7">
        {current ? (
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="lms-fade-up">
              <p className="text-sm font-semibold text-slate-900">{view.program.title}</p>
              <p className="mt-1 text-sm text-slate-500">{locationLabel(current.weekTitle, current.dayTitle)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ContentTypeChip type={current.type} kind={current.kind} />
                {currentStatus ? (
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${currentStatus.className}`}>
                    {currentStatus.label}
                  </span>
                ) : null}
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 md:text-[1.75rem]">{current.title}</h2>
              {todayStats.total > 0 ? (
                <p className="mt-2 text-sm font-medium text-slate-600">
                  {progressHeadline(todayStats.done, todayStats.total, todayStats.total ? (todayStats.done / todayStats.total) * 100 : 0)}
                  <span className="font-normal text-slate-400"> · this day</span>
                </p>
              ) : null}
            </div>

            <div className="lms-fade-up">
              {current.status === "LOCKED" ? (
                <LockCard
                  reason={lockMessage}
                  exhaustedAttempts={exhaustedGate}
                  doFirst={!exhaustedGate && firstAction && firstAction.id !== current.id ? firstAction : null}
                  doFirstHref={
                    !exhaustedGate && firstAction && firstAction.id !== current.id
                      ? traineeContinueHref(view.program.id, firstAction, batchId)
                      : undefined
                  }
                  unlocksTitle={exhaustedGate ? null : current.title}
                />
              ) : current.type === "QUIZ" || current.type === "ASSIGNMENT" ? (
                <ActivityCard item={current} programId={view.program.id} batchId={batchId} />
              ) : contentItem ? (
                <div className="space-y-4">
                  <ItemBody key={`${contentItem.type}-${contentItem.id}`} item={contentItem} batchId={batchId} />
                  {linkedAssignment ? (
                    isDoneStatus(current.status) && linkedAssignment.status !== "LOCKED" ? (
                      <ActivityCard item={linkedAssignment} programId={view.program.id} batchId={batchId} />
                    ) : (
                      <div className={`${traineeCardClass} px-5 py-4 md:px-6`}>
                        <p className="text-[11px] font-semibold tracking-wide text-violet-600 uppercase">Assignment for this file</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">{linkedAssignment.title}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {isDoneStatus(current.status)
                            ? friendlyLockReason(linkedAssignment.reason)
                            : "Mark this file complete to open the assignment."}
                        </p>
                      </div>
                    )
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-slate-500">This item has no preview yet.</p>
              )}
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
                {error}
              </p>
            ) : null}

            {current.status !== "LOCKED" ? (
              <div className="sticky bottom-3 z-30 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-3 py-3 shadow-lg shadow-slate-900/5 backdrop-blur">
                {current.type !== "QUIZ" && current.type !== "ASSIGNMENT" ? (
                  <button
                    type="button"
                    className={isDoneStatus(current.status) ? traineeSecondaryCtaClass : traineePrimaryCtaClass}
                    disabled={pending || isDoneStatus(current.status)}
                    onClick={() => void complete()}
                  >
                    {isDoneStatus(current.status) ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" strokeWidth={3} />
                        Completed
                      </>
                    ) : pending ? (
                      "Saving…"
                    ) : (
                      "Mark complete"
                    )}
                  </button>
                ) : null}
                {next && (next.id !== current.id || next.type !== current.type) ? (
                  <Link
                    href={traineeContinueHref(view.program.id, next, batchId)}
                    className={
                      current.type === "QUIZ" || current.type === "ASSIGNMENT" || isDoneStatus(current.status)
                        ? traineePrimaryCtaClass
                        : traineeSecondaryCtaClass
                    }
                  >
                    {continueActionLabel(next)}
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                ) : null}
              </div>
            ) : null}

            {next && current.status !== "LOCKED" && (next.id !== current.id || next.type !== current.type) ? (
              <Link
                href={traineeContinueHref(view.program.id, next, batchId)}
                className={`${traineeCardClass} group flex items-center gap-3 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-violet-200`}
              >
                <ContentTypeIcon type={next.type} kind={"kind" in next ? next.kind : undefined} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-wide text-violet-600 uppercase">Up Next</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{next.title}</p>
                  {"weekTitle" in next ? (
                    <p className="truncate text-xs text-slate-500">{locationLabel(next.weekTitle, next.dayTitle)}</p>
                  ) : null}
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:text-violet-600" />
              </Link>
            ) : null}

            {unlocks && current.status !== "LOCKED" ? (
              <UnlocksNextCard
                href={traineePathHref(view.program.id, unlocks, batchId)}
                type={unlocks.type}
                kind={unlocks.kind}
                title={unlocks.title}
              />
            ) : null}

            {!next && current.status === "PENDING_REVIEW" ? (
              <p className="text-sm text-amber-800">
                Your trainer is grading your written answers. You can keep going with the course while you wait.
              </p>
            ) : !next && current.status === "FAILED" && !current.canRetry ? (
              <p className="text-sm text-slate-500">
                You have used all available attempts. You can continue with the course. This assessment was not passed.
              </p>
            ) : !next && isDoneStatus(current.status) && current.kind === "FINAL_EXAM" ? (
              <p className="text-sm text-slate-500">You have finished this course.</p>
            ) : !next && current.status !== "LOCKED" ? (
              <p className="text-sm text-slate-500">You&apos;re caught up on everything currently available.</p>
            ) : null}
          </div>
        ) : (
          <div className={`${traineeCardClass} mx-auto max-w-lg px-6 py-10 text-center`}>
            <p className="text-sm font-semibold text-slate-900">Nothing to learn yet</p>
            <p className="mt-2 text-sm text-slate-500">Content will show up here once your course is ready.</p>
          </div>
        )}
      </section>
    </div>
  );
}
