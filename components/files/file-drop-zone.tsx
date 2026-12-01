"use client";

import { useRef, useState, type ReactNode } from "react";
import { UploadCloud } from "lucide-react";
import { ProgressBar } from "@/components/ui/progress-bar";

type FileDropZoneProps = {
  accept?: string;
  hint: string;
  label?: string;
  multiple?: boolean;
  compact?: boolean;
  disabled?: boolean;
  progress?: number | null;
  error?: string | null;
  status?: ReactNode;
  onFiles: (files: File[]) => void;
  onCancel?: () => void;
  onRetry?: () => void;
};

/** Shared drag-and-drop upload surface with progress, cancel, and retry. */
export function FileDropZone({
  accept,
  hint,
  label = "Drop a file here",
  multiple,
  compact = false,
  disabled,
  progress,
  error,
  status,
  onFiles,
  onCancel,
  onRetry,
}: FileDropZoneProps) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploading = progress !== null && progress !== undefined;

  function handle(list: FileList | null) {
    if (!list || list.length === 0) {
      return;
    }
    onFiles(Array.from(list));
  }

  return (
    <div>
      <div
        className={`rounded-xl border border-dashed text-sm transition ${
          compact
            ? "flex items-center gap-3 px-3 py-2.5"
            : "flex min-h-32 flex-col items-center justify-center px-4 py-6 text-center"
        } ${dragOver ? "border-violet-400 bg-violet-50" : "border-slate-300 bg-slate-50"} ${disabled ? "opacity-60" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) {
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          if (!disabled && !uploading) {
            handle(event.dataTransfer.files);
          }
        }}
      >
        <UploadCloud className={`shrink-0 text-slate-400 ${compact ? "h-4 w-4" : "h-6 w-6"}`} aria-hidden />
        <div className={compact ? "min-w-0 flex-1" : ""}>
          <span className={`block font-medium text-slate-900 ${compact ? "text-sm" : "mt-2"}`}>{label}</span>
          <span className={`block text-xs text-slate-500 ${compact ? "truncate" : "mt-1"}`}>{hint}</span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          disabled={disabled || uploading}
          onChange={(event) => {
            handle(event.target.files);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 ${
            compact ? "px-2.5 py-1.5" : "mt-3 px-3 py-2"
          }`}
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          {compact ? "Browse" : "Choose file"}
        </button>
      </div>

      {uploading ? (
        <div className="mt-3">
          <ProgressBar value={progress ?? 0} tone="violet" label={`Uploading… ${progress ?? 0}%`} />
          {onCancel ? (
            <button type="button" className="mt-2 text-xs font-medium text-slate-500 hover:text-red-700" onClick={onCancel}>
              Cancel upload
            </button>
          ) : null}
        </div>
      ) : null}

      {status && !uploading ? <div className="mt-3 text-sm text-emerald-700">{status}</div> : null}

      {error ? (
        <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
          <p className="font-medium">Upload failed</p>
          <p className="mt-0.5">{error}</p>
          {onRetry ? (
            <button type="button" className="mt-2 text-xs font-semibold text-red-800 underline" onClick={onRetry}>
              Try again
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
