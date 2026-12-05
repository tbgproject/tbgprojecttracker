import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm, requireSuper } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";
import { diffOverrides, type PermissionMap } from "@/lib/permissions";
import { updateUserSchema } from "@/lib/schemas/users";
import { assertWithinCaller, effectiveFor, getRole, getUser } from "@/lib/server/users";

/** Edit profile, role and permission overrides. */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/users/[uid]">) => {
  const { uid } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "users", "edit", "edit users");
  const body = await parseBody(req, updateUserSchema);
  const target = await getUser(uid);

  if (target.isSuperAdmin && !caller.user.isSuperAdmin)
    throw Errors.forbidden("edit a Super Admin");

  const role = await getRole(body.roleId);
  // Store only real differences from the role, so "reset to role default" is exact.
  const overrides: PermissionMap = target.isSuperAdmin
    ? {}
    : diffOverrides(
        role.permissions,
        effectiveFor(role, body.permissionOverrides as PermissionMap),
      );
  const effective = effectiveFor(role, overrides);

  const permsChanged =
    role.id !== target.roleId ||
    JSON.stringify(overrides) !== JSON.stringify(target.permissionOverrides ?? {});
  if (permsChanged && !target.isSuperAdmin) {
    if (uid === caller.uid && !caller.user.isSuperAdmin)
      throw Errors.forbidden("change your own permissions");
    assertWithinCaller(caller, effective);
  }

  const db = adminDb();
  const batch = db.batch();
  batch.update(db.doc(`users/${uid}`), {
    fullName: body.fullName,
    phone: body.phone,
    designation: body.designation,
    department: body.department,
    roleId: role.id,
    permissionOverrides: overrides,
    effectivePermissions: effective,
    updatedAt: FieldValue.serverTimestamp(),
  });
  logActivity(batch, {
    actorId: caller.uid,
    type: permsChanged ? "user.permissions_changed" : "user.updated",
    entityType: "user",
    entityId: uid,
    summary: permsChanged
      ? `changed access for ${body.fullName} (role: ${role.name}, ${Object.keys(overrides).length} module override(s))`
      : `updated profile of ${body.fullName}`,
    meta: { roleId: role.id, previousRoleId: target.roleId },
  });
  await batch.commit();

  if (body.fullName !== target.fullName) {
    await adminAuth()
      .updateUser(uid, { displayName: body.fullName })
      .catch(() => {});
  }
  return { ok: true };
});

/**
 * Delete a user — Super Admin only. Their sign-in is removed and they leave every project, but the
 * profile stays (status "deleted") so names in history, reports and the audit log still resolve.
 */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/users/[uid]">) => {
  const { uid } = await ctx.params;
  const caller = await getCaller(req);
  requireSuper(caller, "delete users");
  if (uid === caller.uid) throw Errors.invalid("You can't delete your own account.");
  const target = await getUser(uid);
  if (target.isSuperAdmin) throw Errors.forbidden("delete a Super Admin");

  const db = adminDb();
  const projects = await db.collection("projects").where("memberIds", "array-contains", uid).get();
  const batch = db.batch();
  for (const p of projects.docs) {
    const roles = { ...(p.get("memberRoles") as Record<string, string>) };
    delete roles[uid];
    const patch: Record<string, unknown> = {
      memberIds: (p.get("memberIds") as string[]).filter((m) => m !== uid),
      memberRoles: roles,
      updatedAt: FieldValue.serverTimestamp(),
    };
    // A project can't be left without a manager: hand it to the Super Admin doing the delete.
    if (p.get("managerId") === uid) {
      patch.managerId = caller.uid;
      roles[caller.uid] = "manager";
      patch.memberIds = Array.from(new Set([...(patch.memberIds as string[]), caller.uid]));
    }
    batch.update(p.ref, patch);
  }
  batch.update(db.doc(`users/${uid}`), {
    status: "deleted",
    deletedAt: FieldValue.serverTimestamp(),
    deletedBy: caller.uid,
    effectivePermissions: {},
    updatedAt: FieldValue.serverTimestamp(),
  });
  recordDeletion(batch, {
    actorId: caller.uid,
    entityType: "user",
    entityId: uid,
    label: `user ${target.fullName} (${target.email})`,
    details: {
      name: target.fullName,
      email: target.email,
      designation: target.designation,
      department: target.department,
      role: target.roleId,
      projectsLeft: projects.size,
    },
  });
  await batch.commit();
  await adminAuth()
    .deleteUser(uid)
    .catch(() => {});
  return { ok: true, projectsLeft: projects.size };
});
