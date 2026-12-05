"use client";

import { useMemo, useState } from "react";
import { MoreHorizontal, Plus, Search, Trash2, UserCheck, UserX, Users } from "lucide-react";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Users as UsersIcon } from "lucide-react";
import { UserAvatar } from "@/components/users/user-avatar";
import { api, errorMessage } from "@/lib/api/client";
import { fmtDateTime, fmtRelative } from "@/lib/dates";
import { useRoles, useUsers } from "@/lib/hooks/use-firestore";
import type { UserDoc } from "@/lib/types";
import { CredentialsDialog, type Credentials } from "./credentials-dialog";
import { CreateUserDialog, EditUserSheet, ResetPasswordDialog } from "./user-form-dialogs";

type StatusFilter = "active" | "disabled" | "deleted" | "all";
const col = columnHelper<UserDoc>();

export function UsersAdmin() {
  const users = useUsers();
  const roles = useRoles();
  const me = useMe();
  const { can } = useCan();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserDoc | null>(null);
  const [resetting, setResetting] = useState<UserDoc | null>(null);
  const [toggling, setToggling] = useState<UserDoc | null>(null);
  const [deleting, setDeleting] = useState<UserDoc | null>(null);
  const [creds, setCreds] = useState<Credentials | null>(null);
  const [busy, setBusy] = useState(false);

  const roleName = useMemo(() => {
    const m = new Map(roles.data.map((r) => [r.id, r.name]));
    return (id: string) => m.get(id) ?? "—";
  }, [roles.data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.data.filter(
      (u) =>
        (status === "all" ? u.status !== "deleted" : u.status === status) &&
        (!q ||
          [u.fullName, u.email, u.designation, u.department].some((f) =>
            f?.toLowerCase().includes(q),
          )),
    );
  }, [users.data, search, status]);

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("fullName", {
          header: "Name",
          sortFn: "text",
          cell: ({ row }) => {
            const u = row.original;
            return (
              <div className="flex items-center gap-3">
                <UserAvatar name={u.fullName} color={u.avatarColor} src={u.photoURL} />
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {u.fullName}
                    {u.id === me.id && (
                      <span className="text-muted-foreground font-normal"> (you)</span>
                    )}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">{u.email}</p>
                </div>
              </div>
            );
          },
        }),
        col.accessor((u) => u.designation ?? "", {
          id: "designation",
          header: "Designation",
          sortFn: "text",
          cell: ({ row }) => (
            <div className="text-sm">
              <p>{row.original.designation || "—"}</p>
              <p className="text-muted-foreground text-xs">{row.original.department}</p>
            </div>
          ),
        }),
        col.accessor((u) => (u.isSuperAdmin ? "Super Admin" : roleName(u.roleId)), {
          id: "role",
          header: "Role",
          sortFn: "text",
          cell: ({ row, getValue }) => {
            const u = row.original;
            const overrides = Object.keys(u.permissionOverrides ?? {}).length;
            return (
              <div className="flex items-center gap-1.5">
                <Badge variant={u.isSuperAdmin ? "default" : "secondary"}>
                  {getValue() as string}
                </Badge>
                {overrides > 0 && !u.isSuperAdmin && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge
                        variant="outline"
                        className="border-amber-300 text-amber-700 dark:text-amber-400"
                      >
                        +{overrides}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>Custom overrides on {overrides} module(s)</TooltipContent>
                  </Tooltip>
                )}
              </div>
            );
          },
        }),
        col.accessor("status", {
          header: "Status",
          cell: ({ row }) => {
            const u = row.original;
            if (u.status === "deleted")
              return (
                <Badge
                  variant="outline"
                  className="h-5 rounded-md border-transparent bg-red-50 px-1.5 text-[11px] text-red-700 dark:bg-red-500/15 dark:text-red-300"
                >
                  Deleted
                </Badge>
              );
            if (u.status === "disabled") return <Badge variant="outline">Disabled</Badge>;
            if (u.mustChangePassword)
              return (
                <Badge
                  variant="outline"
                  className="h-5 rounded-md border-transparent bg-sky-50 px-1.5 text-[11px] text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                >
                  Invited
                </Badge>
              );
            return (
              <Badge
                variant="outline"
                className="h-5 rounded-md border-transparent bg-emerald-50 px-1.5 text-[11px] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                Active
              </Badge>
            );
          },
        }),
        col.accessor((u) => u.lastLoginAt?.toMillis() ?? 0, {
          id: "lastLogin",
          header: "Last sign-in",
          sortFn: "basic",
          cell: ({ row }) =>
            row.original.lastLoginAt ? (
              <span className="text-sm" title={fmtDateTime(row.original.lastLoginAt)}>
                {fmtRelative(row.original.lastLoginAt)}
              </span>
            ) : (
              <span className="text-muted-foreground text-sm">Never</span>
            ),
        }),
        col.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          cell: ({ row }) => {
            const u = row.original;
            const self = u.id === me.id;
            const canEdit = can("users", "edit") && (!u.isSuperAdmin || me.isSuperAdmin);
            const canReset =
              can("users", "resetPassword") && !self && (!u.isSuperAdmin || me.isSuperAdmin);
            const canToggle = can("users", "disable") && !self && !u.isSuperAdmin;
            const canDelete = me.isSuperAdmin && !self && !u.isSuperAdmin;
            if (u.status === "deleted") return null;
            if (!canEdit && !canReset && !canToggle && !canDelete) return null;
            return (
              <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Actions for ${u.fullName}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canEdit && (
                      <DropdownMenuItem onSelect={() => setEditing(u)}>
                        Edit & permissions
                      </DropdownMenuItem>
                    )}
                    {canReset && (
                      <DropdownMenuItem onSelect={() => setResetting(u)}>
                        Reset password
                      </DropdownMenuItem>
                    )}
                    {canToggle && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant={u.status === "active" ? "destructive" : "default"}
                          onSelect={() => setToggling(u)}
                        >
                          {u.status === "active" ? <UserX /> : <UserCheck />}
                          {u.status === "active" ? "Disable" : "Enable"}
                        </DropdownMenuItem>
                      </>
                    )}
                    {canDelete && (
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(u)}>
                        <Trash2 /> Delete user
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          },
        }),
      ]),
    [me, can, roleName],
  );

  async function confirmToggle() {
    if (!toggling) return;
    const next = toggling.status === "active" ? "disabled" : "active";
    setBusy(true);
    try {
      await api(`/api/users/${toggling.id}/status`, { body: { status: next } });
      toast.success(`${toggling.fullName} ${next === "disabled" ? "disabled" : "enabled"}.`);
      setToggling(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        icon={UsersIcon}
        tone="indigo"
        title="Users"
        description="Create accounts and decide, module by module, what each person can see and do."
        actions={
          can("users", "create") && (
            <Button onClick={() => setCreating(true)} disabled={roles.data.length === 0}>
              <Plus /> Create user
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-sm flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search name, email, department…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users"
          />
        </div>
        <ToggleGroup
          type="single"
          variant="outline"
          value={status}
          onValueChange={(v) => v && setStatus(v as StatusFilter)}
          aria-label="Filter by status"
        >
          <ToggleGroupItem value="active">Active</ToggleGroupItem>
          <ToggleGroupItem value="disabled">Disabled</ToggleGroupItem>
          {me.isSuperAdmin && <ToggleGroupItem value="deleted">Deleted</ToggleGroupItem>}
          <ToggleGroupItem value="all">All</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {users.error ? (
        <EmptyState icon={Users} title="Couldn't load users" description={users.error.message} />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={users.loading}
          getRowId={(u) => u.id}
          onRowClick={
            can("users", "edit")
              ? (u) =>
                  u.status !== "deleted" && (!u.isSuperAdmin || me.isSuperAdmin) && setEditing(u)
              : undefined
          }
          rowClassName={(u) => (u.status !== "active" ? "opacity-60" : undefined)}
          empty={
            <EmptyState
              icon={Users}
              title={search ? "No users match your search" : "No users here"}
              description={search ? "Try a different name or email." : undefined}
              action={
                !search &&
                can("users", "create") && (
                  <Button onClick={() => setCreating(true)}>
                    <Plus /> Create user
                  </Button>
                )
              }
            />
          }
        />
      )}

      <CreateUserDialog
        open={creating}
        onOpenChange={setCreating}
        roles={roles.data}
        onCreated={setCreds}
      />
      <EditUserSheet
        user={editing}
        roles={roles.data}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      <ResetPasswordDialog
        user={resetting}
        onOpenChange={(o) => !o && setResetting(null)}
        onDone={setCreds}
      />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} />
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.fullName ?? "user"}?`}
        description={
          <>
            Their sign-in is removed permanently and they leave every project (projects they manage
            move to you). Their name stays in history, reports and the audit log.
          </>
        }
        typeToConfirm={deleting?.email}
        confirmLabel="Delete user"
        successMessage={`${deleting?.fullName} deleted.`}
        onConfirm={() => api(`/api/users/${deleting!.id}`, { method: "DELETE" })}
      />

      <AlertDialog open={!!toggling} onOpenChange={(o) => !o && setToggling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {toggling?.status === "active"
                ? `Disable ${toggling?.fullName}?`
                : `Enable ${toggling?.fullName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {toggling?.status === "active"
                ? "They'll be signed out immediately and can't sign in. Their history and reports are kept."
                : "They'll be able to sign in again with their existing password."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmToggle();
              }}
              className={
                toggling?.status === "active"
                  ? "bg-destructive hover:bg-destructive/90 text-white"
                  : undefined
              }
            >
              {toggling?.status === "active" ? "Disable" : "Enable"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
