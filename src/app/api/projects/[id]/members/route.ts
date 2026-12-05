import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { memberInputSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject } from "@/lib/server/projects";

const ROLE = { manager: "Manager", member: "Member", viewer: "Viewer" } as const;

/** Add a member (or change an existing member's project role). */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/members">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const { uid, role } = await parseBody(req, memberInputSchema);
  const u = await adminDb().doc(`users/${uid}`).get();
  if (!u.exists || u.data()?.status !== "active") throw Errors.invalid("Choose an active user.");
  const name = u.data()?.fullName as string;

  await mutateProject(id, caller, (c) => {
    assertProjectAccess(caller, c.project, "team", "manage", "manage the team");
    const existing = c.project.memberRoles[uid];
    if (existing === role) return;
    if (uid === c.project.managerId && role !== "manager") {
      throw Errors.invalid("The project manager must keep the Manager role. Change the PM first.");
    }
    c.projectPatch.memberRoles = { ...c.project.memberRoles, [uid]: role };
    c.projectPatch.memberIds = Array.from(new Set([...c.project.memberIds, uid]));
    if (existing) {
      c.activity({
        type: "member.role_changed",
        entityType: "member",
        entityId: uid,
        summary: `changed ${name}'s role from ${ROLE[existing]} to ${ROLE[role]}`,
        meta: { uid, from: existing, to: role },
      });
    } else {
      c.activity({
        type: "member.added",
        entityType: "member",
        entityId: uid,
        summary: `added ${name} as ${ROLE[role]}`,
        meta: { uid, role },
      });
      c.notify({
        uid,
        type: "member.added",
        title: `You were added to ${c.project.name}`,
        body: `${caller.user.fullName} added you as ${ROLE[role]}.`,
        link: `/projects/${id}`,
      });
    }
  });
  return { ok: true };
});
