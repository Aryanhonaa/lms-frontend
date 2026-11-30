import type { LucideIcon } from "lucide-react";

const cardShadow = "shadow-[0_1px_2px_rgba(40,20,90,0.06),0_8px_24px_-12px_rgba(40,20,90,0.18)]";

export function StatCard({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | number }) {
  return (
    <article className={`rounded-[18px] border border-[#e8e4f2] bg-white p-4 ${cardShadow}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <p className="mt-3 text-sm text-[#6d6785]">{label}</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-[2rem] leading-none tracking-tight text-[#1b1630]">{value}</p>
    </article>
  );
}

export function WeeklyGoalCard({ done, goal }: { done: number; goal: number }) {
  const percent = goal === 0 ? 0 : Math.min(100, Math.round((done / goal) * 100));
  return (
    <article className={`rounded-[18px] bg-gradient-to-br from-violet-600 to-violet-800 p-4 text-white ${cardShadow}`}>
      <p className="text-sm font-medium text-violet-100">Weekly grading goal</p>
      <p className="mt-3 font-[family-name:var(--font-display)] text-[2rem] leading-none tracking-tight">{done} of {goal}</p>
      <p className="mt-1 text-sm text-violet-100">done this week</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={goal} aria-label="Weekly grading goal">
        <div className="h-full rounded-full bg-white" style={{ width: `${percent}%` }} />
      </div>
    </article>
  );
}
