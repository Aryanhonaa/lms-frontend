"use client";

import { useRef, useState } from "react";
import { copyTableToClipboard } from "@/components/plain-text-copy";

type Props = {
  tableRef: React.RefObject<HTMLTableElement | null>;
  className?: string;
};

export function CopyTableButton({ tableRef, className }: Props) {
  const [label, setLabel] = useState("Copy table");
  const resetTimer = useRef<number | null>(null);

  async function onClick() {
    const table = tableRef.current;
    if (!table) {
      return;
    }
    const ok = await copyTableToClipboard(table);
    setLabel(ok ? "Copied" : "Copy failed");
    if (resetTimer.current) {
      window.clearTimeout(resetTimer.current);
    }
    resetTimer.current = window.setTimeout(() => setLabel("Copy table"), 1600);
  }

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      className={
        className ??
        "rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900"
      }
    >
      {label}
    </button>
  );
}
