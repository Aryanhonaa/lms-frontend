"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { listTeamLeadCourses } from "@/lib/api/team-lead";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";
import type { ProgramStatus } from "@/types/domain";

type CourseCard = { id: string; title: string; description: string; category: string; status: string; difficulty?: string; durationWeeks?: number };

export default function TeamLeadCoursesPage() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<CourseCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    listTeamLeadCourses()
      .then((payload) => setCourses(payload.courses))
      .catch(() => {
        setCourses([]);
        setError("Unable to load courses.");
      });
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (courses ?? []).filter((course) => !needle || `${course.title} ${course.category}`.toLowerCase().includes(needle));
  }, [courses, query]);

  if (!user) return null;

  return (
    <TeamLeadShell title="Courses" user={user}>
      <p className="mb-4 max-w-2xl text-sm text-slate-500">
        Approved and published courses only. Open a course to read lessons, videos, and files. Quizzes and exams stay hidden. Drafts stay hidden, and nothing can be attempted or graded.
      </p>
      <label className="mb-6 block max-w-md text-xs font-medium tracking-wide text-slate-500 uppercase">
        Search
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Course name" className={`${fieldClass} mt-1 font-normal normal-case`} />
      </label>
      {error ? <ErrorState message={error} /> : null}
      {courses === null && !error ? <LoadingState label="Loading courses…" /> : null}
      {courses && visible.length === 0 ? <EmptyState title="No courses" description="Approved courses will appear here when they are published." /> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {visible.map((course) => (
          <li key={course.id}>
            <Link href={`/team-lead/courses/${course.id}`} className="flex h-full flex-col rounded-2xl bg-white p-5 ring-1 ring-slate-950/5 transition hover:-translate-y-0.5 hover:ring-violet-200">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <BookOpen className="h-5 w-5" />
                </span>
                <StatusBadge status={course.status as ProgramStatus} />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">{course.title}</h2>
              <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-500">{course.description || "No description yet."}</p>
              <p className="mt-4 text-xs font-medium tracking-wide text-slate-400 uppercase">
                {course.category}
                {course.difficulty ? ` · ${course.difficulty.toLowerCase()}` : ""}
                {course.durationWeeks ? ` · ${course.durationWeeks} week${course.durationWeeks === 1 ? "" : "s"}` : ""}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </TeamLeadShell>
  );
}
