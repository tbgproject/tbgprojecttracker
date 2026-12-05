import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { getCaller, handle, parseBody, requireSuper } from "@/lib/api/server";
import { settingsSchema } from "@/lib/schemas/settings";
import { clearSettingsCache } from "@/lib/server/settings";

/** Company settings and health thresholds — Super Admin only. */
export const PATCH = handle(async (req) => {
  const caller = await getCaller(req);
  requireSuper(caller, "change company settings");
  const body = await parseBody(req, settingsSchema);
  const db = adminDb();
  const batch = db.batch();
  batch.set(
    db.doc("settings/app"),
    { ...body, updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid },
    { merge: true },
  );
  logActivity(batch, {
    actorId: caller.uid,
    type: "settings.updated",
    entityType: "project",
    entityId: "settings",
    summary: `updated company settings (At risk ≥ ${body.healthThresholds.atRiskGap} pts, Delayed > ${body.healthThresholds.delayedGap} pts)`,
  });
  await batch.commit();
  clearSettingsCache();
  return { ok: true };
});
