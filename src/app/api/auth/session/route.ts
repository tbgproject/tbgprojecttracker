import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getCaller, handle } from "@/lib/api/server";

/** Called right after sign-in: records lastLoginAt (and rejects disabled accounts via getCaller). */
export const POST = handle(async (req) => {
  const { uid } = await getCaller(req);
  await adminDb().doc(`users/${uid}`).update({ lastLoginAt: FieldValue.serverTimestamp() });
  return { ok: true };
});
