import type { ReactNode } from "react";
import { BookOpen, ClipboardCheck, FileText, Mail, Target } from "lucide-react";
import { ScopeSelect } from "@/components/ui/scope-select";
import { UserAvatar } from "@/components/user-avatar";
import { Kpi } from "@/features/trainee-profile/profile-ui";

export type ProfileHeaderBatch = {
  id: string;
  title: string;
  subtitle?: string;
};

export type ProfileHeaderStats = {
  progress: number | null;
  progressHint?: string;
  avg: number | null;
  passed: number;
  assessmentsTotal: number;
  failedCount: number;
  submitted: number;
  assignmentsTotal: number;
  auditsHint?: string;
};

export function ProfileHeader({
  name,
  email,
  roleLabel,
  roleTone = "violet",
  scopeLine,
  batches,
  batchId,
  onBatchChange,
  actions,
  stats,
}: {
  name: string;
  email: string;
  roleLabel: string;
  roleTone?: "violet" | "sky";
  scopeLine: string;
  batches: ProfileHeaderBatch[];
  batchId: string;
  onBatchChange: (id: string) => void;
  actions?: ReactNode;
  stats: ProfileHeaderStats;
}) {
  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-950/5">
      <div className="flex flex-col gap-5 px-5 py-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <UserAvatar name={name} size="row" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">{name}</h1>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  roleTone === "sky" ? "bg-sky-50 text-sky-800" : "bg-violet-50 text-violet-800"
                }`}
              >
                {roleLabel}
              </span>
            </div>
            <a
              href={`mailto:${email}`}
              className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-violet-700"
            >
              <Mail className="h-3.5 w-3.5" />
              {email}
            </a>
            <p className="mt-1 text-sm text-slate-600">{scopeLine}</p>
          </div>
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-end lg:w-auto">
          {batches.length > 1 ? (
            <div className="min-w-0 sm:w-72">
              <ScopeSelect
                label="Batch"
                placeholder="Choose batch"
                value={batchId}
                options={batches}
                searchPlaceholder="Search batches…"
                emptyLabel="No batches match"
                onChange={onBatchChange}
              />
            </div>
          ) : null}
          {actions ? <div className="flex gap-2">{actions}</div> : null}
        </div>
      </div>

      <dl className="grid gap-3 border-t border-slate-100 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          icon={<BookOpen className="h-3.5 w-3.5" />}
          label="Overall progress"
          value={stats.progress === null ? "—" : `${stats.progress}%`}
          hint={stats.progressHint}
        />
        <Kpi
          icon={<Target className="h-3.5 w-3.5" />}
          label="Average score"
          value={stats.avg === null ? "—" : `${stats.avg}%`}
          hint="Quizzes and exams taken"
        />
        <Kpi
          icon={<ClipboardCheck className="h-3.5 w-3.5" />}
          label="Quizzes & exams passed"
          value={`${stats.passed} / ${stats.assessmentsTotal}`}
          hint={stats.failedCount > 0 ? `${stats.failedCount} not passed` : "None failed"}
        />
        <Kpi
          icon={<FileText className="h-3.5 w-3.5" />}
          label="Assignments submitted"
          value={`${stats.submitted} / ${stats.assignmentsTotal}`}
          hint={stats.auditsHint}
        />
      </dl>
    </section>
  );
}
