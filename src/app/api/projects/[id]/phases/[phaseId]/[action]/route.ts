import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { checklistToggleSchema, completePhaseSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject } from "@/lib/server/projects";
import { z } from "zod";

const empty = z.object({}).passthrough();

/** Phase lifecycle actions: start | complete | skip | reopen | checklist */
export const POST = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/phases/[phaseId]/[action]">) => {
    const { id, phaseId, action } = await ctx.params;
    const caller = await getCaller(req);

    if (action === "complete") {
      const body = await parseBody(req, completePhaseSchema);
      return mutateProject(id, caller, (c) => {
        assertProjectAccess(caller, c.project, "lifecycle", "complete", "complete phases");
        const i = c.phases.findIndex((p) => p.id === phaseId);
        const phase = c.phases[i];
        if (!phase) throw Errors.notFound("Phase");
        if (phase.status === "completed") throw Errors.conflict("This phase is already completed.");
        if (phase.status === "skipped")
          throw Errors.conflict("This phase was skipped. Reopen it first.");
        phase.status = "completed";
        phase.actualStart ??= c.today;
        phase.actualEnd = c.today;
        phase.signOffNote = body.note || null;
        phase.completedBy = caller.uid;
        c.markPhase(phase);
        c.activity({
          type: "phase.completed",
          entityType: "phase",
          entityId: phaseId,
          summary: `completed phase ${phase.name}${body.note ? ` — "${body.note}"` : ""}`,
          meta: { note: body.note },
        });
        for (const uid of c.project.memberIds) {
          c.notify({
            uid,
            type: "phase.completed",
            title: `${phase.name} completed`,
            body: `${c.project.name}: ${caller.user.fullName} completed ${phase.name}.`,
            link: `/projects/${id}/lifecycle`,
          });
        }
        let started: string | null = null;
        if (body.startNext) {
          const next = c.phases.slice(i + 1).find((p) => p.status === "not_started");
          if (next && !c.phases.some((p) => p.status === "in_progress")) {
            next.status = "in_progress";
            next.actualStart = c.today;
            c.markPhase(next);
            started = next.name;
            c.activity({
              type: "phase.started",
              entityType: "phase",
              entityId: next.id,
              summary: `started phase ${next.name}`,
            });
            if (next.ownerId) {
              c.notify({
                uid: next.ownerId,
                type: "phase.started",
                title: `${next.name} has started`,
                body: `${c.project.name}: you own this phase.`,
                link: `/projects/${id}/lifecycle`,
              });
            }
          }
        }
        // All phases finished → project completed.
        if (
          c.phases.every((p) => p.status === "completed" || p.status === "skipped") &&
          c.project.status === "active"
        ) {
          c.projectPatch.status = "completed";
          c.activity({
            type: "project.status_changed",
            entityType: "project",
            entityId: id,
            summary: "completed the project (all phases done)",
            meta: { from: "active", to: "completed" },
          });
        }
        return { ok: true, started };
      });
    }

    if (action === "checklist") {
      const body = await parseBody(req, checklistToggleSchema);
      await mutateProject(id, caller, (c) => {
        const phase = c.phases.find((p) => p.id === phaseId);
        if (!phase) throw Errors.notFound("Phase");
        if (phase.ownerId !== caller.uid) {
          assertProjectAccess(caller, c.project, "lifecycle", "complete", "tick deliverables");
        }
        const item = phase.checklist.find((x) => x.id === body.itemId);
        if (!item) throw Errors.notFound("Checklist item");
        if (item.done === body.done) return;
        item.done = body.done;
        item.doneBy = body.done ? caller.uid : null;
        item.doneAt = body.done ? c.today : null;
        c.markPhase(phase);
        c.activity({
          type: body.done ? "checklist.item_done" : "checklist.item_undone",
          entityType: "phase",
          entityId: phaseId,
          summary: `${body.done ? "ticked" : "unticked"} "${item.text}" in ${phase.name}`,
        });
      });
      return { ok: true };
    }

    await parseBody(req, empty).catch(() => ({}));
    await mutateProject(id, caller, (c) => {
      const phase = c.phases.find((p) => p.id === phaseId);
      if (!phase) throw Errors.notFound("Phase");

      if (action === "start") {
        assertProjectAccess(caller, c.project, "lifecycle", "complete", "start phases");
        if (phase.status !== "not_started")
          throw Errors.conflict("Only a phase that hasn't started can be started.");
        phase.status = "in_progress";
        phase.actualStart = c.today;
        c.activity({
          type: "phase.started",
          entityType: "phase",
          entityId: phaseId,
          summary: `started phase ${phase.name}`,
        });
        if (phase.ownerId) {
          c.notify({
            uid: phase.ownerId,
            type: "phase.started",
            title: `${phase.name} has started`,
            body: `${c.project.name}: you own this phase.`,
            link: `/projects/${id}/lifecycle`,
          });
        }
      } else if (action === "skip") {
        assertProjectAccess(caller, c.project, "lifecycle", "editPhases", "skip phases");
        if (phase.status === "completed")
          throw Errors.conflict("A completed phase can't be skipped.");
        phase.status = "skipped";
        c.activity({
          type: "phase.skipped",
          entityType: "phase",
          entityId: phaseId,
          summary: `skipped phase ${phase.name} (its weight is spread over the other phases)`,
        });
      } else if (action === "reopen") {
        assertProjectAccess(caller, c.project, "lifecycle", "complete", "reopen phases");
        if (phase.status !== "completed" && phase.status !== "skipped")
          throw Errors.conflict("Only completed or skipped phases can be reopened.");
        phase.status = phase.actualStart ? "in_progress" : "not_started";
        phase.actualEnd = null;
        phase.completedBy = null;
        if (c.project.status === "completed") c.projectPatch.status = "active";
        c.activity({
          type: "phase.reopened",
          entityType: "phase",
          entityId: phaseId,
          summary: `reopened phase ${phase.name}`,
        });
      } else {
        throw Errors.notFound("Action");
      }
      c.markPhase(phase);
    });
    return { ok: true };
  },
);
