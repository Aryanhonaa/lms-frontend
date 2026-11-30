"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";

export function ResultDialog({
  open,
  tone,
  title,
  description,
  primaryLabel = "Done",
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  open: boolean;
  tone: "success" | "error";
  title: string;
  description: string;
  primaryLabel?: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const success = tone === "success";
  return (
    <Dialog open={open} title={title} onClose={onPrimary}>
      <div className="flex gap-3">
        <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${success ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          {success ? <CheckCircle2 className="h-5 w-5" /> : <CircleAlert className="h-5 w-5" />}
        </span>
        <p className="text-sm leading-6 text-slate-600">{description}</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {secondaryLabel && onSecondary ? (
          <button type="button" className={secondaryButtonClass} onClick={onSecondary}>
            {secondaryLabel}
          </button>
        ) : null}
        <button type="button" className={primaryButtonClass} onClick={onPrimary}>
          {primaryLabel}
        </button>
      </div>
    </Dialog>
  );
}
