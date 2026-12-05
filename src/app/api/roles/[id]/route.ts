import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm, requireSuper } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";
import { computeEffective, normalize, type PermissionMap } from "@/lib/permissions";
import { roleSchema } from "@/lib/schemas/roles";
import { assertWithinCaller, getRole } from "@/lib/server/users";
import type { UserDoc } from "@/lib/types";

/** Update a role template and recompute effectivePermissions for every user on it. */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/roles/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "roles", "edit", "edit roles");
  const body = await parseBody(req, roleSchema);
  const role = await getRole(id);
  if (!caller.user.isSuperAdmin && caller.user.roleId === id) {
    throw Errors.forbidden("edit your own role");
  }
  const permissions = normalize(body.permissions as PermissionMap);
  assertWithinCaller(caller, permissions);

  const db = adminDb();
  const users = await db.collection("users").where("roleId", "==", id).get();

  // Firestore batches cap at 500 writes; chunk users.
  const docs = users.docs;
  const first = db.batch();
  first.update(db.doc(`roles/${id}`), {
    name: body.name,
    description: body.description,
    permissions,
    updatedAt: FieldValue.serverTimestamp(),
  });
  logActivity(first, {
    actorId: caller.uid,
    type: "role.updated",
    entityType: "role",
    entityId: id,
    summary: `updated role ${body.name} (${docs.length} user(s) affected)`,
    meta: { previousName: role.name },
  });
  const batches = [first];
  let count = 2;
  for (const d of docs) {
    if (count >= 450) {
      batches.push(db.batch());
      count = 0;
    }
    const u = d.data() as UserDoc;
    batches[batches.length - 1].update(d.ref, {
      effectivePermissions: computeEffective(permissions, u.permissionOverrides),
      updatedAt: FieldValue.serverTimestamp(),
    });
    count++;
  }
  for (const b of batches) await b.commit();
  return { ok: true, usersUpdated: docs.length };
});

/** Delete a role — Super Admin only, and only when no (non-deleted) user is on it. */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/roles/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requireSuper(caller, "delete roles");
  const role = await getRole(id);
  const db = adminDb();
  const users = (await db.collection("users").where("roleId", "==", id).get()).docs.filter(
    (d) => d.get("status") !== "deleted" && !d.get("isSuperAdmin"),
  );
  if (users.length) {
    throw Errors.conflict(
      `${users.length} user(s) still have the ${role.name} role. Move them to another role first.`,
    );
  }
  const batch = db.batch();
  batch.delete(db.doc(`roles/${id}`));
  recordDeletion(batch, {
    actorId: caller.uid,
    entityType: "role",
    entityId: id,
    label: `role ${role.name}`,
    details: { name: role.name, description: role.description, system: role.isSystem },
  });
  await batch.commit();
  return { ok: true };
});
