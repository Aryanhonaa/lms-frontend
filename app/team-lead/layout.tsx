"use client";

import type { ReactNode } from "react";
import { Suspense } from "react";
import { RoleGate } from "@/components/role-gate";

export default function TeamLeadLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate roles={["TEAM_LEAD"]}>
      <Suspense fallback={<p className="px-8 py-16 text-slate-500">Loading…</p>}>{children}</Suspense>
    </RoleGate>
  );
}
