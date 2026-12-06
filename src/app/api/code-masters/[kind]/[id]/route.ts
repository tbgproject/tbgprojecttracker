import { Errors } from "@/lib/api/errors";
import { getCaller, handle, requirePerm } from "@/lib/api/server";
import { adminDb } from "@/lib/firebase/admin";
import { CODE_MASTERS } from "@/lib/project-code";
import { masterCol, parseKind } from "@/lib/server/code-masters";
import { recordDeletion } from "@/lib/server/deletions";

/** Delete one code-list row (after the user confirms). Rows a project uses can only be switched off. */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/code-masters/[kind]/[id]">) => {
  const params = await ctx.params;
  const kind = parseKind(params.kind);
  const caller = await getCaller(req);
  requirePerm(caller, "codeSettings", "edit", "delete codes");
  const db = adminDb();
  const ref = masterCol(kind).doc(params.id);
  const label = CODE_MASTERS[kind].label;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw Errors.notFound(label);
    const used = (snap.get("usageCount") as number) ?? 0;
    if (used > 0)
      throw Errors.conflict(
        `${snap.get("code")} · ${snap.get("name")} is used by a project. Switch it off instead.`,
      );
    tx.delete(ref);
    recordDeletion(tx, {
      actorId: caller.uid,
      entityType: "codeMaster",
      entityId: snap.id,
      label: `${label.toLowerCase()} ${snap.get("code")} · ${snap.get("name")}`,
      details: { kind, code: snap.get("code"), name: snap.get("name") },
    });
  });
  return { ok: true };
});
