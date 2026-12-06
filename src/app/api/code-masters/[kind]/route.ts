import { FieldValue } from "firebase-admin/firestore";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { adminDb } from "@/lib/firebase/admin";
import { CODE_MASTERS } from "@/lib/project-code";
import { codeMasterListSchema } from "@/lib/schemas/code-masters";
import { masterCol, parseKind } from "@/lib/server/code-masters";
import { recodeProjects } from "@/lib/server/recode";
import type { CodeMasterDoc, TemplatePhase } from "@/lib/types";

/**
 * Save a whole code list (project types, companies or phases) — like saving a lifecycle template.
 * Codes and names can always change: projects using a changed code get their code rebuilt (the old
 * one stays in their history), and templates follow phase code changes. Unused rows can be removed;
 * rows a project uses can only be switched off.
 */
export const PUT = handle(async (req, ctx: RouteContext<"/api/code-masters/[kind]">) => {
  const kind = parseKind((await ctx.params).kind);
  const caller = await getCaller(req);
  requirePerm(caller, "codeSettings", "edit", "edit project codes");
  const { items } = await parseBody(req, codeMasterListSchema);
  const db = adminDb();
  const meta = CODE_MASTERS[kind];

  const recoded = await db.runTransaction(async (tx) => {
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
    const removed = [...existing.values()].filter((m) => !kept.has(m.id));
    for (const m of removed)
      if ((m.usageCount ?? 0) > 0)
        throw Errors.invalid(
          `“${m.code} · ${m.name}” is used by a project. Switch it off instead of removing it.`,
        );
    const recoded = new Map<string, { from: string; to: string }>();
    for (const i of items) {
      const cur = i.id ? existing.get(i.id)! : null;
      if (cur && cur.code !== i.code && (cur.usageCount ?? 0) > 0)
        recoded.set(cur.id, { from: cur.code, to: i.code });
    }
    const newCode = new Map(items.filter((i) => i.id).map((i) => [i.id!, i.code]));

    // ── writes ──
    let added = 0;
    let changed = 0;
    for (const m of removed) tx.delete(masterCol(kind).doc(m.id));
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
      const moved = (id?: string) =>
        !!id && newCode.has(id) && newCode.get(id) !== existing.get(id)?.code;
      if (!phases.some((p) => moved(p.phaseMasterId))) continue;
      tx.update(t.ref, {
        phases: phases.map((p) =>
          moved(p.phaseMasterId) ? { ...p, phaseCode: newCode.get(p.phaseMasterId!) } : p,
        ),
      });
    }
    if (added || changed || removed.length) {
      logActivity(tx, {
        actorId: caller.uid,
        type: "codeMaster.updated",
        entityType: "codeMaster",
        entityId: kind,
        summary: `updated ${meta.plural.toLowerCase()} codes (${[
          added && `${added} added`,
          changed && `${changed} changed`,
          removed.length && `${removed.length} removed`,
        ]
          .filter(Boolean)
          .join(", ")})`,
        meta: { kind },
      });
    }
    return recoded;
  });

  // Projects using a changed code get their code rebuilt (each in its own transaction).
  const projects = await recodeProjects(caller, kind, recoded);
  return { ok: true, projectsUpdated: projects };
});
