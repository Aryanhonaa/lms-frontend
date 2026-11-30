"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Maximize2, Minimize2, Plus, Sparkles } from "lucide-react";
import { SwotReadGrid, SWOT_CELLS, relativeSwotTime, swotPoints } from "@/components/swot/swot-grid";
import { suggestTrainerSwot, saveTrainerSwot } from "@/lib/api/swot";
import { ApiClientError } from "@/lib/api/client";
import { ghostButtonClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { SwotFields, SwotVersion } from "@/types/swot";

const EMPTY: SwotFields = {
  strengths: "",
  weaknesses: "",
  opportunities: "",
  threats: "",
  notes: "",
  sharedWithTrainee: false,
};

function BulletList({
  value,
  dot,
  onChange,
}: {
  value: string;
  dot: string;
  onChange: (value: string) => void;
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const stored = value.length === 0 ? [] : value.split(/\n/).map((line) => line.replace(/^\s*[•·▪\-–—*]\s*/, ""));
  const lines = stored.length === 0 || stored[stored.length - 1].trim() !== "" ? [...stored, ""] : stored;

  function commit(next: string[], focusIndex?: number) {
    const compact = [...next];
    while (compact.length > 0 && compact[compact.length - 1].trim() === "") {
      compact.pop();
    }
    onChange(compact.join("\n"));
    if (focusIndex !== undefined) {
      window.requestAnimationFrame(() => inputs.current[focusIndex]?.focus());
    }
  }

  return (
    <div className="mt-3">
      <ul className="space-y-1.5">
        {lines.map((line, index) => (
          <li key={index} className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
            <input
              ref={(node) => {
                inputs.current[index] = node;
              }}
              value={line}
              maxLength={400}
              placeholder={index === 0 ? "Add a point" : "Another point"}
              onChange={(event) => {
                const next = [...lines];
                next[index] = event.target.value;
                commit(next);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  const next = [...lines];
                  next.splice(index + 1, 0, "");
                  commit(next, index + 1);
                  return;
                }
                if (event.key === "Backspace" && line === "" && lines.length > 1) {
                  event.preventDefault();
                  const next = lines.filter((_, item) => item !== index);
                  commit(next, Math.max(0, index - 1));
                }
              }}
              className="w-full rounded-lg bg-transparent px-1 py-1 text-sm leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:bg-slate-50"
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          const focusIndex = lines[lines.length - 1].trim() === "" ? lines.length - 1 : lines.length;
          if (lines[lines.length - 1].trim() !== "") {
            commit([...lines, ""], focusIndex);
            return;
          }
          inputs.current[focusIndex]?.focus();
        }}
        className="mt-1 inline-flex items-center gap-1 pl-3.5 text-xs font-medium text-slate-500 hover:text-slate-800"
      >
        <Plus className="h-3.5 w-3.5" />
        Add point
      </button>
    </div>
  );
}

function draftKey(traineeId: string, batchId: string) {
  return `lms-swot-draft:${traineeId}:${batchId}`;
}

function fromVersion(version: SwotVersion | null): SwotFields {
  if (!version) {
    return EMPTY;
  }
  return {
    strengths: version.strengths,
    weaknesses: version.weaknesses,
    opportunities: version.opportunities,
    threats: version.threats,
    notes: version.notes,
    sharedWithTrainee: version.sharedWithTrainee,
  };
}

export function SwotEditor({
  traineeId,
  batchId,
  latest,
  history,
  onSaved,
}: {
  traineeId: string;
  batchId: string;
  latest: SwotVersion | null;
  history: SwotVersion[];
  onSaved?: (version: SwotVersion) => void;
}) {
  const [fields, setFields] = useState<SwotFields>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const [viewing, setViewing] = useState<SwotVersion | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [expanded, setExpanded] = useState<keyof Pick<SwotFields, "strengths" | "weaknesses" | "opportunities" | "threats"> | null>(null);

  useEffect(() => {
    setHydrated(false);
    const stored = window.localStorage.getItem(draftKey(traineeId, batchId));
    if (stored) {
      try {
        const draft = JSON.parse(stored) as SwotFields;
        setFields({ ...EMPTY, ...draft });
        setHydrated(true);
        return;
      } catch {
        window.localStorage.removeItem(draftKey(traineeId, batchId));
      }
    }
    setFields(fromVersion(latest));
    setHydrated(true);
  }, [batchId, latest, traineeId]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const baseline = JSON.stringify(fromVersion(latest));
    if (JSON.stringify(fields) === baseline) {
      window.localStorage.removeItem(draftKey(traineeId, batchId));
      return;
    }
    window.localStorage.setItem(draftKey(traineeId, batchId), JSON.stringify(fields));
  }, [batchId, fields, hydrated, latest, traineeId]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const addedBy = history.length > 0 ? history[history.length - 1] : latest;
  const authorLine = useMemo(() => {
    if (!latest || !addedBy) {
      return null;
    }
    const updated = relativeSwotTime(latest.createdAt);
    if (addedBy.author.id !== latest.author.id) {
      return { added: addedBy.author.name, updatedBy: latest.author.name, updated };
    }
    return { added: latest.author.name, updatedBy: null, updated };
  }, [addedBy, latest]);

  const dirty = useMemo(() => JSON.stringify(fields) !== JSON.stringify(fromVersion(latest)), [fields, latest]);

  function setField<K extends keyof SwotFields>(key: K, value: SwotFields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveTrainerSwot(traineeId, {
        ...fields,
        batchId,
        strengths: swotPoints(fields.strengths).join("\n"),
        weaknesses: swotPoints(fields.weaknesses).join("\n"),
        opportunities: swotPoints(fields.opportunities).join("\n"),
        threats: swotPoints(fields.threats).join("\n"),
      });
      window.localStorage.removeItem(draftKey(traineeId, batchId));
      setFields(fromVersion(result.swot));
      setToast("SWOT saved");
      setViewing(null);
      onSaved?.(result.swot);
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to save SWOT");
    } finally {
      setSaving(false);
    }
  }

  async function suggest() {
    const hasText = [fields.strengths, fields.weaknesses, fields.opportunities, fields.threats].some((value) =>
      value.trim(),
    );
    if (hasText && !window.confirm("Replace the current SWOT text with a suggestion from scores and progress?")) {
      return;
    }
    setSuggesting(true);
    setError(null);
    try {
      const suggestion = await suggestTrainerSwot(traineeId, batchId);
      setFields((current) => ({
        ...current,
        strengths: suggestion.strengths,
        weaknesses: suggestion.weaknesses,
        opportunities: suggestion.opportunities,
        threats: suggestion.threats,
      }));
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : "Unable to suggest a SWOT");
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        {authorLine ? (
          <p className="text-sm text-slate-500">
            Added by <span className="font-medium text-slate-800">{authorLine.added}</span>
            {authorLine.updatedBy ? (
              <>
                {" "}
                · Updated by <span className="font-medium text-slate-800">{authorLine.updatedBy}</span>
              </>
            ) : null}
            <span className="text-slate-400"> · {authorLine.updated}</span>
          </p>
        ) : (
          <p className="text-sm text-slate-500">No SWOT yet. Add the first version below.</p>
        )}
        {dirty ? <span className="shrink-0 text-xs font-medium text-amber-700">Unsaved changes</span> : null}
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${expanded ? "gap-0" : "gap-3"}`}>
        {SWOT_CELLS.map((cell) => {
          const open = expanded === cell.key;
          const hidden = expanded !== null && !open;
          return (
            <div
              key={cell.key}
              className={`min-h-0 overflow-hidden rounded-2xl ring-1 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${cell.card} ${
                hidden ? "max-h-0 py-0 opacity-0 !ring-0" : open ? "max-h-[48rem] p-5 opacity-100 sm:col-span-2" : "max-h-[36rem] p-3.5 opacity-100"
              } ${open ? "animate-[lms-swot-expand_280ms_ease-out]" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-semibold text-white ${cell.badge}`}>
                  {cell.mark}
                </span>
                <span className={`text-sm font-semibold ${cell.labelTone}`}>{cell.label}</span>
                <button
                  type="button"
                  aria-label={open ? "Show all four areas" : `Expand ${cell.label}`}
                  title={open ? "Show all" : "Expand"}
                  onClick={() => setExpanded(open ? null : cell.key)}
                  className="ml-auto rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-slate-800"
                >
                  {open ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
              <p className={`mt-1 pl-8 text-xs ${cell.hintTone}`}>{cell.hint}</p>
              <BulletList value={fields[cell.key]} dot={cell.dot} onChange={(next) => setField(cell.key, next)} />
            </div>
          );
        })}
      </div>

      <label
        className={`block overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200/80 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded ? "!-mt-5 max-h-0 p-0 opacity-0 !ring-0" : "max-h-48 p-3.5 opacity-100"
        }`}
      >
        <span className="text-sm font-semibold text-slate-800">Notes for the next trainer</span>
        <textarea
          value={fields.notes}
          onChange={(event) => setField("notes", event.target.value)}
          maxLength={2000}
          rows={2}
          placeholder="Optional context that does not belong in the four boxes"
          className="mt-2 w-full resize-y rounded-xl border border-transparent bg-white px-3 py-2 text-sm leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-200"
        />
      </label>

      {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}

      <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          role="switch"
          aria-checked={fields.sharedWithTrainee}
          onClick={() => setField("sharedWithTrainee", !fields.sharedWithTrainee)}
          className="flex items-center gap-3 text-left"
        >
          <span
            className={`relative h-6 w-11 rounded-full transition ${fields.sharedWithTrainee ? "bg-violet-600" : "bg-slate-200"}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition ${fields.sharedWithTrainee ? "left-5" : "left-0.5"}`}
            />
          </span>
          <span>
            <span className="block text-sm font-medium text-slate-800">Share with trainee</span>
            <span className="block text-xs text-slate-500">
              {fields.sharedWithTrainee ? "Visible on their Learn page after you save" : "Only trainers and admins can see this"}
            </span>
          </span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowHistory((open) => !open);
              window.setTimeout(() => historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
            }}
            className={ghostButtonClass}
          >
            <Clock3 className="h-4 w-4" />
            History{history.length > 0 ? ` · ${history.length}` : ""}
          </button>
          <button type="button" onClick={() => void suggest()} disabled={suggesting} className={secondaryButtonClass}>
            <Sparkles className="h-4 w-4" />
            {suggesting ? "Suggesting…" : "Suggest"}
          </button>
          <button type="button" onClick={() => void save()} disabled={saving} className={primaryButtonClass}>
            {saving ? "Saving…" : "Save version"}
          </button>
        </div>
      </div>

      {showHistory ? (
        <div ref={historyRef} className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
          <p className="px-1 pb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">Previous versions</p>
          {history.length === 0 ? <p className="px-1 text-sm text-slate-500">Nothing saved yet.</p> : null}
          <div className="space-y-1.5">
            {history.map((version, index) => (
              <button
                key={version.id}
                type="button"
                onClick={() => setViewing((current) => (current?.id === version.id ? null : version))}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                  viewing?.id === version.id ? "bg-white ring-1 ring-violet-200" : "hover:bg-white"
                }`}
              >
                <span>
                  <span className="font-medium text-slate-900">{index === 0 ? "Current" : version.author.name}</span>
                  <span className="text-slate-500"> · {relativeSwotTime(version.createdAt)}</span>
                </span>
                {version.sharedWithTrainee ? (
                  <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">Shared</span>
                ) : null}
              </button>
            ))}
          </div>
          {viewing ? (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <SwotReadGrid value={viewing} />
            </div>
          ) : null}
        </div>
      ) : null}

      {toast ? (
        <div role="status" className="fixed right-4 bottom-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
