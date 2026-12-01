"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { breadcrumbsForPath } from "@/lib/navigation/breadcrumbs";
import { useAuth } from "@/providers/auth-provider";

const TRAIL_KEY = "lms:path-trail";

function readTrail(): string[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(TRAIL_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.startsWith("/"));
  } catch {
    return [];
  }
}

function writeTrail(trail: string[]) {
  sessionStorage.setItem(TRAIL_KEY, JSON.stringify(trail.slice(-20)));
}

export function PageBreadcrumb({ entityLabel, className = "mb-3" }: { entityLabel?: string; className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const here = query ? `${pathname}?${query}` : pathname;
  const { user } = useAuth();
  const crumbs = breadcrumbsForPath(pathname, entityLabel).map((crumb) =>
    user?.role === "SUPER_ADMIN" && crumb.href === "/admin/trainees"
      ? { ...crumb, href: "/admin/users?role=TRAINEE" }
      : crumb,
  );

  useEffect(() => {
    const trail = readTrail();
    if (trail[trail.length - 1] === here) return;
    writeTrail([...trail, here]);
  }, [here]);

  if (crumbs.length < 2) {
    return null;
  }

  const parent = crumbs[crumbs.length - 2];
  const current = crumbs[crumbs.length - 1];
  if (!parent || !current) {
    return null;
  }

  function goBack() {
    const earlier = readTrail().filter((path) => path.split("?")[0] !== pathname);
    const previous = earlier[earlier.length - 1];
    writeTrail(earlier);
    router.push(previous ?? parent.href);
  }

  return (
    <nav aria-label="Breadcrumb" className={`flex flex-wrap items-center gap-1 text-sm ${className}`}>
      <button
        type="button"
        onClick={goBack}
        className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 font-medium text-violet-700 transition duration-150 hover:bg-violet-50 hover:text-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        <span>Back</span>
      </button>
      <span className="px-1 text-slate-300" aria-hidden>
        |
      </span>
      <ol className="flex min-w-0 flex-wrap items-center gap-1 text-slate-500">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.href} className="flex min-w-0 items-center gap-1">
              {index > 0 ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden /> : null}
              {last ? (
                <span className="truncate font-medium text-slate-700" aria-current="page">
                  {current.label}
                </span>
              ) : (
                <Link href={crumb.href} className="truncate hover:text-violet-700">
                  {crumb.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
