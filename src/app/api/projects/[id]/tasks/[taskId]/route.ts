import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { updateTaskSchema } from "@/lib/schemas/tasks";
import { assertProjectAccess, mutateProject, tasksCol } from "@/lib/server/projects";
import { recordDeletion } from "@/lib/server/deletions";
import { findTask, validateTaskRefs } from "@/lib/server/tasks";

/** Edit task details. editAny, or the task's creator (with tasks.create). */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/projects/[id]/tasks/[taskId]">) => {
  const { id, taskId } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, updateTaskSchema);

  await mutateProject(
    id,
    caller,
    (c) => {
      const t = findTask(c, taskId);
      try {
        assertProjectAccess(caller, c.project, "tasks", "editAny", "edit this task");
      } catch (e) {
        if (t.createdBy !== caller.uid) throw e;
        assertProjectAccess(caller, c.project, "tasks", "create", "edit this task");
      }
      validateTaskRefs(c, body.phaseId, body.assigneeIds);
      const before = { ...t };
      Object.assign(t, body);
      if (body.assigneeIds) t.assigneeIds = Array.from(new Set(body.assigneeIds));
      if (t.startDate && t.dueDate && t.dueDate < t.startDate)
        throw Errors.invalid("Due date must be on or after the start date.");
      c.markTask(t);

      const added = (t.assigneeIds ?? []).filter((u) => !before.assigneeIds.includes(u));
      const changed = (Object.keys(body) as (keyof typeof body)[]).filter(
        (k) => JSON.stringify(body[k]) !== JSON.stringify(before[k as keyof typeof before]),
      );
      if (added.length) {
        c.activity({
          type: "task.assigned",
          entityType: "task",
          entityId: t.id,
          summary: `assigned '${t.title}'`,
          meta: { assigneeIds: added },
        });
        for (const uid of added) {
          c.notify({
            uid,
            type: "task.assigned",
            title: `New task: ${t.title}`,
            body: `${c.project.name}: ${caller.user.fullName} assigned you.`,
            link: `/projects/${id}/tasks?task=${t.id}`,
          });
        }
      }
      const other = changed.filter((k) => k !== "assigneeIds");
      if (other.length) {
        c.activity({
          type: "task.updated",
          entityType: "task",
          entityId: t.id,
          summary: `updated task '${t.title}' (${other.map((k) => (k === "dueDate" ? "due date" : k === "phaseId" ? "phase" : k)).join(", ")})`,
          meta: { fields: other },
        });
      }
    },
    { tasks: true },
  );
  return { ok: true };
});

/** Delete a task (tasks.delete). Its work updates are deleted too; activity history stays. */
export const DELETE = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/tasks/[taskId]">) => {
    const { id, taskId } = await ctx.params;
    const caller = await getCaller(req);
    const updates = await tasksCol(id).doc(taskId).collection("updates").listDocuments();

    await mutateProject(
      id,
      caller,
      (c) => {
        assertProjectAccess(caller, c.project, "tasks", "delete", "delete tasks");
        const t = findTask(c, taskId);
        c.deleteTask(taskId);
        for (const u of updates) c.tx.delete(u);
        recordDeletion(
          c.tx,
          {
            actorId: caller.uid,
            entityType: "task",
            entityId: taskId,
            label: `task '${t.title}'`,
            projectId: id,
            projectName: c.project.name,
            details: {
              title: t.title,
              status: t.status,
              assignees: t.assigneeIds.length,
              dueDate: t.dueDate,
              updates: updates.length,
              hoursLogged: t.hoursLogged,
            },
          },
          { activity: false },
        );
        c.activity({
          type: "task.deleted",
          entityType: "task",
          entityId: taskId,
          summary: `deleted task '${t.title}'`,
          meta: { updates: updates.length },
        });
      },
      { tasks: true },
    );
    return { ok: true };
  },
);
