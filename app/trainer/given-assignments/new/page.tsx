"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Briefcase, FileText, Link2, Paperclip, Plus, Trash2, Users } from "lucide-react";
import { TrainerShell } from "@/components/trainer-shell";
import { UserAvatar } from "@/components/user-avatar";
import { RequiredMark } from "@/components/ui/required-mark";
import { ScopeSelect } from "@/components/ui/scope-select";
import { createGivenAssignment, listGivenRoster } from "@/lib/api/given-assignments";
import { listProgramBatches, type ProgramBatch } from "@/lib/api/batches";
import { listTrainerPrograms } from "@/lib/api/programs";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GivenSubmissionType } from "@/types/given-assignment";
import type { ProgramSummary } from "@/types/program";

const labelClass = "text-xs font-semibold tracking-wide text-slate-500 uppercase";
const sectionClass = "rounded-2xl border border-slate-100 bg-slate-50/60 p-4";

const SUBMISSION_TYPES: Array<{
  id: GivenSubmissionType;
  title: string;
  hint: string;
  icon: typeof FileText;
}> = [
  { id: "TEXT", title: "Text", hint: "Written response", icon: FileText },
  { id: "FILE", title: "Document", hint: "PDF, Word, images", icon: Paperclip },
  { id: "LINK", title: "Link", hint: "URL submission", icon: Link2 },
  { id: "ANY", title: "Any", hint: "Text, file, or link", icon: Plus },
];

type AudienceScope = "BATCH" | "SALES_EXECUTIVES";
type AssignMode = "ALL" | "SELECTED";

function NewGivenAssignmentForm() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [batches, setBatches] = useState<ProgramBatch[]>([]);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [trainees, setTrainees] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [audience, setAudience] = useState<AudienceScope>(
    searchParams.get("scope") === "sales" ? "SALES_EXECUTIVES" : "BATCH",
  );
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [programId, setProgramId] = useState(searchParams.get("programId") ?? "");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueLocal, setDueLocal] = useState("");
  const [maxMarks, setMaxMarks] = useState("");
  const [submissionType, setSubmissionType] = useState<GivenSubmissionType>("TEXT");
  const [allowLate, setAllowLate] = useState(true);
  const [includeFuture, setIncludeFuture] = useState(true);
  const [assignMode, setAssignMode] = useState<AssignMode>(
    searchParams.get("traineeId") ? "SELECTED" : "ALL",
  );
  const [selected, setSelected] = useState<string[]>(
    searchParams.get("traineeId") ? [searchParams.get("traineeId") as string] : [],
  );
  const [query, setQuery] = useState("");
  const [attachmentLabel, setAttachmentLabel] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachments, setAttachments] = useState<Array<{ label: string; url: string }>>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function looksLikeUrl(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (/^https?:\/\//i.test(trimmed)) return true;
    if (/^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(trimmed)) return true;
    return false;
  }

  function addReferenceLink() {
    const urlInput = attachmentUrl.trim();
    const labelInput = attachmentLabel.trim();
    // If the URL field is empty but a link was pasted into Label, treat that as the URL.
    const rawUrl = urlInput || (looksLikeUrl(labelInput) ? labelInput : "");
    const explicitLabel = urlInput ? labelInput : looksLikeUrl(labelInput) ? "" : labelInput;

    if (!rawUrl) {
      setAttachmentError("Paste a URL first.");
      return;
    }
    let normalized = rawUrl;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    try {
      const parsed = new URL(normalized);
      const label =
        explicitLabel ||
        parsed.hostname.replace(/^www\./i, "") ||
        "Reference link";
      if (attachments.some((item) => item.url === parsed.toString())) {
        setAttachmentError("That link is already added.");
        return;
      }
      setAttachments((current) => [...current, { label, url: parsed.toString() }]);
      setAttachmentLabel("");
      setAttachmentUrl("");
      setAttachmentError(null);
    } catch {
      setAttachmentError("Enter a valid URL, like https://…");
    }
  }

  useEffect(() => {
    listTrainerPrograms()
      .then(async ({ programs: rows }) => {
        const responses = await Promise.allSettled(rows.map((program) => listProgramBatches(program.id)));
        const byId = new Map<string, ProgramBatch>();
        responses.forEach((response) => {
          if (response.status === "fulfilled") {
            response.value.batches.forEach((batch) => byId.set(batch.id, batch));
          }
        });
        const next = [...byId.values()];
        setPrograms(rows);
        setBatches(next);
        setBatchId((current) => current || next[0]?.id || "");
      })
      .catch((err: unknown) => setError(err instanceof ApiClientError ? err.message : "Unable to load batches"));
  }, []);

  useEffect(() => {
    if (audience === "SALES_EXECUTIVES") {
      listGivenRoster({ scope: "sales", programId: programId || undefined })
        .then((payload) => setTrainees(payload.trainees))
        .catch(() => setTrainees([]));
      return;
    }
    if (!batchId) {
      setTrainees([]);
      return;
    }
    listGivenRoster({ batchId })
      .then((payload) => setTrainees(payload.trainees))
      .catch(() => setTrainees([]));
  }, [audience, batchId, programId]);

  const batch = batches.find((item) => item.id === batchId);
  const courseIds = batch?.courses?.map((course) => course.id) ?? (batch ? [batch.programId] : []);
  const batchCourseOptions = programs.filter((program) => courseIds.includes(program.id));
  const salesCourseOptions = programs;
  const courseOptions = audience === "SALES_EXECUTIVES" ? salesCourseOptions : batchCourseOptions;
  const batchSelectOptions = useMemo(
    () =>
      batches.map((item) => {
        const linked = item.courses?.length ? item.courses.length : item.programId ? 1 : 0;
        return {
          id: item.id,
          title: item.name,
          subtitle: `${linked} course${linked === 1 ? "" : "s"}${item.code ? ` · ${item.code}` : ""}`,
          meta: item.startDate ? `Starts ${item.startDate}` : undefined,
        };
      }),
    [batches],
  );
  const courseSelectOptions = useMemo(
    () => [
      { id: "", title: "None", subtitle: audience === "SALES_EXECUTIVES" ? "All courses you coach" : "Not linked to a course" },
      ...courseOptions.map((program) => ({
        id: program.id,
        title: program.title,
        subtitle: program.category || undefined,
        meta: program.durationWeeks ? `${program.durationWeeks} weeks` : undefined,
      })),
    ],
    [audience, courseOptions],
  );
  const visibleTrainees = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return trainees;
    return trainees.filter((trainee) => `${trainee.name} ${trainee.email}`.toLowerCase().includes(needle));
  }, [query, trainees]);

  const canPublish =
    Boolean(title.trim()) &&
    (audience === "SALES_EXECUTIVES" || Boolean(batchId)) &&
    (assignMode === "ALL" || selected.length > 0);

  async function save(status: "DRAFT" | "PUBLISHED") {
    setBusy(true);
    setError(null);
    try {
      const dueAt = dueLocal ? new Date(dueLocal).toISOString() : null;
      const salesScope = audience === "SALES_EXECUTIVES";
      const payload = await createGivenAssignment({
        title,
        instructions,
        batchId: salesScope ? null : batchId,
        programId: programId || null,
        dueAt,
        maxMarks: maxMarks ? Number(maxMarks) : null,
        allowLate,
        includeFuture: !salesScope && assignMode === "ALL" ? includeFuture : false,
        submissionType,
        attachments,
        status,
        target: salesScope
          ? {
              type: "SALES_EXECUTIVES",
              all: assignMode === "ALL",
              traineeIds: assignMode === "SELECTED" ? selected : undefined,
            }
          : {
              type: assignMode === "ALL" ? "BATCH" : "TRAINEES",
              traineeIds: assignMode === "SELECTED" ? selected : undefined,
              includeFuture,
            },
      });
      router.push(`/trainer/given-assignments/${payload.assignment.id}`);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save the assignment");
      setBusy(false);
    }
  }

  if (!user) return null;

  const peopleLabel = audience === "SALES_EXECUTIVES" ? "Sales Executives" : "trainees";
  const publishHint =
    audience === "SALES_EXECUTIVES"
      ? programId
        ? `Publishing to Sales Executives · ${programs.find((p) => p.id === programId)?.title ?? "course"}`
        : "Publishing to Sales Executives assigned to you"
      : batch?.name
        ? `Publishing to ${batch.name}`
        : "Choose a batch to continue";

  return (
    <TrainerShell title="New assignment" user={user}>
      <form
        className="mx-auto max-w-3xl space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save("PUBLISHED");
        }}
      >
        <header className="rounded-2xl bg-white p-5 ring-1 ring-slate-950/5">
          <p className="text-xs font-semibold tracking-[0.16em] text-violet-600 uppercase">Assignments</p>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">New assignment</h1>
          <p className="mt-1 text-sm text-slate-500">
            Give batch or Sales Executive work with clear instructions, due date, and submission rules.
          </p>
        </header>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>
            Basics
            <RequiredMark />
          </p>
          <div className="mt-3 space-y-3">
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-slate-800">
                Title
                <RequiredMark />
              </span>
              <input
                className={fieldClass}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Week 2 coaching reflection"
                required
              />
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-slate-800">Instructions</span>
              <textarea
                className={`${fieldClass} min-h-32 resize-y`}
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="What went well expectations, format, and what to coach next. Markdown is fine."
              />
            </label>
          </div>
        </section>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>Scope</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: "BATCH" as const,
                  title: "Batch",
                  hint: "Enrolled trainees",
                  icon: Users,
                },
                {
                  id: "SALES_EXECUTIVES" as const,
                  title: "Sales Executives",
                  hint: "Direct enrollments",
                  icon: Briefcase,
                },
              ] as const
            ).map((option) => {
              const active = audience === option.id;
              const Icon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setAudience(option.id);
                    setSelected([]);
                    setAssignMode("ALL");
                    if (option.id === "SALES_EXECUTIVES") {
                      setProgramId("");
                    }
                  }}
                  className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                    active
                      ? "border-violet-300 bg-violet-50/70 text-violet-950 shadow-sm ring-1 ring-violet-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{option.title}</span>
                    <span className={`mt-0.5 block text-xs ${active ? "text-violet-700/80" : "text-slate-500"}`}>
                      {option.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {audience === "BATCH" ? (
              <ScopeSelect
                label={
                  <>
                    Batch
                    <RequiredMark />
                  </>
                }
                placeholder={batches.length ? "Choose batch" : "No batches available"}
                value={batchId}
                options={batchSelectOptions}
                disabled={!batches.length}
                searchPlaceholder="Search batches…"
                emptyLabel={batches.length ? "No batches match" : "No batches available"}
                onChange={(nextId) => {
                  setBatchId(nextId);
                  setSelected([]);
                  setProgramId("");
                }}
              />
            ) : null}
            <ScopeSelect
              label={audience === "SALES_EXECUTIVES" ? "Course filter" : "Linked course"}
              placeholder={
                audience === "SALES_EXECUTIVES"
                  ? "Optional course"
                  : batchId
                    ? "Optional course"
                    : "Choose a batch first"
              }
              value={programId}
              options={courseSelectOptions}
              disabled={audience === "BATCH" && !batchId}
              searchPlaceholder="Search courses…"
              emptyLabel="No courses match"
              onChange={(nextId) => {
                setProgramId(nextId);
                setSelected([]);
              }}
            />
          </div>
        </section>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>Assign to</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: "ALL" as const,
                  title: audience === "SALES_EXECUTIVES" ? "All Sales Executives" : "Whole batch",
                  hint: audience === "SALES_EXECUTIVES" ? "Everyone assigned to you" : "Everyone enrolled",
                },
                {
                  id: "SELECTED" as const,
                  title: audience === "SALES_EXECUTIVES" ? "Selected people" : "Selected trainees",
                  hint: "Pick specific people",
                },
              ] as const
            ).map((option) => {
              const active = assignMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setAssignMode(option.id)}
                  className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                    active
                      ? "border-violet-300 bg-violet-50/70 text-violet-950 shadow-sm ring-1 ring-violet-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Users className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{option.title}</span>
                    <span className={`mt-0.5 block text-xs ${active ? "text-violet-700/80" : "text-slate-500"}`}>
                      {option.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {assignMode === "ALL" && audience === "BATCH" ? (
            <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                checked={includeFuture}
                onChange={(event) => setIncludeFuture(event.target.checked)}
              />
              Include trainees who join this batch later
            </label>
          ) : null}

          {assignMode === "SELECTED" ? (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
              <input
                className={fieldClass}
                value={query}
                placeholder="Search name or email"
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {selected.length} selected
                  {trainees.length ? ` · ${trainees.length} ${peopleLabel.toLowerCase()}` : ""}
                </span>
                {selected.length ? (
                  <button
                    type="button"
                    className="font-medium text-violet-700 hover:text-violet-800"
                    onClick={() => setSelected([])}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <ul className="mt-2 max-h-52 space-y-1 overflow-auto">
                {visibleTrainees.length === 0 ? (
                  <li className="px-2 py-6 text-center text-sm text-slate-500">
                    No {peopleLabel.toLowerCase()} match.
                  </li>
                ) : (
                  visibleTrainees.map((trainee) => {
                    const checked = selected.includes(trainee.id);
                    return (
                      <li key={trainee.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition ${
                            checked ? "bg-violet-50 ring-1 ring-violet-200" : "hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                            checked={checked}
                            onChange={() =>
                              setSelected((current) =>
                                current.includes(trainee.id)
                                  ? current.filter((id) => id !== trainee.id)
                                  : [...current, trainee.id],
                              )
                            }
                          />
                          <UserAvatar name={trainee.name} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-900">
                              {trainee.name}
                            </span>
                            <span className="block truncate text-xs text-slate-500">{trainee.email}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          ) : null}
        </section>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>Submission type</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SUBMISSION_TYPES.map((type) => {
              const active = submissionType === type.id;
              const Icon = type.icon;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setSubmissionType(type.id)}
                  className={`flex flex-col items-start gap-2 rounded-xl border px-3 py-3 text-left transition ${
                    active
                      ? "border-violet-300 bg-violet-50/70 text-violet-950 shadow-sm ring-1 ring-violet-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      active ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{type.title}</span>
                    <span className={`mt-0.5 block text-[11px] ${active ? "text-violet-700/80" : "text-slate-500"}`}>
                      {type.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>Schedule & scoring</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-slate-800">Due date</span>
              <input
                className={fieldClass}
                type="datetime-local"
                value={dueLocal}
                onChange={(event) => setDueLocal(event.target.value)}
              />
              <span className="text-xs text-slate-500">Uses your local timezone</span>
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-slate-800">Max marks</span>
              <input
                className={fieldClass}
                inputMode="numeric"
                value={maxMarks}
                onChange={(event) => setMaxMarks(event.target.value)}
                placeholder="e.g. 100"
              />
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              checked={allowLate}
              onChange={(event) => setAllowLate(event.target.checked)}
            />
            Allow late submissions
          </label>
        </section>

        <section className={`${sectionClass} bg-white ring-1 ring-slate-950/5`}>
          <p className={labelClass}>Reference links</p>
          <p className="mt-1 text-xs text-slate-500">
            Optional resources trainees can open while working. Paste a URL and click Add — label is optional.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              className={`${fieldClass} sm:flex-1`}
              placeholder="https://…"
              value={attachmentUrl}
              onChange={(event) => {
                setAttachmentUrl(event.target.value);
                if (attachmentError) setAttachmentError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addReferenceLink();
                }
              }}
            />
            <input
              className={fieldClass}
              placeholder="Label (optional)"
              value={attachmentLabel}
              onChange={(event) => setAttachmentLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addReferenceLink();
                }
              }}
            />
            <button type="button" className={secondaryButtonClass} onClick={addReferenceLink}>
              Add
            </button>
          </div>
          {attachmentError ? <p className="mt-2 text-xs text-red-600">{attachmentError}</p> : null}
          {attachments.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {attachments.map((item, index) => (
                <li
                  key={`${item.url}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">{item.label}</span>
                    <span className="block truncate text-xs text-slate-500">{item.url}</span>
                  </span>
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => setAttachments((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {error ? <p className="text-sm text-red-700">{error}</p> : null}

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_10px_30px_rgba(15,23,42,0.08)] backdrop-blur">
          <p className="text-xs text-slate-500">{publishHint}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={busy}
              onClick={() => void save("DRAFT")}
            >
              Save draft
            </button>
            <button type="submit" className={primaryButtonClass} disabled={busy || !canPublish}>
              {busy ? "Saving…" : "Publish"}
            </button>
          </div>
        </div>
      </form>
    </TrainerShell>
  );
}

export default function NewGivenAssignmentPage() {
  return (
    <Suspense fallback={<p className="px-8 py-16 text-slate-600">Loading…</p>}>
      <NewGivenAssignmentForm />
    </Suspense>
  );
}
