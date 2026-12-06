import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import type { Caller } from "@/lib/api/server";
import { buildBaseCode, CODE_MASTERS, type CodeMasterKind } from "@/lib/project-code";
import type { ProjectDoc } from "@/lib/types";
import { mutateProject } from "./projects";

/**
 * After a code value changed in a code list, rebuild the code of every project using it.
 * Serial stays; the old code goes to codeHistory (still searchable). One transaction per project.
 */
export async function recodeProjects(
  caller: Caller,
  kind: CodeMasterKind,
  recoded: Map<string, { from: string; to: string }>,
): Promise<number> {
  if (!recoded.size) return 0;
  const db = adminDb();
  const ids = [...recoded.keys()];
  const reason = `${CODE_MASTERS[kind].label} code changed: ${[...recoded.values()]
    .map((r) => `${r.from} → ${r.to}`)
    .join(", ")}`;

  const affected: string[] = [];
  for (const d of (await db.collection("projects").get()).docs) {
    const p = d.data() as ProjectDoc;
    if (!p.baseCode) continue;
    if (kind === "types" && p.projectTypeId && recoded.has(p.projectTypeId)) affected.push(d.id);
    else if (kind === "companies" && p.companyId && recoded.has(p.companyId)) affected.push(d.id);
    else if (kind === "phases") {
      for (let i = 0; i < ids.length; i += 30) {
        const hit = await d.ref
          .collection("phases")
          .where("phaseMasterId", "in", ids.slice(i, i + 30))
          .limit(1)
          .get();
        if (!hit.empty) {
          affected.push(d.id);
          break;
        }
      }
    }
  }

  for (const pid of affected) {
    await mutateProject(pid, caller, (c) => {
      const p = c.project;
      if (kind === "phases") {
        // A finished project keeps the code of its last phase — follow that phase's new code.
        const last = c.phases.find((ph) => ph.phaseCode === p.currentPhaseCode);
        for (const ph of c.phases) {
          const r = ph.phaseMasterId ? recoded.get(ph.phaseMasterId) : undefined;
          if (!r) continue;
          ph.phaseCode = r.to;
          c.markPhase(ph);
        }
        if (last) c.projectPatch.currentPhaseCode = last.phaseCode;
      } else {
        const typeCode =
          kind === "types" ? (recoded.get(p.projectTypeId!)?.to ?? p.typeCode) : p.typeCode;
        const companyCode =
          kind === "companies" ? (recoded.get(p.companyId!)?.to ?? p.companyCode) : p.companyCode;
        Object.assign(c.projectPatch, {
          typeCode,
          companyCode,
          baseCode: buildBaseCode({
            projectDate: p.projectDate!,
            typeCode: typeCode!,
            companyCode: companyCode!,
            serial: p.serial!,
          }),
        });
      }
      c.codeChangeReason = reason;
      c.activity({
        type: "project.code_changed",
        entityType: "project",
        entityId: pid,
        summary: `project code updated — ${reason}`,
        meta: { kind, reason },
      });
    });
  }
  return affected.length;
}
