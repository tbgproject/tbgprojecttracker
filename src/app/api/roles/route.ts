import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { normalize, type PermissionMap } from "@/lib/permissions";
import { roleSchema } from "@/lib/schemas/roles";
import { assertWithinCaller } from "@/lib/server/users";

export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  requirePerm(caller, "roles", "edit", "create roles");
  const body = await parseBody(req, roleSchema);
  const permissions = normalize(body.permissions as PermissionMap);
  assertWithinCaller(caller, permissions);

  const db = adminDb();
  const ref = db.collection("roles").doc();
  const batch = db.batch();
  batch.set(ref, {
    name: body.name,
    description: body.description,
    permissions,
    isSystem: false,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });
  logActivity(batch, {
    actorId: caller.uid,
    type: "role.created",
    entityType: "role",
    entityId: ref.id,
    summary: `created role ${body.name}`,
  });
  await batch.commit();
  return { id: ref.id };
});
