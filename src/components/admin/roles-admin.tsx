"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ShieldCheck as ShieldCheckIcon } from "lucide-react";
import { api, errorMessage } from "@/lib/api/client";
import { useRoles, useUsers } from "@/lib/hooks/use-firestore";
import { PRESETS, normalize, type PermissionMap } from "@/lib/permissions";
import { roleSchema, type RoleInput } from "@/lib/schemas/roles";
import type { RoleDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PermissionMatrix } from "./permission-matrix";

export function RolesAdmin() {
  const roles = useRoles();
  const users = useUsers();
  const { can } = useCan();
  const canEdit = can("roles", "edit");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const selected = roles.data.find((r) => r.id === selectedId) ?? roles.data[0] ?? null;
  const countFor = (id: string) =>
    users.data.filter((u) => u.roleId === id && !u.isSuperAdmin).length;

  return (
    <>
      <PageHeader
        icon={ShieldCheckIcon}
        tone="violet"
        title="Roles"
        description="Role templates define default access. Users can also have individual overrides."
        actions={
          canEdit && (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New role
            </Button>
          )
        }
      />
      {roles.error ? (
        <EmptyState
          icon={ShieldCheck}
          title="Couldn't load roles"
          description={roles.error.message}
        />
      ) : roles.loading ? (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      ) : roles.data.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No roles yet"
          description="Run npm run seed:superadmin to create the default Admin, Staff and Employee roles."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <Card className="h-fit py-2">
            <CardContent className="px-2">
              <nav className="flex flex-col gap-1" aria-label="Roles">
                {roles.data.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={cn(
                      "hover:bg-muted flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                      selected?.id === r.id && "bg-muted font-medium",
                    )}
                  >
                    <span className="truncate">{r.name}</span>
                    <span className="text-muted-foreground text-xs">{countFor(r.id)}</span>
                  </button>
                ))}
              </nav>
            </CardContent>
          </Card>
          {selected && (
            <RoleEditor
              key={selected.id + String(selected.updatedAt?.toMillis?.())}
              role={selected}
              canEdit={canEdit}
              userCount={countFor(selected.id)}
            />
          )}
        </div>
      )}
      <CreateRoleDialog open={creating} onOpenChange={setCreating} onCreated={setSelectedId} />
    </>
  );
}

function RoleEditor({
  role,
  canEdit,
  userCount,
}: {
  role: RoleDoc;
  canEdit: boolean;
  userCount: number;
}) {
  const { isSuperAdmin } = useCan();
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [perms, setPerms] = useState<PermissionMap>(normalize(role.permissions));
  const [saving, setSaving] = useState(false);

  const dirty =
    name !== role.name ||
    description !== (role.description ?? "") ||
    JSON.stringify(normalize(perms)) !== JSON.stringify(normalize(role.permissions));

  async function save() {
    const parsed = roleSchema.safeParse({ name, description, permissions: perms });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setSaving(true);
    try {
      const r = await api<{ usersUpdated: number }>(`/api/roles/${role.id}`, {
        method: "PATCH",
        body: parsed.data,
      });
      toast.success(`Role saved. ${r.usersUpdated} user(s) updated.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-start gap-4">
          <FieldGroup className="flex-1 gap-4 sm:flex-row">
            <Field className="sm:max-w-60">
              <FieldLabel htmlFor="role-name">Name</FieldLabel>
              <Input
                id="role-name"
                value={name}
                disabled={!canEdit}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="role-desc">Description</FieldLabel>
              <Input
                id="role-desc"
                value={description}
                disabled={!canEdit}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </FieldGroup>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {role.isSystem && <Badge variant="secondary">System role</Badge>}
          <span className="text-muted-foreground">
            {userCount} user{userCount === 1 ? "" : "s"} on this role
          </span>
        </div>
        <PermissionMatrix value={perms} onChange={setPerms} disabled={!canEdit || saving} />
        {(canEdit || isSuperAdmin) && (
          <div className="flex justify-end gap-2">
            {isSuperAdmin && (
              <Button
                variant="ghost"
                className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10"
                onClick={() => setDeleting(true)}
                title={userCount ? "Move its users to another role first" : undefined}
                disabled={userCount > 0}
              >
                <Trash2 /> Delete role
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={!dirty || saving}
              onClick={() => {
                setName(role.name);
                setDescription(role.description ?? "");
                setPerms(normalize(role.permissions));
              }}
            >
              Discard
            </Button>
            <Button disabled={!dirty || saving || !canEdit} onClick={save}>
              {saving && <Loader2 className="animate-spin" />}
              Save role
            </Button>
          </div>
        )}
        <ConfirmDelete
          open={deleting}
          onOpenChange={setDeleting}
          title={`Delete the ${role.name} role?`}
          description="Nobody is on this role. It will be removed permanently."
          confirmLabel="Delete role"
          successMessage={`Role ${role.name} deleted.`}
          onConfirm={() => api(`/api/roles/${role.id}`, { method: "DELETE" })}
        />
      </CardContent>
    </Card>
  );
}

function CreateRoleDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const form = useForm<RoleInput>({
    resolver: zodResolver(roleSchema),
    defaultValues: { name: "", description: "", permissions: PRESETS.readOnly.map() },
  });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit(v: RoleInput) {
    try {
      const r = await api<{ id: string }>("/api/roles", { body: v });
      toast.success(`Role "${v.name}" created. Set its permissions now.`);
      onCreated(r.id);
      onOpenChange(false);
      form.reset();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New role</DialogTitle>
          <DialogDescription>
            Starts as Read only. You can change the permissions after creating it.
          </DialogDescription>
        </DialogHeader>
        <form id="create-role" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="new-role-name">Name</FieldLabel>
              <Input
                id="new-role-name"
                placeholder="e.g. Vendor Coordinator"
                {...form.register("name")}
              />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-role-desc">Description</FieldLabel>
              <Textarea id="new-role-desc" rows={2} {...form.register("description")} />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-role" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" />}
            Create role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
