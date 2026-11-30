"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/user-avatar";
import { getTraineeJourney, type TraineeJourney } from "@/lib/api/team-lead";
import { fieldClass } from "@/lib/ui/form-classes";
import { useAuth } from "@/providers/auth-provider";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "courses", label: "Courses" },
  { id: "quizzes", label: "Quizzes & exams" },
  { id: "assignments", label: "Assignments" },
  { id: "attendance", label: "Attendance" },
  { id: "reports", label: "SWOT & audits" },
  { id: "timeline", label: "Timeline" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function when(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function day(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function minutes(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}

function Pill({ children, tone = "slate" }: { children: string; tone?: "slate" | "violet" | "emerald" | "red" | "amber" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    violet: "bg-violet-50 text-violet-800",
    emerald: "bg-emerald-50 text-emerald-800",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-800",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export default function TraineeJourneyPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [batchId, setBatchId] = useState(search.get("batchId") ?? "");
  const [tab, setTab] = useState<TabId>("overview");
  const [journey, setJourney] = useState<TraineeJourney | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    setJourney(null);
    getTraineeJourney(params.id, batchId || undefined)
      .then((payload) => {
        setJourney(payload);
        setError(null);
      })
      .catch(() => setError("This trainee is not on your team for that batch."));
  }, [params.id, batchId]);

  if (!user) return null;

  return (
    <TeamLeadShell title={journey?.trainee.name ?? "Trainee"} user={user} crumbLabel={journey?.trainee.name ?? "Journey"}>
      {error ? <ErrorState message={error} /> : null}
      {!journey && !error ? <LoadingState label="Loading the training journey…" /> : null}
      {journey ? (
        <div className="space-y-6">
          <section className="rounded-2xl bg-violet-50/70 px-5 py-4 ring-1 ring-violet-100">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <UserAvatar name={journey.trainee.name} size="row" />
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900">{journey.trainee.name}</p>
                  <p className="mt-0.5 text-sm text-slate-600">{journey.trainee.email}</p>
                  <p className="mt-2 text-sm text-slate-700">
                    {journey.batch.name}
                    {journey.batch.code ? ` · ${journey.batch.code}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">Handed over {when(journey.handover.handedOverAt)}</p>
                  {journey.handover.notes ? <p className="mt-1 text-sm text-slate-600">{journey.handover.notes}</p> : null}
                </div>
              </div>
              {journey.batches.length > 1 ? (
                <label className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Batch
                  <select
                    className={`${fieldClass} mt-1 min-w-48 font-normal normal-case`}
                    value={batchId || journey.batch.id}
                    onChange={(event) => setBatchId(event.target.value)}
                  >
                    {journey.batches.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          </section>

          <div role="tablist" aria-label="Trainee record" className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
                  tab === item.id ? "border-violet-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <section>
            {tab === "overview" ? <Overview journey={journey} /> : null}
            {tab === "courses" ? <Courses journey={journey} /> : null}
            {tab === "quizzes" ? <Quizzes journey={journey} /> : null}
            {tab === "assignments" ? <Assignments journey={journey} /> : null}
            {tab === "attendance" ? <Attendance journey={journey} /> : null}
            {tab === "reports" ? <Reports journey={journey} /> : null}
            {tab === "timeline" ? <Timeline journey={journey} /> : null}
          </section>
        </div>
      ) : null}
    </TeamLeadShell>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-200">
      <h2 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-900">{title}</h2>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{value}</dd>
    </div>
  );
}

function Overview({ journey }: { journey: TraineeJourney }) {
  const lead = journey.batch.trainers.find((row) => row.role === "SALES");
  return (
    <div className="space-y-4">
      <Panel title="Batch">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Dates" value={`${day(journey.batch.startDate)} – ${day(journey.batch.endDate)}`} />
          <Fact label="Completed" value={day(journey.batch.actualCompletionDate)} />
          <Fact label="Lead trainer" value={lead ? `${lead.name} · ${lead.email}` : "Not assigned"} />
          <Fact label="Trainers" value={journey.batch.trainers.map((row) => row.name).join(", ") || "None listed"} />
        </dl>
      </Panel>
      <Panel title="Courses">
        {journey.courses.length === 0 ? <p className="text-sm text-slate-500">No courses on this handover.</p> : <CourseRows courses={journey.courses} />}
      </Panel>
    </div>
  );
}

function quizScoreLine(quiz: TraineeJourney["quizzes"][number]): string {
  const marked = quiz.answers.filter((answer) => answer.isCorrect !== null);
  const correct = marked.filter((answer) => answer.isCorrect).length;
  const score = quiz.score === null ? "Ungraded" : `${quiz.score}%`;
  const result = quiz.passed === null ? null : quiz.passed ? "Pass" : "Fail";
  const ratio = marked.length > 0 ? `${correct}/${marked.length}` : null;
  return [score, result, ratio].filter(Boolean).join(" · ");
}

function readable(value: string): string {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function outcomeTone(outcome: string): "emerald" | "red" | "slate" {
  if (outcome === "PASSED") return "emerald";
  if (outcome === "FAILED") return "red";
  return "slate";
}

function CourseRows({ courses }: { courses: TraineeJourney["courses"] }) {
  return (
    <ul className="space-y-4">
      {courses.map((course) => (
        <li key={course.program.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-slate-900">{course.program.title}</p>
            <div className="flex items-center gap-2">
              <Pill tone={outcomeTone(course.outcome)}>{readable(course.outcome)}</Pill>
              <span className="text-sm font-medium text-slate-800">{Math.round(course.progress)}%</span>
            </div>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100">
            <div className="h-1.5 rounded-full bg-violet-600" style={{ width: `${Math.min(100, course.progress)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Courses({ journey }: { journey: TraineeJourney }) {
  const courses = journey.courses;
  if (courses.length === 0) return <EmptyState title="No courses" description="This handover has no course enrollments." />;
  const average = Math.round(courses.reduce((sum, course) => sum + course.progress, 0) / courses.length);
  const passed = courses.filter((course) => course.outcome === "PASSED").length;
  const certified = courses.filter((course) => course.certificate).length;
  const stats = [
    ["Courses", String(courses.length)],
    ["Average progress", `${average}%`],
    ["Passed", String(passed)],
    ["Certificates", String(certified)],
  ] as const;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200">
            <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
            <dd className="mt-1 text-lg font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-3">
        {courses.map((course) => (
          <li key={course.program.id} className="rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-slate-900">{course.program.title}</p>
                <p className="mt-1 text-sm text-slate-500">Joined {day(course.joinedAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Pill tone={outcomeTone(course.outcome)}>{readable(course.outcome)}</Pill>
                <Pill>{readable(course.status)}</Pill>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-2 flex-1 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-violet-600" style={{ width: `${Math.min(100, course.progress)}%` }} />
              </div>
              <span className="w-12 text-right text-sm font-semibold text-slate-900">{Math.round(course.progress)}%</span>
            </div>
            <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
              <Fact label="Items completed" value={String(course.completedItems)} />
              <Fact
                label="Certificate"
                value={course.certificate ? course.certificate.certificateId : "Not issued"}
              />
              <Fact
                label="Final score"
                value={course.certificate ? `${course.certificate.finalScore}% · ${readable(course.certificate.status)}` : "—"}
              />
            </dl>
            {course.certificate ? (
              <p className="mt-3 text-xs text-slate-500">Issued {day(course.certificate.issuedAt)}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Quizzes({ journey }: { journey: TraineeJourney }) {
  if (journey.quizzes.length === 0) return <EmptyState title="No submitted quizzes" description="Attempts appear here after the trainee submits them." />;
  return (
    <div className="space-y-4">
      {journey.quizzes.map((quiz) => (
        <Panel key={quiz.id} title={quiz.quiz.title}>
          <p className="text-sm text-slate-500">
            {quiz.programTitle} · {quiz.quiz.kind.replaceAll("_", " ").toLowerCase()} · {when(quiz.submittedAt)}
          </p>
          <p className="mt-2 text-sm font-medium text-slate-800">{quizScoreLine(quiz)}</p>
          <ul className="mt-4 divide-y divide-slate-100">
            {quiz.answers.map((answer, index) => (
              <li key={index} className="py-3 text-sm first:pt-0 last:pb-0">
                <p className="font-medium text-slate-900">{answer.prompt}</p>
                <p className="mt-1 text-slate-700">{answer.selected.join(", ") || answer.textAnswer || "No answer"}</p>
                <p className="mt-1">
                  {answer.type === "WRITTEN" ? (
                    <span className="text-slate-700">Marks {answer.pointsAwarded}/{answer.points}</span>
                  ) : (
                    <Pill tone={answer.isCorrect ? "emerald" : "red"}>{answer.isCorrect ? "Correct" : "Incorrect"}</Pill>
                  )}
                </p>
                {answer.trainerComment ? <p className="mt-1 text-violet-800">Trainer: {answer.trainerComment}</p> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}

function Assignments({ journey }: { journey: TraineeJourney }) {
  if (journey.assignments.length === 0) return <EmptyState title="No submissions" description="Course assignments and trainer assignments show up after the trainee submits." />;
  return (
    <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-100 text-xs font-medium tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="px-5 py-3 font-medium">Assignment</th>
            <th className="px-5 py-3 font-medium">Type</th>
            <th className="px-5 py-3 font-medium">Submitted</th>
            <th className="px-5 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {journey.assignments.map((item) => (
            <tr key={`${item.kind}-${item.id}`}>
              <td className="px-5 py-3">
                <p className="font-medium text-slate-900">{item.title}</p>
                {item.body || item.link ? <p className="mt-1 max-w-md whitespace-pre-wrap text-slate-600">{item.body || item.link}</p> : null}
                {item.feedback ? <p className="mt-1 text-violet-800">Feedback: {item.feedback}</p> : null}
              </td>
              <td className="px-5 py-3 text-slate-600">{item.kind === "trainer" ? "Trainer" : "Course"}{item.isLate ? " · late" : ""}</td>
              <td className="px-5 py-3 whitespace-nowrap text-slate-600">{when(item.submittedAt)}</td>
              <td className="px-5 py-3 text-slate-800">{item.status}{item.score != null ? ` · ${item.score}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Attendance({ journey }: { journey: TraineeJourney }) {
  return (
    <div className="space-y-4">
      <Panel title="Attendance">
        {journey.attendance.tracked ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {journey.attendance.records.map((row) => (
              <li key={`${row.title}-${row.startsAt}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <span className="font-medium text-slate-900">{row.title}</span>
                <span className="text-slate-500">{when(row.startsAt)}</span>
                <Pill tone={row.status === "PRESENT" ? "emerald" : row.status === "ABSENT" ? "red" : "amber"}>{row.status}</Pill>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Attendance is not tracked for this batch yet.</p>
        )}
      </Panel>
      <Panel title="Calendar">
        {journey.attendance.activities.length === 0 ? (
          <p className="text-sm text-slate-500">No activities on this batch.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {journey.attendance.activities.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <span className="font-medium text-slate-900">{row.title}</span>
                <span className="text-slate-500">{when(row.startsAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Sign-in activity">
        {journey.attendance.usage.filter((row) => row.durationSeconds >= 60).length === 0 ? (
          <p className="text-sm text-slate-500">No sign-ins longer than a minute.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3 font-medium">Signed in</th>
                  <th className="py-2 font-medium">Time in app</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journey.attendance.usage.filter((row) => row.durationSeconds >= 60).map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 text-slate-800">{when(row.startedAt)}</td>
                    <td className="py-2.5 text-slate-600">{minutes(row.durationSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function SwotCard({ row }: { row: TraineeJourney["swot"][number] }) {
  const cells = [
    ["Strengths", row.strengths],
    ["Weaknesses", row.weaknesses],
    ["Opportunities", row.opportunities],
    ["Threats", row.threats],
  ] as const;
  return (
    <article>
      <p className="text-sm text-slate-500">{row.author.name} · {when(row.createdAt)}</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {cells.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-50 px-4 py-3">
            <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
            <dd className="mt-1 text-sm text-slate-800">{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function Reports({ journey }: { journey: TraineeJourney }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const latest = journey.swot[0];
  const older = journey.swot.slice(1);
  if (!latest && journey.audits.length === 0) {
    return <EmptyState title="No reports" description="Trainer SWOT notes and call or chat audits will appear here." />;
  }
  return (
    <div className="space-y-4">
      {latest ? (
        <Panel title="Latest SWOT">
          <SwotCard row={latest} />
          {older.length > 0 ? (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <button type="button" className="text-sm font-medium text-violet-700" onClick={() => setHistoryOpen((open) => !open)}>
                {historyOpen ? "Hide history" : `History (${older.length})`}
              </button>
              {historyOpen ? (
                <div className="mt-4 space-y-4">
                  {older.map((row) => <SwotCard key={row.id} row={row} />)}
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}
      {journey.audits.length > 0 ? (
        <Panel title="Audits">
          <ul className="divide-y divide-slate-100">
            {journey.audits.map((row) => (
              <li key={row.id} className="py-3 text-sm first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-slate-900">{row.type} · {row.trainer.name}</p>
                  <span className="text-slate-600">{row.score ?? "—"}/{row.maxScore ?? "—"}</span>
                </div>
                <p className="mt-1 text-slate-500">{when(row.date)}</p>
                <p className="mt-2 text-slate-700">{row.feedback}</p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

const TIMELINE_KIND: Record<string, { label: string; dot: string }> = {
  enrollment: { label: "Joined a course", dot: "bg-violet-600" },
  quiz: { label: "Quiz or exam", dot: "bg-amber-500" },
  assignment: { label: "Assignment", dot: "bg-sky-600" },
  handover: { label: "Handover", dot: "bg-emerald-600" },
};

function clock(value: string): string {
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function Timeline({ journey }: { journey: TraineeJourney }) {
  if (journey.timeline.length === 0) return <EmptyState title="No history yet" description="Joins, submissions, and the handover will build this list." />;
  const groups = new Map<string, TraineeJourney["timeline"]>();
  for (const row of journey.timeline) {
    const key = day(row.at);
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return (
    <div className="rounded-2xl bg-white px-5 py-4 ring-1 ring-slate-200">
      <ol className="space-y-6">
        {[...groups.entries()].map(([date, rows]) => (
          <li key={date}>
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{date}</p>
            <ol className="relative mt-3 ml-1.5 border-l border-slate-200">
              {rows.map((row, index) => {
                const kind = TIMELINE_KIND[row.kind] ?? { label: readable(row.kind), dot: "bg-slate-400" };
                return (
                  <li key={`${row.at}-${index}`} className="relative py-3 pl-6">
                    <span className={`absolute top-4 -left-[5px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${kind.dot}`} />
                    <p className="text-xs text-slate-500">
                      {clock(row.at)} · {kind.label}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900">{row.label}</p>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  );
}
