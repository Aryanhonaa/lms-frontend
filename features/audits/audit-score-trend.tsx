"use client";

import type { AuditTraineeSummary } from "@/types/audit";

export function AuditScoreTrend({
  trend,
}: {
  trend: AuditTraineeSummary["summary"]["trend"];
}) {
  if (trend.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-400">
        No scores yet
      </div>
    );
  }

  const width = 280;
  const height = 88;
  const pad = 8;
  const maxY = Math.max(...trend.map((point) => point.maxScore || 100), 1);
  const points = trend.map((point, index) => {
    const x = pad + (trend.length === 1 ? width / 2 : (index / (trend.length - 1)) * (width - pad * 2));
    const y = height - pad - (point.score / maxY) * (height - pad * 2);
    return `${x},${y}`;
  });

  return (
    <div className="rounded-xl bg-gradient-to-br from-slate-50 to-violet-50/60 p-3 ring-1 ring-slate-200/80">
      <p className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Score trend</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full" role="img" aria-label="Audit score trend">
        <polyline
          fill="none"
          stroke="rgb(124 58 237)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points.join(" ")}
        />
        {trend.map((point, index) => {
          const [x, y] = points[index]!.split(",").map(Number);
          return <circle key={point.id} cx={x} cy={y} r="3.5" fill="white" stroke="rgb(124 58 237)" strokeWidth="2" />;
        })}
      </svg>
    </div>
  );
}
