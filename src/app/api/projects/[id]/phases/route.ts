import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { editPhasesSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject, phasesCol, slugKey } from "@/lib/server/projects";
import type { PhaseDoc } from "@/lib/types";

/**
 * Replace the phase structure: add, remove, reorder, rename, reweight.
 * Existing phases keep their status, actual dates, baseline and checklist progress.
 * Planned-date changes here are not allowed — use the timeline endpoint (needs a reason).
 */
export const PUT = handle(async (req, ctx: RouteContext<"/api/projects/[id]/phases">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, editPhasesSchema);

  // Phases that still have tasks can't be removed (checked outside the tx; tasks arrive in Phase 3).
  const taskSnap = await adminDb().collection(`projects/${id}/tasks`).select("phaseId").get();
  const phasesWithTasks = new Set(taskSnap.docs.map((d) => d.get("phaseId") as string));

  await mutateProject(id, caller, (c) => {
    assertProjectAccess(caller, c.project, "lifecycle", "editPhases", "edit phases");
    const byId = new Map(c.phases.map((p) => [p.id, p]));
    const keep = new Set(body.phases.filter((p) => p.id).map((p) => p.id!));
    for (const p of c.phases) {
      if (keep.has(p.id)) continue;
      if (phasesWithTasks.has(p.id))
        throw Errors.conflict(
          `"${p.name}" has tasks. Move or delete them before removing the phase.`,
        );
      if (p.status === "completed")
        throw Errors.conflict(`"${p.name}" is completed and can't be removed.`);
    }

    const taken = new Set<string>(c.phases.filter((p) => keep.has(p.id)).map((p) => p.key));
    const next: PhaseDoc[] = [];
    const added: string[] = [];
    const removed = c.phases.filter((p) => !keep.has(p.id)).map((p) => p.name);
    body.phases.forEach((input, order) => {
      const existing = input.id ? byId.get(input.id) : undefined;
      if (input.id && !existing)
        throw Errors.invalid("A phase no longer exists. Reload and try again.");
      if (existing) {
        if (
          input.plannedStart !== existing.plannedStart ||
          input.plannedEnd !== existing.plannedEnd
        ) {
          throw Errors.invalid(`Use "Change timeline" to move the dates of "${existing.name}".`);
        }
        // Keep done checklist items whose text survives.
        const doneByText = new Map(existing.checklist.map((i) => [i.text, i]));
        next.push({
          ...existing,
          name: input.name,
          description: input.description,
          weight: input.weight,
          order,
          checklist: input.checklist.map(
            (text, j) =>
              doneByText.get(text) ?? {
                id: `c${Date.now()}${j}`,
                text,
                done: false,
                doneBy: null,
                doneAt: null,
              },
          ),
        });
      } else {
        added.push(input.name);
        next.push({
          id: phasesCol(id).doc().id,
          key: slugKey(input.name, taken),
          name: input.name,
          description: input.description,
          order,
          weight: input.weight,
          status: "not_started",
          plannedStart: input.plannedStart,
          plannedEnd: input.plannedEnd,
          baselineStart: input.plannedStart,
          baselineEnd: input.plannedEnd,
          actualStart: null,
          actualEnd: null,
          ownerId: null,
          checklist: input.checklist.map((text, j) => ({
            id: `c${j + 1}`,
            text,
            done: false,
            doneBy: null,
            doneAt: null,
          })),
          manualProgress: 0,
          progress: 0,
          tasksTotal: 0,
          tasksDone: 0,
          signOffNote: null,
          completedBy: null,
        });
      }
    });

    for (const p of c.phases) if (!keep.has(p.id)) c.tx.delete(phasesCol(id).doc(p.id));
    c.phases.splice(0, c.phases.length, ...next);
    for (const p of next) c.markPhase(p);

    const parts = [
      added.length && `added ${added.join(", ")}`,
      removed.length && `removed ${removed.join(", ")}`,
    ].filter(Boolean);
    c.activity({
      type: "phase.structure_changed",
      entityType: "phase",
      entityId: id,
      summary: `edited the lifecycle${parts.length ? ` (${parts.join("; ")})` : " (order, names or weights)"}`,
      meta: { added, removed },
    });
  });
  return { ok: true };
});
