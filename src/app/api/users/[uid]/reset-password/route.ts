import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { resetPasswordSchema } from "@/lib/schemas/users";
import { getUser } from "@/lib/server/users";

/** Admin sets a new temporary password; user must change it at next login. */
export const POST = handle(async (req, ctx: RouteContext<"/api/users/[uid]/reset-password">) => {
  const { uid } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "users", "resetPassword", "reset passwords");
  const { password } = await parseBody(req, resetPasswordSchema);
  const target = await getUser(uid);

  if (target.isSuperAdmin && !caller.user.isSuperAdmin)
    throw Errors.forbidden("reset a Super Admin's password");
  if (uid === caller.uid)
    throw Errors.invalid("Use Settings → Change password for your own account.");

  await adminAuth().updateUser(uid, { password });
  await adminAuth().revokeRefreshTokens(uid);

  const db = adminDb();
  const batch = db.batch();
  batch.update(db.doc(`users/${uid}`), {
    mustChangePassword: true,
    tempPasswordSetAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  logActivity(batch, {
    actorId: caller.uid,
    type: "user.password_reset",
    entityType: "user",
    entityId: uid,
    summary: `reset the password of ${target.fullName}`,
  });
  await batch.commit();
  return { ok: true, email: target.email };
});
