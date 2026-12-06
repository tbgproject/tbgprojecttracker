import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";
import { templateSchema } from "@/lib/schemas/lifecycle";
import { resolveTemplatePhases } from "@/lib/server/templates";
import type { TemplatePhase } from "@/lib/types";

/** Edits only affect future projects — existing projects hold their own copy of the phases. */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/templates/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "templates", "edit", "edit lifecycle templates");
  const body = await parseBody(req, templateSchema);
  const db = adminDb();
  const ref = db.doc(`lifecycleTemplates/${id}`);
  const snap = await ref.get();
  if (!snap.exists) throw Errors.notFound("Template");

  const phases = await resolveTemplatePhases(
    body.phases,
    (snap.get("phases") as TemplatePhase[] | undefined) ?? [],
  );
  const batch = db.batch();
  batch.update(ref, { ...body, phases, updatedAt: FieldValue.serverTimestamp() });
  logActivity(batch, {
    actorId: caller.uid,
    type: "template.updated",
    entityType: "template",
    entityId: id,
    summary: `updated lifecycle template ${body.name}`,
  });
  await batch.commit();
  return { ok: true };
});

/** Delete a lifecycle template (templates → edit). Existing projects keep their own copy of the phases. */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/templates/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requirePerm(caller, "templates", "edit", "delete templates");
  const db = adminDb();
  const ref = db.doc(`lifecycleTemplates/${id}`);
  const snap = await ref.get();
  if (!snap.exists) throw Errors.notFound("Template");
  const t = snap.data() as { name: string; phases: { name: string }[] };
  const batch = db.batch();
  batch.delete(ref);
  recordDeletion(batch, {
    actorId: caller.uid,
    entityType: "template",
    entityId: id,
    label: `lifecycle template ${t.name}`,
    details: { name: t.name, phases: t.phases.map((p) => p.name) },
  });
  await batch.commit();
  return { ok: true };
});
