import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { phaseUpdateSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject, userName } from "@/lib/server/projects";

/** Set phase owner and/or manual progress (used only when a phase has no tasks). */
export const PATCH = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/phases/[phaseId]">) => {
    const { id, phaseId } = await ctx.params;
    const caller = await getCaller(req);
    const body = await parseBody(req, phaseUpdateSchema);
    const ownerName = body.ownerId ? await userName(body.ownerId) : null;

    await mutateProject(id, caller, (c) => {
      const phase = c.phases.find((p) => p.id === phaseId);
      if (!phase) throw Errors.notFound("Phase");

      if (body.ownerId !== undefined && body.ownerId !== phase.ownerId) {
        assertProjectAccess(caller, c.project, "lifecycle", "editPhases", "assign phase owners");
        if (body.ownerId && !c.project.memberIds.includes(body.ownerId)) {
          throw Errors.invalid("The phase owner must be a project member.");
        }
        phase.ownerId = body.ownerId;
        c.activity({
          type: "phase.owner_changed",
          entityType: "phase",
          entityId: phaseId,
          summary: body.ownerId
            ? `made ${ownerName} owner of ${phase.name}`
            : `cleared the owner of ${phase.name}`,
        });
        if (body.ownerId) {
          c.notify({
            uid: body.ownerId,
            type: "phase.owner",
            title: `You own ${phase.name}`,
            body: `${c.project.name}: ${caller.user.fullName} made you the phase owner.`,
            link: `/projects/${id}/lifecycle`,
          });
        }
      }
      if (body.manualProgress !== undefined && body.manualProgress !== phase.manualProgress) {
        const isOwner = phase.ownerId === caller.uid;
        if (!isOwner)
          assertProjectAccess(caller, c.project, "lifecycle", "complete", "update phase progress");
        if (phase.tasksTotal > 0)
          throw Errors.invalid("This phase's progress comes from its tasks.");
        if (phase.status !== "in_progress")
          throw Errors.invalid("Start the phase before updating its progress.");
        phase.manualProgress = body.manualProgress;
        c.activity({
          type: "phase.progress_updated",
          entityType: "phase",
          entityId: phaseId,
          summary: `set ${phase.name} progress to ${body.manualProgress}%`,
        });
      }
      c.markPhase(phase);
    });
    return { ok: true };
  },
);
