import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { setStatusSchema } from "@/lib/schemas/users";
import { getUser } from "@/lib/server/users";

/** Disable / enable. Users are never hard-deleted. */
export const POST = handle(async (req, ctx: RouteContext<"/api/users/[uid]/status">) => {
  const { uid } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "users", "disable", "disable users");
  const { status } = await parseBody(req, setStatusSchema);
  const target = await getUser(uid);

  if (target.isSuperAdmin) throw Errors.forbidden("disable a Super Admin");
  if (uid === caller.uid) throw Errors.forbidden("disable your own account");
  if (target.status === status) return { ok: true };

  await adminAuth().updateUser(uid, { disabled: status === "disabled" });
  if (status === "disabled") await adminAuth().revokeRefreshTokens(uid);

  const db = adminDb();
  const batch = db.batch();
  batch.update(db.doc(`users/${uid}`), { status, updatedAt: FieldValue.serverTimestamp() });
  logActivity(batch, {
    actorId: caller.uid,
    type: status === "disabled" ? "user.disabled" : "user.enabled",
    entityType: "user",
    entityId: uid,
    summary: `${status === "disabled" ? "disabled" : "re-enabled"} ${target.fullName}`,
  });
  await batch.commit();
  return { ok: true };
});
