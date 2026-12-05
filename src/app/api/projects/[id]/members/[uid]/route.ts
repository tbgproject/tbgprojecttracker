import { Errors } from "@/lib/api/errors";
import { getCaller, handle } from "@/lib/api/server";
import { assertProjectAccess, mutateProject, userName } from "@/lib/server/projects";

/** Remove a member. Their history stays; phases they owned lose their owner. */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/projects/[id]/members/[uid]">) => {
  const { id, uid } = await ctx.params;
  const caller = await getCaller(req);
  const name = await userName(uid);

  await mutateProject(id, caller, (c) => {
    assertProjectAccess(caller, c.project, "team", "manage", "manage the team");
    if (!c.project.memberRoles[uid]) return;
    if (uid === c.project.managerId)
      throw Errors.invalid("Change the project manager before removing them.");
    const roles = { ...c.project.memberRoles };
    delete roles[uid];
    c.projectPatch.memberRoles = roles;
    c.projectPatch.memberIds = c.project.memberIds.filter((m) => m !== uid);
    for (const p of c.phases) {
      if (p.ownerId === uid) {
        p.ownerId = null;
        c.markPhase(p);
      }
    }
    c.activity({
      type: "member.removed",
      entityType: "member",
      entityId: uid,
      summary: `removed ${name} from the team`,
      meta: { uid },
    });
  });
  return { ok: true };
});
