import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/api/errors";
import { getCaller, handle } from "@/lib/api/server";

/**
 * Clears mustChangePassword — but only after proving the password really changed:
 * Firebase bumps tokensValidAfterTime on a password change, so it must be later
 * than when the temporary password was set.
 */
export const POST = handle(async (req) => {
  const { uid, user } = await getCaller(req);
  if (!user.mustChangePassword) return { ok: true };

  const record = await adminAuth().getUser(uid);
  const changedAt = record.tokensValidAfterTime
    ? new Date(record.tokensValidAfterTime).getTime()
    : 0;
  const setAt =
    (user as unknown as { tempPasswordSetAt?: Timestamp }).tempPasswordSetAt?.toMillis() ?? 0;
  if (changedAt <= setAt) {
    throw new ApiError(409, "password_not_changed", "Your password hasn't been changed yet.");
  }

  await adminDb().doc(`users/${uid}`).update({
    mustChangePassword: false,
    tempPasswordSetAt: FieldValue.delete(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});
