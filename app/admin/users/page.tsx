"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AdminPageHeader } from "@/features/admin/page-header";
import {
  CreateUserDialog,
  addUserButtonClass,
  createUserSuccessMessage,
} from "@/features/admin/create-user-dialog";
import {
  DeleteUserDialog,
  USER_DELETED_MESSAGE,
  USER_DELETED_NOTICE_KEY,
  deleteUserButtonClass,
  type DeletableUser,
} from "@/features/admin/delete-user-dialog";
import {
  EditUserDialog,
  USER_UPDATED_MESSAGE,
  editUserButtonClass,
  type EditableUser,
} from "@/features/admin/edit-user-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/user-avatar";
import { getAdminUsers } from "@/lib/api/auth";
import { listTeamLeadOptions } from "@/lib/api/team-lead";
import { ApiClientError } from "@/lib/api/client";
import { useAdminChrome } from "@/components/admin-shell";
import { useAuth } from "@/providers/auth-provider";
import { canDeleteRole, canEditRole, type CreatableRole } from "@/lib/auth/create-user-schema";
import type { AdminUsersResponse } from "@/types/api";
import type { Role } from "@/types/domain";

const ROLE_BADGE: Record<string, string> = {
  SUPER_ADMIN: "bg-violet-50 text-violet-700",
  ADMIN: "bg-slate-100 text-slate-700",
  TRAINER: "bg-sky-50 text-sky-800",
  TRAINEE: "bg-emerald-50 text-emerald-800",
  TEAM_LEAD: "bg-amber-50 text-amber-800",
  SALES_EXECUTIVE: "bg-violet-50 text-violet-800",
};

function UsersDirectory() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { searchQuery } = useAdminChrome();
  const roleFilter = searchParams.get("role") as Role | null;
  const [users, setUsers] = useState<AdminUsersResponse["users"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DeletableUser | null>(null);
  const [pendingEdit, setPendingEdit] = useState<EditableUser | null>(null);
  const [traineeCounts, setTraineeCounts] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    if (sessionStorage.getItem(USER_DELETED_NOTICE_KEY) === "1") {
      sessionStorage.removeItem(USER_DELETED_NOTICE_KEY);
      setSuccess(USER_DELETED_MESSAGE);
    }
  }, []);

  useEffect(() => {
    getAdminUsers()
      .then((payload) => {
        setUsers(payload.users);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiClientError ? err.message : "Unable to load users");
      });
  }, []);

  useEffect(() => {
    if (roleFilter !== "TEAM_LEAD") {
      return;
    }
    listTeamLeadOptions()
      .then((payload) => setTraineeCounts(new Map(payload.teamLeads.map((lead) => [lead.id, lead.traineeCount]))))
      .catch(() => setTraineeCounts(new Map()));
  }, [roleFilter]);

  const visible = useMemo(() => {
    if (!users) {
      return [];
    }
    return users.filter((item) => {
      if (roleFilter && item.role !== roleFilter) {
        return false;
      }
      const needle = searchQuery.trim().toLowerCase();
      if (!needle) {
        return true;
      }
      return `${item.name} ${item.email} ${item.role}`.toLowerCase().includes(needle);
    });
  }, [roleFilter, searchQuery, users]);

  const title =
    roleFilter === "ADMIN"
      ? "Admins"
      : roleFilter === "TRAINER"
        ? "Trainers"
        : roleFilter === "TRAINEE"
          ? "Trainees"
          : roleFilter === "TEAM_LEAD"
            ? "Team Leads"
            : "Users";
  const addLabel =
    roleFilter === "ADMIN"
      ? "+ Add Admin"
      : roleFilter === "TRAINER"
        ? "+ Add Trainer"
        : roleFilter === "TRAINEE"
          ? "+ Add Trainee"
          : roleFilter === "TEAM_LEAD"
            ? "+ Add Team Lead"
            : "+ Add User";
  const subtitle =
    roleFilter === "ADMIN"
      ? "Platform admins who can review programs and manage trainers and trainees."
      : "People with access to the platform.";
  const defaultRole: CreatableRole =
    roleFilter === "TRAINER" || roleFilter === "ADMIN" || roleFilter === "TRAINEE" || roleFilter === "TEAM_LEAD"
      ? roleFilter
      : "TRAINEE";

  return (
    <>
      <AdminPageHeader
        title={title}
        subtitle={subtitle}
        actions={
          user ? (
            <button type="button" className={addUserButtonClass} onClick={() => setCreateOpen(true)}>
              {addLabel}
            </button>
          ) : null
        }
      />
      {success ? (
        <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">{success}</p>
      ) : null}
      {error ? <ErrorState message={error} /> : null}
      {users === null && !error ? <LoadingState /> : null}
      {users && visible.length === 0 ? (
        <EmptyState title="No people found" description="Try a different filter or search." />
      ) : null}
      {visible.length > 0 ? (
        <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_24px_rgba(15,23,42,0.05)] ring-1 ring-slate-950/5">
          <ul className="divide-y divide-slate-100">
            {visible.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-4">
                {item.role === "TRAINEE" ? (
                  <Link href={`/admin/trainees/${item.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <UserAvatar name={item.name} avatarUrl={item.avatarUrl} size="row" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="truncate text-sm text-slate-500">{item.email}</p>
                    </div>
                  </Link>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UserAvatar name={item.name} avatarUrl={item.avatarUrl} size="row" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                      <p className="truncate text-sm text-slate-500">{item.email}</p>
                    </div>
                  </div>
                )}
                <div className="flex shrink-0 items-center gap-2">
                  {roleFilter === "TEAM_LEAD" ? (
                    <span className="text-sm text-slate-600">{traineeCounts.get(item.id) ?? 0} trainees</span>
                  ) : null}
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium tracking-wide uppercase ${ROLE_BADGE[item.role] ?? "bg-slate-50 text-slate-600"}`}
                  >
                    {item.role.replaceAll("_", " ")}
                  </span>
                  {user && canEditRole(user.role, item.role) ? (
                    <button type="button" className={editUserButtonClass} onClick={() => setPendingEdit({ ...item, teamName: item.teamName })}>
                      Edit
                    </button>
                  ) : null}
                  {user && canDeleteRole(user.role, item.role) && user.id !== item.id ? (
                    <button type="button" className={deleteUserButtonClass} onClick={() => setPendingDelete(item)}>
                      Delete User
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {user ? (
        <CreateUserDialog
          open={createOpen}
          actorRole={user.role}
          defaultRole={defaultRole}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setUsers((current) => {
              const row = {
                id: created.id,
                name: created.name,
                email: created.email,
                role: created.role as Role,
                createdAt: created.createdAt,
                isActive: created.isActive,
                updatedAt: created.updatedAt,
                teamName: created.teamName ?? null,
              };
              return current ? [...current, row] : [row];
            });
            setSuccess(createUserSuccessMessage(created.role));
            setCreateOpen(false);
          }}
        />
      ) : null}
      <EditUserDialog
        user={pendingEdit}
        onClose={() => setPendingEdit(null)}
        onUpdated={(updated) => {
          setUsers((current) =>
            current?.map((row) =>
              row.id === updated.id
                ? {
                    ...row,
                    name: updated.name,
                    email: updated.email,
                    role: updated.role as Role,
                    avatarUrl: updated.avatarUrl ?? row.avatarUrl,
                    isActive: updated.isActive,
                    updatedAt: updated.updatedAt,
                    teamName: updated.teamName ?? row.teamName,
                  }
                : row,
            ) ?? null,
          );
          setSuccess(USER_UPDATED_MESSAGE);
          setPendingEdit(null);
        }}
      />
      <DeleteUserDialog
        user={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onDeleted={(userId) => {
          setUsers((current) => current?.filter((row) => row.id !== userId) ?? null);
          setSuccess(USER_DELETED_MESSAGE);
          setPendingDelete(null);
        }}
      />
    </>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <UsersDirectory />
    </Suspense>
  );
}
