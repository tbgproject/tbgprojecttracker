import { Errors } from "@/lib/api/errors";
import { getCaller, handle } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";
import { assertProjectAccess, mutateProject, tasksCol } from "@/lib/server/projects";
import { findTask } from "@/lib/server/tasks";

/** Delete a work update (tasks.delete; Super Admin always). Hours and counts on the task are adjusted. */
export const DELETE = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/tasks/[taskId]/updates/[updateId]">) => {
    const { id, taskId, updateId } = await ctx.params;
    const caller = await getCaller(req);
    const ref = tasksCol(id).doc(taskId).collection("updates").doc(updateId);
    await mutateProject(
      id,
      caller,
      async (c) => {
        assertProjectAccess(caller, c.project, "tasks", "delete", "delete work updates");
        const snap = await c.tx.get(ref);
        if (!snap.exists) throw Errors.notFound("Work update");
        const u = snap.data() as { authorId: string; text: string; hoursSpent: number | null };
        const t = findTask(c, taskId);
        t.updateCount = Math.max(0, (t.updateCount ?? 1) - 1);
        t.hoursLogged = Math.max(
          0,
          Math.round(((t.hoursLogged ?? 0) - (u.hoursSpent ?? 0)) * 100) / 100,
        );
        c.markTask(t);
        c.tx.delete(ref);
        recordDeletion(
          c.tx,
          {
            actorId: caller.uid,
            entityType: "update",
            entityId: updateId,
            label: `a work update on '${t.title}'`,
            projectId: id,
            projectName: c.project.name,
            details: { task: t.title, author: u.authorId, text: u.text, hoursSpent: u.hoursSpent },
          },
          { activity: false },
        );
        c.activity({
          type: "update.deleted",
          entityType: "update",
          entityId: updateId,
          summary: `deleted a work update on '${t.title}'`,
        });
      },
      { tasks: true },
    );
    return { ok: true };
  },
);
