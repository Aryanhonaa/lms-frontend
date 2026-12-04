"use client";

import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppLogoIcon } from "@/components/learn-lab-logo";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  PanelLeft,
  Search,
  Settings,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { UserAvatar } from "@/components/user-avatar";
import { listAdminPrograms } from "@/lib/api/programs";
import { pendingCourseRequestCount } from "@/lib/api/sales-executives";
import { useAuth } from "@/providers/auth-provider";
import type { ProgramSummary } from "@/types/program";

type AdminChromeValue = {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
};

const AdminChromeContext = createContext<AdminChromeValue>({
  searchQuery: "",
  setSearchQuery: () => undefined,
});

export function useAdminChrome(): AdminChromeValue {
  return useContext(AdminChromeContext);
}

type NavChild = { href: string; label: string };
type NavItem = {
  href: string;
  label: string;
  hint?: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  children?: readonly NavChild[];
};
type NavSection = {
  id: string;
  label: string;
  items: NavItem[];
};

const SUPER_ADMIN_NAV: NavSection[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", hint: "Today across the academy", icon: LayoutDashboard, exact: true },
      { href: "/admin/calendar", label: "Calendar", hint: "Sessions and deadlines", icon: CalendarDays },
    ],
  },
  {
    id: "training",
    label: "Training",
    items: [
      { href: "/admin/courses", label: "Courses", hint: "Published and in review", icon: BookOpen },
      { href: "/admin/given-assignments", label: "Trainer assignments", hint: "Tasks trainers have set", icon: ListChecks },
      { href: "/admin/approvals", label: "Material Approvals", hint: "Courses waiting for review", icon: ClipboardCheck },
      { href: "/admin/course-requests", label: "Course Requests", hint: "Sales Executive course access", icon: ClipboardCheck },
      { href: "/admin/batch-tracker", label: "Batch Tracker", hint: "Runs, courses, and progress", icon: BarChart3 },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      {
        href: "/admin/users",
        label: "Users",
        hint: "Admins, trainers, trainees, team leads",
        icon: Users,
        children: [
          { href: "/admin/users", label: "All users" },
          { href: "/admin/users?role=ADMIN", label: "Admins" },
          { href: "/admin/users?role=TRAINER", label: "Trainers" },
          { href: "/admin/users?role=TRAINEE", label: "Trainees" },
          { href: "/admin/users?role=TEAM_LEAD", label: "Team Leads" },
          { href: "/admin/users?role=SALES_EXECUTIVE", label: "Sales Executives" },
        ],
      },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      { href: "/admin/usage", label: "App Usage", hint: "Who has been active", icon: Clock3 },
      { href: "/admin/leaderboard", label: "Leaderboard", hint: "Top performers", icon: GraduationCap },
      { href: "/admin/certificates", label: "Certificates", hint: "Issued and eligible", icon: Award },
    ],
  },
  {
    id: "updates",
    label: "Updates",
    items: [
      { href: "/admin/announcements", label: "Announcements", hint: "Posts to the academy", icon: Megaphone },
      { href: "/admin/feedback", label: "Feedback", hint: "Trainee and team lead reviews", icon: MessageSquare },
    ],
  },
];

const ADMIN_NAV: NavSection[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", hint: "Today across the academy", icon: LayoutDashboard, exact: true },
      { href: "/admin/calendar", label: "Calendar", hint: "Sessions and deadlines", icon: CalendarDays },
    ],
  },
  {
    id: "training",
    label: "Training",
    items: [
      { href: "/admin/courses", label: "Programs", hint: "Published and in review", icon: BookOpen },
      { href: "/admin/given-assignments", label: "Trainer assignments", hint: "Tasks trainers have set", icon: ListChecks },
      { href: "/admin/approvals", label: "Approvals", hint: "Courses waiting for review", icon: ClipboardCheck },
      { href: "/admin/batch-tracker", label: "Batch Tracker", hint: "Runs, courses, and progress", icon: BarChart3 },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      { href: "/admin/trainers", label: "Trainers", hint: "People who teach", icon: GraduationCap },
      { href: "/admin/trainees", label: "Trainees", hint: "People in training", icon: Users },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      { href: "/admin/usage", label: "App Usage", hint: "Who has been active", icon: Clock3 },
      { href: "/admin/leaderboard", label: "Leaderboard", hint: "Top performers", icon: Trophy },
    ],
  },
];

const SETTINGS_NAV: NavItem = { href: "/admin/settings", label: "Settings", hint: "Academy settings", icon: Settings };

const SUPER_ADMIN_ONLY_PREFIXES = [
  "/admin/users",
  "/admin/announcements",
  "/admin/feedback",
  "/admin/certificates",
  "/admin/course-requests",
];

function isActivePath(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isActiveChild(href: string, pathname: string, role: string | null): boolean {
  const queryIndex = href.indexOf("?");
  const path = queryIndex === -1 ? href : href.slice(0, queryIndex);
  if (path !== pathname) {
    return false;
  }
  const expectedRole = queryIndex === -1 ? null : new URLSearchParams(href.slice(queryIndex)).get("role");
  return expectedRole === role;
}

function AdminNavItem({
  item,
  pathname,
  roleFilter,
  collapsed,
  usersOpen,
  approvalCount,
  onToggleUsers,
}: {
  item: NavItem;
  pathname: string;
  roleFilter: string | null;
  collapsed: boolean;
  usersOpen: boolean;
  approvalCount: number;
  onToggleUsers: () => void;
}) {
  const Icon = item.icon;
  const active = isActivePath(pathname, item.href, item.exact);
  const children = item.children;
  const itemClass = `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition duration-150 ${
    active ? "bg-white font-medium text-violet-800 shadow-sm ring-1 ring-violet-100" : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
  } ${collapsed ? "lg:justify-center lg:px-0" : ""}`;
  const badgeText = approvalCount > 99 ? "99+" : String(approvalCount);
  const title = collapsed
    ? approvalCount > 0
      ? `${item.label} (${badgeText})`
      : item.hint
        ? `${item.label} — ${item.hint}`
        : item.label
    : item.hint;

  if (children && children.length > 0) {
    if (collapsed) {
      return (
        <Link href={item.href} title={title} aria-current={active ? "page" : undefined} className={itemClass}>
          <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-violet-700" : "text-slate-500"}`} strokeWidth={1.75} />
          <span className="lg:hidden">{item.label}</span>
        </Link>
      );
    }
    return (
      <div>
        <button type="button" className={`${itemClass} w-full`} aria-expanded={usersOpen} onClick={onToggleUsers}>
          <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-violet-700" : "text-slate-500"}`} strokeWidth={1.75} />
          <span className="flex-1 text-left">{item.label}</span>
          <ChevronDown className={`h-4 w-4 transition ${usersOpen ? "rotate-180" : ""}`} />
        </button>
        {usersOpen ? (
          <div className="mt-1 ml-4 space-y-0.5 border-l border-slate-200 pl-3">
            {children.map((child) => {
              const childActive = isActiveChild(child.href, pathname, roleFilter);
              return (
                <Link
                  key={child.href}
                  href={child.href}
                  aria-current={childActive ? "page" : undefined}
                  className={`block rounded-lg px-2.5 py-1.5 text-sm ${
                    childActive ? "bg-white font-medium text-violet-800 shadow-sm" : "text-slate-500 hover:bg-white/80 hover:text-slate-900"
                  }`}
                >
                  {child.label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <Link href={item.href} title={title} aria-current={active ? "page" : undefined} className={itemClass}>
      {active ? (
        <span className={`absolute top-1/2 left-0 h-5 w-1 -translate-y-1/2 rounded-r-full bg-violet-600 ${collapsed ? "lg:hidden" : ""}`} aria-hidden />
      ) : null}
      <span className="relative shrink-0">
        <Icon className={`h-[18px] w-[18px] ${active ? "text-violet-700" : "text-slate-500 group-hover:text-slate-700"}`} strokeWidth={1.75} />
        {approvalCount > 0 && collapsed ? (
          <span className="absolute -top-1 -right-1 hidden h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-[#eef0f5] lg:block" />
        ) : null}
      </span>
      <span className={`min-w-0 flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
      {approvalCount > 0 ? (
        <span className={`rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold leading-4 text-white ${collapsed ? "lg:hidden" : ""}`}>
          {badgeText}
        </span>
      ) : null}
    </Link>
  );
}

function isDesktop(): boolean {
  return window.matchMedia("(min-width: 1024px)").matches;
}

export function AdminShell({
  children,
}: {
  children: ReactNode;
  title?: string;
  user?: unknown;
  actions?: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const roleFilter = searchParams.get("role");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarReady, setSidebarReady] = useState(false);
  const [usersOpen, setUsersOpen] = useState(pathname.startsWith("/admin/users"));
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [submitted, setSubmitted] = useState<ProgramSummary[]>([]);
  const [pendingCourseRequests, setPendingCourseRequests] = useState(0);
  const navSections = user?.role === "ADMIN" ? ADMIN_NAV : SUPER_ADMIN_NAV;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCollapsed(sessionStorage.getItem("lms-admin-sidebar") === "1");
      setSidebarReady(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!sidebarReady) {
      return;
    }
    sessionStorage.setItem("lms-admin-sidebar", collapsed ? "1" : "0");
  }, [collapsed, sidebarReady]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setSidebarOpen(false);
      setProfileOpen(false);
      setNotificationsOpen(false);
      setUsersOpen(pathname.startsWith("/admin/users"));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    if (user?.role !== "ADMIN") {
      return;
    }
    if (SUPER_ADMIN_ONLY_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      router.replace("/admin");
    }
  }, [pathname, router, user?.role]);

  useEffect(() => {
    let cancelled = false;
    listAdminPrograms("SUBMITTED")
      .then((payload) => {
        if (!cancelled) {
          setSubmitted(payload.programs);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubmitted([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") {
      return;
    }
    let cancelled = false;
    pendingCourseRequestCount()
      .then((payload) => {
        if (!cancelled) {
          setPendingCourseRequests(payload.count);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPendingCourseRequests(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, user?.role]);

  const chromeValue = useMemo(() => ({ searchQuery, setSearchQuery }), [searchQuery]);

  const onMenuClick = useCallback(() => {
    if (isDesktop()) {
      setCollapsed((open) => !open);
      return;
    }
    setSidebarOpen(true);
  }, []);

  if (!user) {
    return null;
  }

  return (
    <AdminChromeContext.Provider value={chromeValue}>
      <div className="flex h-dvh overflow-hidden bg-[#f6f7fb] text-slate-900">
        {sidebarOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}

        <aside
          className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-[272px] shrink-0 flex-col border-r border-slate-200/80 bg-[#eef0f5] transition-[width,transform] duration-200 ease-out lg:static lg:h-full ${
            collapsed ? "lg:w-[80px]" : "lg:w-[272px]"
          } ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className={`flex items-center gap-3 border-b border-slate-200/70 px-4 py-4 ${collapsed ? "lg:justify-center lg:px-3" : ""}`}>
            <AppLogoIcon size={40} />
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-sm font-semibold tracking-tight text-slate-900">Learn Lab</p>
              <p className="mt-0.5 inline-flex items-center rounded-md bg-violet-100/80 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-violet-700 uppercase">
                {user.role === "ADMIN" ? "Admin" : "Super Admin"}
              </p>
            </div>
            <button
              type="button"
              className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-white lg:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label={user.role === "ADMIN" ? "Admin" : "Super Admin"}>
            {navSections.map((section) => (
              <div key={section.id}>
                <p
                  className={`mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase ${
                    collapsed ? "lg:px-0 lg:text-center" : ""
                  }`}
                >
                  <span className={collapsed ? "lg:hidden" : ""}>{section.label}</span>
                  <span className={`hidden ${collapsed ? "lg:inline" : ""}`} aria-hidden>
                    ·
                  </span>
                </p>
                <ul className="space-y-0.5">
                  {section.items.map((item) => (
                    <li key={item.href}>
                      <AdminNavItem
                        item={item}
                        pathname={pathname}
                        roleFilter={roleFilter}
                        collapsed={collapsed}
                        usersOpen={usersOpen}
                        approvalCount={
                          item.href === "/admin/approvals"
                            ? submitted.length
                            : item.href === "/admin/course-requests"
                              ? pendingCourseRequests
                              : 0
                        }
                        onToggleUsers={() => setUsersOpen((open) => !open)}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className="space-y-1 border-t border-slate-200/80 px-3 py-3">
            <Link
              href={SETTINGS_NAV.href}
              title={collapsed ? SETTINGS_NAV.label : SETTINGS_NAV.hint}
              aria-current={isActivePath(pathname, SETTINGS_NAV.href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition duration-150 ${
                isActivePath(pathname, SETTINGS_NAV.href)
                  ? "bg-white font-medium text-violet-800 shadow-sm ring-1 ring-violet-100"
                  : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
              } ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
            >
              <Settings className={`h-[18px] w-[18px] shrink-0 ${isActivePath(pathname, SETTINGS_NAV.href) ? "text-violet-700" : ""}`} strokeWidth={1.75} />
              <span className={collapsed ? "lg:hidden" : ""}>{SETTINGS_NAV.label}</span>
            </Link>
            <button
              type="button"
              className={`hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 transition duration-150 hover:bg-white/80 hover:text-slate-900 lg:flex ${
                collapsed ? "justify-center px-0" : ""
              }`}
              onClick={() => setCollapsed((open) => !open)}
              aria-pressed={collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <PanelLeft className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
              <span className={collapsed ? "lg:hidden" : ""}>Collapse</span>
            </button>
            <SignOutButton
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-white/80 hover:text-slate-900 ${
                collapsed ? "lg:justify-center lg:px-0" : ""
              }`}
            >
              <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
              <span className={collapsed ? "lg:hidden" : ""}>Log out</span>
            </SignOutButton>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b border-slate-200/70 bg-white/90 px-4 py-3 backdrop-blur-md md:px-6">
            <button
              type="button"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-50"
              onClick={onMenuClick}
              aria-label={sidebarOpen || !collapsed ? "Toggle sidebar" : "Open menu"}
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" />
            </button>

            <form
              className="mx-auto flex w-full max-w-xl items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm shadow-inner"
              onSubmit={(event) => {
                event.preventDefault();
                if (pathname !== "/admin") {
                  router.push("/admin");
                }
              }}
            >
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search courses, people, or activity"
                className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />
            </form>

            <div className="relative">
              <button
                type="button"
                className="relative rounded-full p-2 text-slate-600 hover:bg-slate-50"
                aria-label="Notifications"
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setProfileOpen(false);
                }}
              >
                <Bell className="h-5 w-5" />
                {submitted.length > 0 ? (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
                ) : null}
              </button>
              {notificationsOpen ? (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-950/5">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <p className="text-sm font-medium text-slate-900">Notifications</p>
                    <p className="text-xs text-slate-500">{submitted.length} programs waiting for review</p>
                  </div>
                  {submitted.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-slate-500">You are all caught up.</p>
                  ) : (
                    <ul className="max-h-72 divide-y divide-slate-100 overflow-auto">
                      {submitted.slice(0, 5).map((program) => (
                        <li key={program.id}>
                          <Link
                            href="/admin/approvals"
                            className="block px-4 py-3 text-sm hover:bg-slate-50"
                            onClick={() => setNotificationsOpen(false)}
                          >
                            <p className="font-medium text-slate-900">{program.title}</p>
                            <p className="mt-0.5 text-xs text-slate-500">Submitted by {program.createdBy.name}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 hover:bg-slate-50"
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
              >
                <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="md" />
                <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
              </button>
              {profileOpen ? (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-950/5">
                  <p className="px-2 text-sm font-medium text-slate-900">{user.name}</p>
                  <p className="px-2 text-xs text-slate-500">{user.email}</p>
                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-2">
                    {user.role === "SUPER_ADMIN" || user.role === "ADMIN" ? (
                      <Link
                        href="/admin/settings"
                        className="block rounded-xl px-3 py-2 text-sm text-slate-600 transition duration-150 hover:bg-slate-50"
                        onClick={() => setProfileOpen(false)}
                      >
                        Settings
                      </Link>
                    ) : null}
                    <SignOutButton className="w-full rounded-xl px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50">
                      Sign out
                    </SignOutButton>
                  </div>
                </div>
              ) : null}
            </div>
          </header>

          <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </AdminChromeContext.Provider>
  );
}
