"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { UserAvatar } from "@/components/users/user-avatar";
import { api, ApiClientError, errorMessage } from "@/lib/api/client";
import { generatePassword } from "@/lib/password";
import { computeEffective, diffOverrides, type PermissionMap } from "@/lib/permissions";
import { createUserSchema, resetPasswordSchema, type CreateUserInput } from "@/lib/schemas/users";
import type { RoleDoc, UserDoc } from "@/lib/types";
import type { Credentials } from "./credentials-dialog";
import { PermissionMatrix } from "./permission-matrix";

function RoleSelect({
  roles,
  value,
  onChange,
  invalid,
  disabled,
}: {
  roles: RoleDoc[];
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id="roleId" className="w-full" aria-invalid={invalid}>
        <SelectValue placeholder="Choose a role" />
      </SelectTrigger>
      <SelectContent>
        {roles.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function applyFieldErrors(
  e: unknown,
  setError: (name: never, err: { message: string }) => void,
): boolean {
  if (e instanceof ApiClientError && e.fields) {
    for (const [k, m] of Object.entries(e.fields)) setError(k as never, { message: m });
    return true;
  }
  return false;
}

// ─── Create ─────────────────────────────────────────────────────────────────

type CreateProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  roles: RoleDoc[];
  onCreated: (c: Credentials) => void;
};

export function CreateUserDialog(props: CreateProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <CreateUserContent {...props} />}
    </Dialog>
  );
}

/** Mounted fresh on every open, so the form starts clean with a new generated password. */
function CreateUserContent({ onOpenChange, roles, onCreated }: CreateProps) {
  const defaultRole = roles.find((r) => r.id === "employee")?.id ?? roles[0]?.id ?? "";
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      designation: "",
      department: "",
      photoURL: "",
      roleId: defaultRole,
      password: generatePassword(),
    },
  });
  const [perms, setPerms] = useState<PermissionMap | null>(null);
  const roleId = useWatch({ control: form.control, name: "roleId" });
  const role = roles.find((r) => r.id === roleId);

  async function onSubmit(v: CreateUserInput) {
    const overrides = perms && role ? diffOverrides(role.permissions, perms) : {};
    try {
      await api("/api/users", { body: { ...v, permissionOverrides: overrides } });
      onOpenChange(false);
      onCreated({
        name: v.fullName,
        email: v.email.trim().toLowerCase(),
        password: v.password,
        kind: "created",
      });
    } catch (e) {
      applyFieldErrors(e, form.setError as never);
      toast.error(errorMessage(e));
    }
  }

  const { errors, isSubmitting } = form.formState;
  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Create user</DialogTitle>
        <DialogDescription>
          They&apos;ll be asked to set their own password at first sign-in.
        </DialogDescription>
      </DialogHeader>
      <form id="create-user" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={!!errors.fullName}>
              <FieldLabel htmlFor="fullName">Full name</FieldLabel>
              <Input
                id="fullName"
                aria-invalid={!!errors.fullName}
                {...form.register("fullName")}
              />
              <FieldError errors={[errors.fullName]} />
            </Field>
            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                aria-invalid={!!errors.email}
                {...form.register("email")}
              />
              <FieldError errors={[errors.email]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="phone">Phone</FieldLabel>
              <Input id="phone" type="tel" {...form.register("phone")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="designation">Designation</FieldLabel>
              <Input id="designation" {...form.register("designation")} />
            </Field>
            <Field>
              <FieldLabel htmlFor="department">Department</FieldLabel>
              <Input id="department" {...form.register("department")} />
            </Field>
            <Field data-invalid={!!errors.photoURL} className="sm:col-span-2">
              <FieldLabel htmlFor="photoURL">Profile picture link (optional)</FieldLabel>
              <Input
                id="photoURL"
                placeholder="https://…/photo.jpg"
                {...form.register("photoURL")}
              />
              <FieldError errors={[errors.photoURL]} />
            </Field>
            <Field data-invalid={!!errors.roleId}>
              <FieldLabel htmlFor="roleId">Role</FieldLabel>
              <Controller
                control={form.control}
                name="roleId"
                render={({ field }) => (
                  <RoleSelect
                    roles={roles}
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      setPerms(null);
                    }}
                    invalid={!!errors.roleId}
                  />
                )}
              />
              <FieldError errors={[errors.roleId]} />
            </Field>
          </div>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Temporary password</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="password"
                className="font-mono"
                autoComplete="off"
                aria-invalid={!!errors.password}
                {...form.register("password")}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  form.setValue("password", generatePassword(), { shouldValidate: true })
                }
              >
                <RefreshCw /> Generate
              </Button>
            </div>
            <FieldDescription>You can copy it on the next screen.</FieldDescription>
            <FieldError errors={[errors.password]} />
          </Field>
          {role && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="group -ml-2">
                  <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
                  Customise permissions (optional)
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3">
                <PermissionMatrix
                  value={perms ?? computeEffective(role.permissions, {})}
                  baseline={role.permissions}
                  onChange={setPerms}
                />
              </CollapsibleContent>
            </Collapsible>
          )}
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="create-user" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          Create user
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

// ─── Edit (profile + role + overrides) ───────────────────────────────────────

export function EditUserSheet({
  user,
  roles,
  onOpenChange,
}: {
  user: UserDoc | null;
  roles: RoleDoc[];
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Sheet open={!!user} onOpenChange={onOpenChange}>
      {user && (
        <EditUserContent key={user.id} user={user} roles={roles} onOpenChange={onOpenChange} />
      )}
    </Sheet>
  );
}

function EditUserContent({
  user,
  roles,
  onOpenChange,
}: {
  user: UserDoc;
  roles: RoleDoc[];
  onOpenChange: (o: boolean) => void;
}) {
  const me = useMe();
  const { can } = useCan();
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [designation, setDesignation] = useState(user.designation ?? "");
  const [department, setDepartment] = useState(user.department ?? "");
  const [photoURL, setPhotoURL] = useState(user.photoURL ?? "");
  const [roleId, setRoleId] = useState(user.roleId);
  const [perms, setPerms] = useState<PermissionMap>(() =>
    computeEffective(
      roles.find((x) => x.id === user.roleId)?.permissions,
      user.permissionOverrides,
    ),
  );
  const [saving, setSaving] = useState(false);

  const role = roles.find((r) => r.id === roleId);
  const isSelf = user.id === me.id;
  const lockPerms = !!user.isSuperAdmin || (isSelf && !me.isSuperAdmin) || !can("users", "edit");

  async function save() {
    if (!role) return;
    if (fullName.trim().length < 2) {
      toast.error("Enter the full name.");
      return;
    }
    setSaving(true);
    try {
      await api(`/api/users/${user.id}`, {
        method: "PATCH",
        body: {
          fullName,
          phone,
          designation,
          department,
          photoURL: photoURL.trim(),
          roleId,
          permissionOverrides: diffOverrides(role.permissions, perms),
        },
      });
      toast.success("User updated.");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
      <>
        <SheetHeader>
          <div className="flex items-center gap-3">
            <UserAvatar
              name={user.fullName}
              color={user.avatarColor}
              src={user.photoURL}
              size="lg"
            />
            <div>
              <SheetTitle>{user.fullName}</SheetTitle>
              <SheetDescription>{user.email}</SheetDescription>
            </div>
          </div>
        </SheetHeader>
        <div className="space-y-8 px-4">
          <section className="space-y-4">
            <h3 className="text-sm font-medium">Profile</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="e-fullName">Full name</FieldLabel>
                <Input
                  id="e-fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="e-phone">Phone</FieldLabel>
                <Input id="e-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="e-designation">Designation</FieldLabel>
                <Input
                  id="e-designation"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="e-department">Department</FieldLabel>
                <Input
                  id="e-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="e-photo">Profile picture link</FieldLabel>
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={fullName}
                    color={user.avatarColor}
                    src={photoURL.trim() || null}
                  />
                  <Input
                    id="e-photo"
                    placeholder="https://…/photo.jpg"
                    value={photoURL}
                    onChange={(e) => setPhotoURL(e.target.value)}
                  />
                </div>
              </Field>
            </div>
          </section>
          <section className="space-y-4">
            <h3 className="text-sm font-medium">Access</h3>
            {user.isSuperAdmin ? (
              <p className="text-muted-foreground rounded-xl border p-4 text-sm">
                Super Admins always have full access. Their access can&apos;t be restricted.
              </p>
            ) : (
              <>
                <Field className="max-w-xs">
                  <FieldLabel htmlFor="roleId">Role</FieldLabel>
                  <RoleSelect
                    roles={roles}
                    value={roleId}
                    disabled={lockPerms}
                    onChange={(v) => {
                      setRoleId(v);
                      const r = roles.find((x) => x.id === v);
                      setPerms(computeEffective(r?.permissions, {}));
                    }}
                  />
                  {isSelf && !me.isSuperAdmin && (
                    <FieldDescription>You can&apos;t change your own access.</FieldDescription>
                  )}
                </Field>
                {role && (
                  <PermissionMatrix
                    value={perms}
                    baseline={role.permissions}
                    onChange={setPerms}
                    disabled={lockPerms}
                  />
                )}
              </>
            )}
          </section>
        </div>
        <SheetFooter className="flex-row justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !can("users", "edit")}>
            {saving && <Loader2 className="animate-spin" />}
            Save changes
          </Button>
        </SheetFooter>
      </>
    </SheetContent>
  );
}

// ─── Reset password ──────────────────────────────────────────────────────────

export function ResetPasswordDialog({
  user,
  onOpenChange,
  onDone,
}: {
  user: UserDoc | null;
  onOpenChange: (o: boolean) => void;
  onDone: (c: Credentials) => void;
}) {
  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      {user && (
        <ResetPasswordContent
          key={user.id}
          user={user}
          onOpenChange={onOpenChange}
          onDone={onDone}
        />
      )}
    </Dialog>
  );
}

function ResetPasswordContent({
  user,
  onOpenChange,
  onDone,
}: {
  user: UserDoc;
  onOpenChange: (o: boolean) => void;
  onDone: (c: Credentials) => void;
}) {
  const [password, setPassword] = useState(generatePassword);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = resetPasswordSchema.safeParse({ password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      await api(`/api/users/${user.id}/reset-password`, { body: { password } });
      onOpenChange(false);
      onDone({ name: user.fullName, email: user.email, password, kind: "reset" });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Reset password</DialogTitle>
        <DialogDescription>
          {user.fullName} will be signed out everywhere and must set a new password at next sign-in.
        </DialogDescription>
      </DialogHeader>
      <form id="reset-pw" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor="reset-password">New temporary password</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="reset-password"
              className="font-mono"
              value={password}
              autoComplete="off"
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
              <RefreshCw /> Generate
            </Button>
          </div>
        </Field>
      </form>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="reset-pw" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          Reset password
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
