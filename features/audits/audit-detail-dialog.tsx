"use client";

import { Dialog } from "@/components/ui/dialog";
import { formatDuration } from "@/lib/api/audits";
import { dangerButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import type { TraineeAudit } from "@/types/audit";

type Props = {
  audit: TraineeAudit;
  role?: "trainer" | "admin";
  readOnly?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenImage: (url: string) => void;
  attachmentUrl: (id: string) => string;
};

export function AuditDetailDialog({
  audit,
  readOnly = false,
  onClose,
  onEdit,
  onDelete,
  onOpenImage,
  attachmentUrl,
}: Props) {
  const recording = audit.attachments.find((row) => row.kind === "RECORDING");
  const screenshots = audit.attachments.filter((row) => row.kind === "SCREENSHOT");

  return (
    <Dialog
      open
      title={`${audit.auditType === "CALL" ? "Call" : "Chat"} audit`}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Close
          </button>
          {!readOnly ? (
            <div className="flex gap-2">
              <button type="button" className={secondaryButtonClass} onClick={onEdit}>
                Edit
              </button>
              <button type="button" className={dangerButtonClass} onClick={onDelete}>
                Delete
              </button>
            </div>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Meta label="Date" value={audit.auditDate} />
          <Meta label="Score" value={`${audit.score} / ${audit.maxScore}`} />
          <Meta label="Trainer" value={audit.trainer.name} />
          <Meta
            label="Recorded"
            value={`${new Date(audit.createdAt).toLocaleString()}${audit.edited ? " · edited" : ""}`}
          />
          {audit.auditType === "CALL" ? (
            <Meta label="Duration" value={formatDuration(audit.callDurationSeconds)} />
          ) : null}
        </div>

        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Feedback</p>
          <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
            {audit.feedback}
          </p>
        </div>

        {recording ? (
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Recording</p>
            <audio controls preload="metadata" src={attachmentUrl(recording.id)} className="mt-2 w-full" />
            <p className="mt-1 text-xs text-slate-500">{recording.fileName}</p>
          </div>
        ) : null}

        {screenshots.length > 0 ? (
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Screenshots</p>
            <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {screenshots.map((shot) => {
                const url = attachmentUrl(shot.id);
                return (
                  <li key={shot.id}>
                    <button type="button" className="overflow-hidden rounded-xl border border-slate-200" onClick={() => onOpenImage(url)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={shot.fileName} className="h-28 w-full object-cover" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}
