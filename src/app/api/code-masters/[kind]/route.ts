import { FieldValue } from "firebase-admin/firestore";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { adminDb } from "@/lib/firebase/admin";
import { CODE_MASTERS } from "@/lib/project-code";
import { codeMasterListSchema } from "@/lib/schemas/code-masters";
import { masterCol, parseKind } from "@/lib/server/code-masters";
import type { CodeMasterDoc, TemplatePhase } from "@/lib/types";

/**
 * Save a whole code list (project types, companies or phases) — like saving a lifecycle template.
 * Rows are never removed once saved (switch them off instead). A code can change only while no
 * project uses it; names can always change. Phase code changes are copied into templates.
 */
export const PUT = handle(async (req, ctx: RouteContext<"/api/code-masters/[kind]">) => {
  const kind = parseKind((await ctx.params).kind);
  const caller = await getCaller(req);
  requirePerm(caller, "codeSettings", "edit", "edit project codes");
  const { items } = await parseBody(req, codeMasterListSchema);
  const db = adminDb();
  const meta = CODE_MASTERS[kind];

  await db.runTransaction(async (tx) => {
    // ── reads ──
    const snap = await tx.get(masterCol(kind));
    const existing = new Map(
      snap.docs.map((d) => [d.id, { id: d.id, ...d.data() } as CodeMasterDoc]),
    );
    const templates =
      kind === "phases" ? (await tx.get(db.collection("lifecycleTemplates"))).docs : [];

    // ── checks ──
    const kept = new Set(items.filter((i) => i.id).map((i) => i.id!));
    for (const id of kept)
      if (!existing.has(id)) throw Errors.invalid("A row no longer exists. Reload and try again.");
    for (const m of existing.values())
      if (!kept.has(m.id))
        throw Errors.invalid(
          `“${m.code} · ${m.name}” can't be removed. Switch it off to hide it from new projects.`,
        );
    const recoded = new Map<string, string>();
    for (const i of items) {
      const cur = i.id ? existing.get(i.id)! : null;
      if (cur && cur.code !== i.code) {
        if ((cur.usageCount ?? 0) > 0)
          throw Errors.conflict(
            `Code ${cur.code} (${cur.name}) is already used by a project, so it can't change. You can still rename it.`,
          );
        recoded.set(cur.id, i.code);
      }
    }

    // ── writes ──
    let added = 0;
    let changed = 0;
    for (const i of items) {
      const cur = i.id ? existing.get(i.id) : null;
      if (!cur) {
        tx.set(masterCol(kind).doc(), {
          code: i.code,
          name: i.name,
          isActive: i.isActive,
          usageCount: 0,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          createdBy: caller.uid,
        });
        added++;
      } else if (cur.code !== i.code || cur.name !== i.name || cur.isActive !== i.isActive) {
        tx.update(masterCol(kind).doc(cur.id), {
          code: i.code,
          name: i.name,
          isActive: i.isActive,
          updatedAt: FieldValue.serverTimestamp(),
        });
        changed++;
      }
    }
    for (const t of templates) {
      const phases = (t.get("phases") as TemplatePhase[]) ?? [];
      if (!phases.some((p) => p.phaseMasterId && recoded.has(p.phaseMasterId))) continue;
      tx.update(t.ref, {
        phases: phases.map((p) =>
          p.phaseMasterId && recoded.has(p.phaseMasterId)
            ? { ...p, phaseCode: recoded.get(p.phaseMasterId) }
            : p,
        ),
      });
    }
    if (added || changed) {
      logActivity(tx, {
        actorId: caller.uid,
        type: "codeMaster.updated",
        entityType: "codeMaster",
        entityId: kind,
        summary: `updated ${meta.plural.toLowerCase()} codes (${[
          added && `${added} added`,
          changed && `${changed} changed`,
        ]
          .filter(Boolean)
          .join(", ")})`,
        meta: { kind },
      });
    }
  });
  return { ok: true };
});
