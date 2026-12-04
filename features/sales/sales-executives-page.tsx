"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Plus, Search, Users } from "lucide-react";
import { TeamLeadShell } from "@/components/team-lead-shell";
import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/providers/auth-provider";
import { ApiClientError } from "@/lib/api/client";
import { fieldClass, primaryButtonClass, secondaryButtonClass } from "@/lib/ui/form-classes";
import {
  createSalesExecutive,
  listSalesExecutives,
  requestSalesCourses,
  salesCourseCatalog,
  updateSalesExecutive,
  type CatalogCourse,
  type SalesExecutiveCounts,
  type SalesExecutiveRow,
} from "@/lib/api/sales-executives";

function message(error: unknown, fallback: string) {
  return error instanceof ApiClientError ? error.message : fallback;
}

type SourceFilter = "all" | "HANDOVER" | "SELF_ADDED";

function tagClass(tag: string) {
  if (tag === "Handed over") return "bg-sky-50 text-sky-800 ring-sky-100";
  return "bg-violet-50 text-violet-800 ring-violet-100";
}

export function SalesExecutivesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [rows, setRows] = useState<SalesExecutiveRow[] | null>(null);
  const [counts, setCounts] = useState<SalesExecutiveCounts | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [requestFor, setRequestFor] = useState<SalesExecutiveRow | null>(null);
  const [editFor, setEditFor] = useState<SalesExecutiveRow | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    const handle = window.setTimeout(() => {
      listSalesExecutives({ q: query, status, source })
        .then((payload) => {
          if (!cancelled) {
            setRows(payload.salesExecutives);
            setCounts(payload.counts);
            setError(null);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(message(err, "Unable to load Sales Executives."));
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, status, source, toast]);

  if (!user) return null;

  const sourceTabs: Array<{ id: SourceFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: counts?.all ?? 0 },
    { id: "HANDOVER", label: "Handed over", count: counts?.handover ?? 0 },
    { id: "SELF_ADDED", label: "Self added", count: counts?.selfAdded ?? 0 },
  ];

  return (
    <TeamLeadShell
      title="Sales Executives"
      user={user}
      actions={
        <button type="button" className={`${primaryButtonClass} px-4 py-2.5`} onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Sales Executive
        </button>
      }
    >
      <div className="space-y-4">
        <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-950/5">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 gap-1 overflow-x-auto">
              {sourceTabs.map((tab) => {
                const active = source === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSource(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      active ? "bg-violet-50 text-violet-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name or email"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </label>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                aria-label="Status"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {error ? <p className="m-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
          {rows === null && !error ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : null}

          {rows?.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-14 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <Users className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-900">No people match these filters</p>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Handed-over trainees and people you add yourself show up here.
              </p>
              <button type="button" className={`${secondaryButtonClass} mt-4`} onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Sales Executive
              </button>
            </div>
          ) : null}

          {rows && rows.length > 0 ? (
            <>
              <div className="hidden grid-cols-[minmax(0,1.4fr)_6.5rem_15.5rem] items-center gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase md:grid">
                <span>Person</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <li
                    key={`${row.kind}:${row.handoverId ?? row.id}`}
                    className="grid cursor-pointer grid-cols-1 gap-3 px-4 py-4 transition hover:bg-slate-50/80 md:grid-cols-[minmax(0,1.4fr)_6.5rem_15.5rem] md:items-center md:gap-4 md:px-5"
                    onClick={() => router.push(row.href)}
                  >
                    <div className="min-w-0">
                      <Link
                        href={row.href}
                        className="block truncate text-sm font-semibold text-slate-900 hover:text-violet-700"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {row.name}
                      </Link>
                      <p className="truncate text-xs text-slate-500">{row.email}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {row.tags.map((tag) => (
                          <span key={tag} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${tagClass(tag)}`}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="md:justify-self-start">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${row.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                        {row.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-start gap-2 md:justify-end"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="inline-flex h-9 min-w-[8.25rem] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        onClick={() => setRequestFor(row)}
                      >
                        Request course
                      </button>
                      <button
                        type="button"
                        className="inline-flex h-9 min-w-[4.25rem] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        onClick={() => setEditFor(row)}
                      >
                        Edit
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>

      {toast ? <p className="fixed right-4 bottom-4 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</p> : null}

      <CreateDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(name) => {
          setCreateOpen(false);
          setToast(`${name} added.`);
        }}
      />
      <RequestCourseDialog
        person={requestFor}
        onClose={() => setRequestFor(null)}
        onDone={(text) => {
          setRequestFor(null);
          setToast(text);
        }}
      />
      <EditDialog
        person={editFor}
        onClose={() => setEditFor(null)}
        onSaved={(text) => {
          setEditFor(null);
          setToast(text);
        }}
      />
    </TeamLeadShell>
  );
}

function CreateDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (name: string) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setError(null);
  }, [open]);

  const canSubmit = name.trim().length > 0 && email.trim().length > 0 && password.length >= 8;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await createSalesExecutive({ name: name.trim(), email: email.trim(), password });
      onCreated(name.trim());
    } catch (err: unknown) {
      setError(message(err, "Unable to create this account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Add Sales Executive"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButtonClass} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" disabled={busy || !canSubmit} className={primaryButtonClass} onClick={() => void submit()}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-sm leading-6 text-slate-500">
          Create a login for someone on your team. You only need their name, email, and password.
        </p>

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Full name"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Email</span>
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@company.com"
              type="email"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Password</span>
            <div className="relative">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-16 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              <button
                type="button"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {password.length > 0 && password.length < 8 ? (
              <p className="mt-1.5 text-xs text-amber-700">Use at least 8 characters.</p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-400">They’ll use this email and password to sign in.</p>
            )}
          </label>
        </div>

        {error ? <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p> : null}
      </div>
    </Dialog>
  );
}

function EditDialog({
  person,
  onClose,
  onSaved,
}: {
  person: SalesExecutiveRow | null;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!person) return;
    setName(person.name);
    setEmail(person.email);
    setPassword("");
    setShowPassword(false);
    setError(null);
  }, [person]);

  const canSubmit = name.trim().length > 0 && email.trim().length > 0 && (password.length === 0 || password.length >= 8);

  async function submit() {
    if (!person || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await updateSalesExecutive(person.id, {
        name: name.trim(),
        email: email.trim(),
        ...(password ? { password } : {}),
      });
      onSaved(password ? "Credentials updated." : "Details saved.");
    } catch (err: unknown) {
      setError(message(err, "Unable to save."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(person)}
      title="Edit credentials"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButtonClass} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" disabled={busy || !canSubmit} className={primaryButtonClass} onClick={() => void submit()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <p className="text-sm leading-6 text-slate-500">Update name, email, or set a new password.</p>
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Email</span>
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">Password</span>
            <div className="relative">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Leave blank to keep current password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-16 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              <button
                type="button"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {password.length > 0 && password.length < 8 ? (
              <p className="mt-1.5 text-xs text-amber-700">Use at least 8 characters.</p>
            ) : null}
          </label>
        </div>
        {error ? <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p> : null}
      </div>
    </Dialog>
  );
}

function RequestCourseDialog({
  person,
  onClose,
  onDone,
}: {
  person: SalesExecutiveRow | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [courses, setCourses] = useState<CatalogCourse[] | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!person) return;
    setSelected([]);
    setNotes("");
    setQuery("");
    setError(null);
    setCourses(null);
    salesCourseCatalog(person.id)
      .then((payload) => setCourses(payload.courses))
      .catch(() => setCourses([]));
  }, [person]);

  const search = query.trim().toLowerCase();
  const visible = useMemo(() => {
    return (courses ?? []).filter((course) => {
      if (!search) return true;
      return `${course.title} ${course.category}`.toLowerCase().includes(search);
    });
  }, [courses, search]);
  const availableCount = (courses ?? []).filter((course) => !course.unavailableReason).length;
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  function toggleCourse(courseId: string, locked: boolean) {
    if (locked) return;
    setSelected((current) =>
      current.includes(courseId) ? current.filter((id) => id !== courseId) : [...current, courseId],
    );
  }

  async function submit() {
    if (!person || selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await requestSalesCourses({
        salesExecutiveId: person.id,
        courseIds: selected,
        notes: notes.trim() || undefined,
      });
      onDone(`Requested ${result.created.length} course${result.created.length === 1 ? "" : "s"}.`);
    } catch (err: unknown) {
      setError(message(err, "Unable to request courses."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(person)}
      title="Request course"
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {selected.length === 0
              ? "Select at least one course"
              : `${selected.length} selected · Super Admin reviews before enrollment`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={secondaryButtonClass} onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || selected.length === 0}
              className={primaryButtonClass}
              onClick={() => void submit()}
            >
              {busy ? "Sending…" : "Send request"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {person ? (
          <div className="rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80">
            <p className="text-sm font-semibold text-slate-900">{person.name}</p>
            <p className="text-xs text-slate-500">{person.email}</p>
          </div>
        ) : null}

        <div>
          <div className="mb-2">
            <p className="text-sm font-medium text-slate-800">Courses</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {courses === null
                ? "Loading…"
                : `${availableCount} available${(courses ?? []).length - availableCount > 0 ? ` · ${(courses ?? []).length - availableCount} unavailable` : ""}`}
            </p>
          </div>

          <label className="relative mb-3 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search courses"
              className={`${fieldClass} pl-9`}
            />
          </label>

          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {courses === null ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-11 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <BookOpen className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-800">No courses match</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visible.map((course) => {
                  const locked = Boolean(course.unavailableReason);
                  const checked = selectedSet.has(course.id);
                  return (
                    <li key={course.id}>
                      <button
                        type="button"
                        disabled={locked}
                        title={course.unavailableReason ?? undefined}
                        onClick={() => toggleCourse(course.id, locked)}
                        className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition ${
                          locked
                            ? "cursor-not-allowed bg-slate-50/80"
                            : checked
                              ? "bg-violet-50/70 hover:bg-violet-50"
                              : "hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            locked
                              ? "border-slate-200 bg-slate-100"
                              : checked
                                ? "border-violet-600 bg-violet-600 text-white"
                                : "border-slate-300 bg-white"
                          }`}
                          aria-hidden
                        >
                          {checked && !locked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-sm font-medium ${locked ? "text-slate-400" : "text-slate-900"}`}>
                            {course.title}
                          </span>
                          {course.category ? (
                            <span className={`mt-0.5 block truncate text-xs ${locked ? "text-slate-400" : "text-slate-500"}`}>
                              {course.category}
                            </span>
                          ) : null}
                        </span>
                        {course.unavailableReason ? (
                          <span className="shrink-0 rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {course.unavailableReason}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-800">Note</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional note for Super Admin"
            className={fieldClass}
            rows={2}
          />
        </label>

        {error ? <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p> : null}
      </div>
    </Dialog>
  );
}
