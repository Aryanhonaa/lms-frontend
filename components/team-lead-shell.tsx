"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeft,
  User,
  Users,
  X,
} from "lucide-react";
import { AppLogoIcon } from "@/components/learn-lab-logo";
import { NotificationBell } from "@/components/notification-bell";
import { PageBreadcrumb } from "@/components/page-breadcrumb";
import { SignOutButton } from "@/components/sign-out-button";
import { UserAvatar, formatRoleLabel } from "@/components/user-avatar";
import { useAuth } from "@/providers/auth-provider";
import type { AuthUser } from "@/types/api";

type NavItem = {
  href: string;
  label: string;
  hint: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
};

const NAV: Array<{ id: string; label: string; items: NavItem[] }> = [
  {
    id: "overview",
    label: "Overview",
    items: [{ href: "/team-lead", label: "Dashboard", hint: "Your trainees at a glance", icon: LayoutDashboard, exact: true }],
  },
  {
    id: "people",
    label: "People & courses",
    items: [
      { href: "/team-lead/sales-executives", label: "Sales Executives", hint: "Handed over and self added", icon: Users },
      { href: "/team-lead/courses", label: "Courses", hint: "Read approved materials", icon: BookOpen },
    ],
  },
  {
    id: "updates",
    label: "Updates",
    items: [{ href: "/team-lead/feedback", label: "My Feedback", hint: "Status and replies", icon: MessageSquare }],
  },
];

function isActivePath(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TeamLeadShell({
  title,
  user: userProp,
  actions,
  hideHeader = false,
  crumbLabel,
  children,
}: {
  title: string;
  user: AuthUser;
  actions?: ReactNode;
  hideHeader?: boolean;
  crumbLabel?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { user: authUser } = useAuth();
  const user = authUser ?? userProp;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setSidebarOpen(false));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  const onMenuClick = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed((open) => !open);
      return;
    }
    setSidebarOpen(true);
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-[#f6f7fb] text-slate-900">
      {sidebarOpen ? (
        <button type="button" className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-[272px] shrink-0 flex-col border-r border-slate-200/80 bg-[#eef0f5] transition-[width,transform] duration-200 ease-out lg:static lg:h-full ${
          collapsed ? "lg:w-[80px]" : "lg:w-[272px]"
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className={`flex items-center gap-3 border-b border-slate-200/70 px-4 py-4 ${collapsed ? "lg:justify-center lg:px-3" : ""}`}>
          <AppLogoIcon size={40} />
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
              {user.teamName?.trim() || "Learn Lab"}
            </p>
            <p className="mt-0.5 inline-flex items-center rounded-md bg-violet-100/80 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-violet-700 uppercase">
              Team Lead
            </p>
          </div>
          <button type="button" className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-white lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Team Lead">
          {NAV.map((section) => (
            <div key={section.id}>
              <p className={`mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase ${collapsed ? "lg:text-center" : ""}`}>
                <span className={collapsed ? "lg:hidden" : ""}>{section.label}</span>
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActivePath(pathname, item.href, item.exact);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={item.hint}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition duration-150 ${
                          active ? "bg-white font-medium text-violet-800 shadow-sm ring-1 ring-violet-100" : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                        } ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                      >
                        {active ? <span className="absolute top-1/2 left-0 h-5 w-1 -translate-y-1/2 rounded-r-full bg-violet-600" aria-hidden /> : null}
                        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-violet-700" : "text-slate-500"}`} strokeWidth={1.75} />
                        <span className={`min-w-0 flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-slate-200/80 px-3 py-3">
          <button
            type="button"
            className={`hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-white/80 lg:flex ${collapsed ? "justify-center px-0" : ""}`}
            onClick={() => setCollapsed((open) => !open)}
          >
            <PanelLeft className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className={collapsed ? "lg:hidden" : ""}>Collapse</span>
          </button>
          <SignOutButton className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-white/80 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span className={collapsed ? "lg:hidden" : ""}>Log out</span>
          </SignOutButton>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b border-slate-200/70 bg-white/90 px-4 py-3 backdrop-blur-md md:px-6">
          <button type="button" className="rounded-xl p-2 text-slate-600 hover:bg-slate-50" onClick={onMenuClick} aria-label="Toggle sidebar">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-700">
              {user.teamName?.trim() ? user.teamName.trim() : "Read-only training record"}
            </p>
            {user.teamName?.trim() ? (
              <p className="truncate text-xs text-slate-500">Team Lead · read-only training record</p>
            ) : null}
          </div>
          <NotificationBell role="team-lead" allHref="/team-lead" />
          <div className="relative" ref={profileRef}>
            <button type="button" className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-slate-50" onClick={() => setProfileOpen((open) => !open)}>
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} />
              <span className="hidden text-left sm:block">
                <span className="block truncate text-sm font-medium text-slate-900">{user.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {user.teamName?.trim() ? user.teamName.trim() : formatRoleLabel(user.role)}
                </span>
              </span>
              <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
            </button>
            {profileOpen ? (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-950/5">
                <p className="px-2 text-sm font-medium">{user.name}</p>
                <p className="px-2 text-xs text-slate-500">{user.email}</p>
                {user.teamName?.trim() ? (
                  <p className="mt-1 px-2 text-xs font-medium text-violet-700">{user.teamName.trim()}</p>
                ) : null}
                <p className="mt-1 flex items-center gap-1 px-2 text-xs text-slate-400"><User className="h-3.5 w-3.5" /> {formatRoleLabel(user.role)}</p>
                <div className="mt-3 border-t border-slate-100 pt-2">
                  <SignOutButton className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
                    <LogOut className="h-4 w-4" /> Log out
                  </SignOutButton>
                </div>
              </div>
            ) : null}
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-8">
          {!hideHeader ? (
            <div className="mb-6">
              <PageBreadcrumb entityLabel={crumbLabel} />
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h1 className="text-[1.65rem] font-semibold tracking-tight text-slate-900">{title}</h1>
                {actions}
              </div>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
