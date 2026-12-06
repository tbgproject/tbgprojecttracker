import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { templateSchema } from "@/lib/schemas/lifecycle";
import { resolveTemplatePhases } from "@/lib/server/templates";

export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  requirePerm(caller, "templates", "edit", "edit lifecycle templates");
  const body = await parseBody(req, templateSchema);
  const phases = await resolveTemplatePhases(body.phases);

  const db = adminDb();
  const ref = db.collection("lifecycleTemplates").doc();
  const batch = db.batch();
  batch.set(ref, {
    ...body,
    phases,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });
  logActivity(batch, {
    actorId: caller.uid,
    type: "template.created",
    entityType: "template",
    entityId: ref.id,
    summary: `created lifecycle template ${body.name}`,
  });
  await batch.commit();
  return { id: ref.id };
});
