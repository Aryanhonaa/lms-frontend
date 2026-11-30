"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { TrainerShell } from "@/components/trainer-shell";
import { createGivenAssignment, listGivenRoster } from "@/lib/api/given-assignments";
import { listProgramBatches, type ProgramBatch } from "@/lib/api/batches";
import { listTrainerPrograms } from "@/lib/api/programs";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { GivenSubmissionType } from "@/types/given-assignment";
import type { ProgramSummary } from "@/types/program";

function NewGivenAssignmentForm() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [batches, setBatches] = useState<ProgramBatch[]>([]);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [trainees, setTrainees] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [batchId, setBatchId] = useState(searchParams.get("batchId") ?? "");
  const [programId, setProgramId] = useState(searchParams.get("programId") ?? "");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dueLocal, setDueLocal] = useState("");
  const [maxMarks, setMaxMarks] = useState("");
  const [submissionType, setSubmissionType] = useState<GivenSubmissionType>("TEXT");
  const [allowLate, setAllowLate] = useState(true);
  const [includeFuture, setIncludeFuture] = useState(true);
  const [targetType, setTargetType] = useState<"BATCH" | "TRAINEES">(searchParams.get("traineeId") ? "TRAINEES" : "BATCH");
  const [selected, setSelected] = useState<string[]>(searchParams.get("traineeId") ? [searchParams.get("traineeId") as string] : []);
  const [query, setQuery] = useState("");
  const [attachmentLabel, setAttachmentLabel] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachments, setAttachments] = useState<Array<{ label: string; url: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    if (!batchId) {
      setTrainees([]);
      return;
    }
    listGivenRoster(batchId)
      .then((payload) => setTrainees(payload.trainees))
      .catch(() => setTrainees([]));
  }, [batchId]);

  const batch = batches.find((item) => item.id === batchId);
  const courseIds = batch?.courses?.map((course) => course.id) ?? (batch ? [batch.programId] : []);
  const courseOptions = programs.filter((program) => courseIds.includes(program.id));
  const visibleTrainees = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return trainees;
    return trainees.filter((trainee) => `${trainee.name} ${trainee.email}`.toLowerCase().includes(needle));
  }, [query, trainees]);

  async function save(status: "DRAFT" | "PUBLISHED") {
    setBusy(true);
    setError(null);
    try {
      const dueAt = dueLocal ? new Date(dueLocal).toISOString() : null;
      const payload = await createGivenAssignment({
        title,
        instructions,
        batchId,
        programId: programId || null,
        dueAt,
        maxMarks: maxMarks ? Number(maxMarks) : null,
        allowLate,
        includeFuture: targetType === "BATCH" ? includeFuture : false,
        submissionType,
        attachments,
        status,
        target: { type: targetType, traineeIds: targetType === "TRAINEES" ? selected : undefined, includeFuture },
      });
      router.push(`/trainer/given-assignments/${payload.assignment.id}`);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save the assignment");
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <TrainerShell title="New assignment" user={user}>
      <form
        className="mx-auto max-w-3xl space-y-4 rounded-2xl bg-white p-5 ring-1 ring-slate-950/5"
        onSubmit={(event) => {
          event.preventDefault();
          void save("PUBLISHED");
        }}
      >
        <label className="block text-sm font-medium text-slate-800">
          Title
          <input className={`${fieldClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          Instructions
          <textarea className={`${fieldClass} mt-1 min-h-32`} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Markdown is fine." />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-800">
            Batch
            <select className={`${fieldClass} mt-1`} value={batchId} onChange={(event) => setBatchId(event.target.value)} required>
              {batches.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-800">
            Linked course (optional)
            <select className={`${fieldClass} mt-1`} value={programId} onChange={(event) => setProgramId(event.target.value)}>
              <option value="">None</option>
              {courseOptions.map((program) => (
                <option key={program.id} value={program.id}>{program.title}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-800">Assign to</legend>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" checked={targetType === "BATCH"} onChange={() => setTargetType("BATCH")} />
            Whole batch
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="radio" checked={targetType === "TRAINEES"} onChange={() => setTargetType("TRAINEES")} />
            Selected trainees
          </label>
          {targetType === "BATCH" ? (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={includeFuture} onChange={(event) => setIncludeFuture(event.target.checked)} />
              Include trainees who join this batch later
            </label>
          ) : (
            <div className="rounded-xl bg-slate-50 p-3">
              <input className={fieldClass} value={query} placeholder="Search name or email" onChange={(event) => setQuery(event.target.value)} />
              <ul className="mt-2 max-h-48 space-y-1 overflow-auto">
                {visibleTrainees.map((trainee) => (
                  <li key={trainee.id}>
                    <label className="flex items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={selected.includes(trainee.id)}
                        onChange={() => setSelected((current) => current.includes(trainee.id) ? current.filter((id) => id !== trainee.id) : [...current, trainee.id])}
                      />
                      <span>{trainee.name}</span>
                      <span className="text-slate-500">{trainee.email}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium text-slate-800">
            Due (your local time)
            <input className={`${fieldClass} mt-1`} type="datetime-local" value={dueLocal} onChange={(event) => setDueLocal(event.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-800">
            Max marks
            <input className={`${fieldClass} mt-1`} inputMode="numeric" value={maxMarks} onChange={(event) => setMaxMarks(event.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-800">
            Submission type
            <select className={`${fieldClass} mt-1`} value={submissionType} onChange={(event) => setSubmissionType(event.target.value as GivenSubmissionType)}>
              <option value="TEXT">Text</option>
              <option value="ANY">Any</option>
              <option value="FILE">File link</option>
              <option value="LINK">Link</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={allowLate} onChange={(event) => setAllowLate(event.target.checked)} />
          Allow late submissions
        </label>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-sm font-medium text-slate-800">Reference links</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input className={fieldClass} placeholder="Label" value={attachmentLabel} onChange={(event) => setAttachmentLabel(event.target.value)} />
            <input className={fieldClass} placeholder="https://" value={attachmentUrl} onChange={(event) => setAttachmentUrl(event.target.value)} />
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => {
                if (!attachmentLabel.trim() || !attachmentUrl.trim()) return;
                setAttachments((current) => [...current, { label: attachmentLabel.trim(), url: attachmentUrl.trim() }]);
                setAttachmentLabel("");
                setAttachmentUrl("");
              }}
            >
              Add
            </button>
          </div>
          <ul className="mt-2 text-sm text-slate-600">
            {attachments.map((item) => (
              <li key={item.url}>{item.label}</li>
            ))}
          </ul>
        </div>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => void save("DRAFT")}>Save draft</button>
          <button type="submit" className={primaryButtonClass} disabled={busy}>{busy ? "Saving…" : "Publish"}</button>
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
