import "server-only";
import { Errors } from "@/lib/api/errors";
import { adminDb } from "@/lib/firebase/admin";
import type { TemplatePhase } from "@/lib/types";
import { masterCol } from "./code-masters";
import { slugKey } from "./projects";

/**
 * Template phases take their name and code from the Phase master. Newly picked masters must be
 * active; a template may keep a phase whose master was deactivated later.
 */
export async function resolveTemplatePhases(
  phases: (Omit<TemplatePhase, "phaseMasterId" | "phaseCode"> & {
    phaseMasterId: string;
    phaseCode?: string;
  })[],
  previous: TemplatePhase[] = [],
): Promise<TemplatePhase[]> {
  const ids = [...new Set(phases.map((p) => p.phaseMasterId))];
  const snaps = await adminDb().getAll(...ids.map((id) => masterCol("phases").doc(id)));
  const masters = new Map(snaps.map((s) => [s.id, s]));
  const had = new Set(previous.map((p) => p.phaseMasterId));
  const taken = new Set<string>();
  return phases.map((p) => {
    const m = masters.get(p.phaseMasterId);
    if (!m?.exists)
      throw Errors.invalid("A selected phase no longer exists. Reload and try again.");
    if (m.get("isActive") === false && !had.has(m.id))
      throw Errors.invalid(`Phase "${m.get("name")}" is deactivated.`);
    const name = m.get("name") as string;
    return {
      ...p,
      key: slugKey(p.key || name, taken),
      name,
      phaseMasterId: m.id,
      phaseCode: m.get("code") as string,
    };
  });
}
