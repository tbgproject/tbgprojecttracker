import { getCaller, handle, parseBody } from "@/lib/api/server";
import { projectStatusSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject } from "@/lib/server/projects";

const LABEL: Record<string, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
  archived: "Archived",
};

/** Change project status. Archiving needs projects.archive; projects are never hard-deleted here. */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/status">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const { status, note } = await parseBody(req, projectStatusSchema);

  await mutateProject(id, caller, ({ project, projectPatch, activity, notify }) => {
    if (status === "archived" || project.status === "archived") {
      assertProjectAccess(caller, project, "projects", "archive", "archive projects");
    } else {
      assertProjectAccess(caller, project, "projects", "edit", "change the project status");
    }
    if (project.status === status) return;
    projectPatch.status = status;
    activity({
      type: "project.status_changed",
      entityType: "project",
      entityId: id,
      summary: `changed status from ${LABEL[project.status]} to ${LABEL[status]}${note ? ` — ${note}` : ""}`,
      meta: { from: project.status, to: status, note },
    });
    for (const uid of project.memberIds) {
      notify({
        uid,
        type: "project.status_changed",
        title: `${project.name} is now ${LABEL[status]}`,
        body: note || `${caller.user.fullName} changed the project status.`,
        link: `/projects/${id}`,
      });
    }
  });
  return { ok: true };
});
