"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileAudio, ImagePlus, Trash2, Upload } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { RequiredMark } from "@/components/ui/required-mark";
import {
  createAuditWithProgress,
  formatDuration,
  parseDurationInput,
  updateAudit,
} from "@/lib/api/audits";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { AuditType, TraineeAudit } from "@/types/audit";

type Props = {
  open: boolean;
  traineeId: string;
  traineeName: string;
  batchId: string;
  batchName: string;
  initial?: TraineeAudit | null;
  onClose: () => void;
  onSaved: (audit: TraineeAudit) => void;
};

const CALL_ACCEPT = ".mp3,.wav,.m4a,.ogg,.webm,audio/*";
const CHAT_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";
const CALL_MAX = 50 * 1024 * 1024;
const CHAT_MAX = 10 * 1024 * 1024;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function AuditFormFields({
  traineeId,
  traineeName,
  batchId,
  batchName,
  initial,
  onClose,
  onSaved,
}: Omit<Props, "open">) {
  const editing = Boolean(initial);
  const [auditType, setAuditType] = useState<AuditType | null>(initial?.auditType ?? null);
  const [auditDate, setAuditDate] = useState(initial?.auditDate ?? todayIso());
  const [durationInput, setDurationInput] = useState(
    initial?.callDurationSeconds ? formatDuration(initial.callDurationSeconds) : "",
  );
  const [score, setScore] = useState(String(initial?.score ?? ""));
  const [maxScore, setMaxScore] = useState(String(initial?.maxScore ?? 100));
  const [feedback, setFeedback] = useState(initial?.feedback ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  const durationSeconds = useMemo(() => parseDurationInput(durationInput), [durationInput]);

  function chooseType(next: AuditType) {
    if (auditType && auditType !== next && (files.length > 0 || durationInput)) {
      const ok = window.confirm("Switching type clears call/chat-specific fields and files. Continue?");
      if (!ok) {
        return;
      }
      setFiles([]);
      setDurationInput("");
    }
    setAuditType(next);
    setFieldError({});
  }

  function onPickFiles(list: FileList | null) {
    if (!list || !auditType) {
      return;
    }
    const incoming = [...list];
    if (auditType === "CALL") {
      const file = incoming[0];
      if (!file) return;
      if (file.size > CALL_MAX) {
        setFieldError({ recording: "Recording must be 50 MB or smaller." });
        return;
      }
      setFiles([file]);
      setFieldError((current) => ({ ...current, recording: "" }));
      return;
    }
    const next = [...files, ...incoming].slice(0, 10);
    if (next.some((file) => file.size > CHAT_MAX)) {
      setFieldError({ screenshots: "Each screenshot must be 10 MB or smaller." });
      return;
    }
    setFiles(next);
    setFieldError((current) => ({ ...current, screenshots: "" }));
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, i) => i !== index));
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!auditType) {
      next.auditType = "Choose Call or Chat.";
    }
    if (!auditDate) {
      next.auditDate = "Pick the audit date.";
    }
    const scoreNum = Number(score);
    const maxNum = Number(maxScore);
    if (!Number.isFinite(scoreNum)) {
      next.score = "Enter a score.";
    } else if (scoreNum < 0) {
      next.score = "Score cannot be negative.";
    }
    if (!Number.isFinite(maxNum) || maxNum <= 0) {
      next.maxScore = "Max score must be greater than 0.";
    } else if (Number.isFinite(scoreNum) && scoreNum > maxNum) {
      next.score = "Score cannot be higher than the max score.";
    }
    if (!feedback.trim()) {
      next.feedback = "Feedback is required.";
    } else if (feedback.trim().length > 5000) {
      next.feedback = "Feedback must be 5000 characters or fewer.";
    }
    if (auditType === "CALL") {
      if (!editing && files.length !== 1) {
        next.recording = "Attach one call recording.";
      }
      if (durationSeconds == null) {
        next.callDurationSeconds = "Enter duration as mm:ss or hh:mm:ss.";
      }
    }
    if (auditType === "CHAT" && !editing && files.length < 1) {
      next.screenshots = "Attach at least one screenshot.";
    }
    setFieldError(next);
    return Object.keys(next).length === 0;
  }

  async function submit() {
    if (!validate() || !auditType) {
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(editing ? null : 0);
    try {
      if (editing && initial) {
        const payload = await updateAudit(initial.id, {
          auditDate,
          callDurationSeconds: auditType === "CALL" ? durationSeconds : null,
          score: Number(score),
          maxScore: Number(maxScore),
          feedback: feedback.trim(),
        });
        onSaved(payload.audit);
        onClose();
        return;
      }
      const { promise } = createAuditWithProgress(
        {
          traineeId,
          batchId,
          auditType,
          auditDate,
          callDurationSeconds: auditType === "CALL" ? durationSeconds : null,
          score: Number(score),
          maxScore: Number(maxScore),
          feedback: feedback.trim(),
          files,
        },
        setProgress,
      );
      const payload = await promise;
      onSaved(payload.audit);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save audit.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <Dialog
      open
      title={editing ? "Edit audit" : "New audit"}
      wide
      side
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {traineeName} · {batchName}
          </p>
          <div className="flex gap-2">
            <button type="button" className={secondaryButtonClass} disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="button" className={primaryButtonClass} disabled={busy || !auditType} onClick={() => void submit()}>
              {busy ? (progress != null ? `Uploading ${progress}%` : "Saving…") : "Save audit"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-slate-800">
            Audit type
            <RequiredMark />
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["CALL", "CHAT"] as const).map((type) => (
              <button
                key={type}
                type="button"
                disabled={editing}
                onClick={() => chooseType(type)}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  auditType === type
                    ? "border-violet-300 bg-violet-50 text-violet-900 ring-1 ring-violet-200"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {type === "CALL" ? "Call" : "Chat"}
              </button>
            ))}
          </div>
          {fieldError.auditType ? <p className="mt-1 text-xs text-red-600">{fieldError.auditType}</p> : null}
        </div>

        {auditType ? (
          <>
            {!editing ? (
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {auditType === "CALL" ? "Call recording" : "Chat screenshots"}
                  <RequiredMark />
                </p>
                <div
                  className="mt-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    onPickFiles(event.dataTransfer.files);
                  }}
                >
                  <Upload className="mx-auto h-5 w-5 text-slate-400" />
                  <p className="mt-2 text-sm text-slate-600">
                    Drag & drop or{" "}
                    <button
                      type="button"
                      className="font-semibold text-violet-700"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      browse
                    </button>
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {auditType === "CALL"
                      ? "mp3, wav, m4a, ogg, webm · max 50 MB"
                      : "png, jpg, webp · up to 10 files · 10 MB each"}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept={auditType === "CALL" ? CALL_ACCEPT : CHAT_ACCEPT}
                    multiple={auditType === "CHAT"}
                    onChange={(event) => onPickFiles(event.target.files)}
                  />
                </div>
                {fieldError.recording || fieldError.screenshots ? (
                  <p className="mt-1 text-xs text-red-600">{fieldError.recording || fieldError.screenshots}</p>
                ) : null}
                {auditType === "CALL" && files[0] ? (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                        <FileAudio className="h-4 w-4 text-violet-600" />
                        {files[0].name}
                      </p>
                      <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => removeFile(0)}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {previews[0] ? <audio controls src={previews[0]} className="mt-3 w-full" /> : null}
                  </div>
                ) : null}
                {auditType === "CHAT" && files.length > 0 ? (
                  <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {files.map((file, index) => (
                      <li key={`${file.name}-${index}`} className="relative overflow-hidden rounded-xl border border-slate-200">
                        {previews[index] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={previews[index]} alt="" className="h-28 w-full object-cover" />
                        ) : (
                          <div className="flex h-28 items-center justify-center bg-slate-50">
                            <ImagePlus className="h-5 w-5 text-slate-400" />
                          </div>
                        )}
                        <button
                          type="button"
                          className="absolute top-1.5 right-1.5 rounded-full bg-white/90 p-1 text-slate-600 shadow"
                          onClick={() => removeFile(index)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Editing updates score, date, duration, and feedback. Replace files by creating a new audit.
              </p>
            )}

            {auditType === "CALL" ? (
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-800">
                  Call duration
                  <RequiredMark />
                </span>
                <input
                  value={durationInput}
                  onChange={(event) => setDurationInput(event.target.value)}
                  placeholder="mm:ss or hh:mm:ss"
                  className={fieldClass}
                />
                {fieldError.callDurationSeconds ? (
                  <span className="text-xs text-red-600">{fieldError.callDurationSeconds}</span>
                ) : (
                  <span className="text-xs text-slate-500">
                    {durationSeconds ? `Stored as ${durationSeconds} seconds` : "Example: 3:05"}
                  </span>
                )}
              </label>
            ) : null}

            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-800">
                Audit date
                <RequiredMark />
              </span>
              <input type="date" value={auditDate} onChange={(event) => setAuditDate(event.target.value)} className={fieldClass} />
              {fieldError.auditDate ? <span className="text-xs text-red-600">{fieldError.auditDate}</span> : null}
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-800">
                  Score achieved
                  <RequiredMark />
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={score}
                  onChange={(event) => setScore(event.target.value)}
                  className={fieldClass}
                />
                {fieldError.score ? <span className="text-xs text-red-600">{fieldError.score}</span> : null}
              </label>
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-800">Max score</span>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={maxScore}
                  onChange={(event) => setMaxScore(event.target.value)}
                  className={fieldClass}
                />
                {fieldError.maxScore ? <span className="text-xs text-red-600">{fieldError.maxScore}</span> : null}
              </label>
            </div>

            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-800">
                Feedback
                <RequiredMark />
              </span>
              <textarea
                rows={5}
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                className={fieldClass}
                placeholder="What went well and what to coach next"
              />
              {fieldError.feedback ? <span className="text-xs text-red-600">{fieldError.feedback}</span> : null}
            </label>
          </>
        ) : (
          <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Choose Call or Chat to continue.
          </p>
        )}

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {progress != null ? (
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-violet-600 transition-all" style={{ width: `${progress}%` }} />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

export function AuditFormDialog(props: Props) {
  if (!props.open) {
    return null;
  }
  return (
    <AuditFormFields
      key={props.initial?.id ?? "new-audit"}
      traineeId={props.traineeId}
      traineeName={props.traineeName}
      batchId={props.batchId}
      batchName={props.batchName}
      initial={props.initial}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}
