import { FieldValue } from "firebase-admin/firestore";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { createTaskSchema } from "@/lib/schemas/tasks";
import { assertProjectAccess, mutateProject, tasksCol } from "@/lib/server/projects";
import { validateTaskRefs } from "@/lib/server/tasks";
import type { TaskDoc } from "@/lib/types";

export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/tasks">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, createTaskSchema);

  return mutateProject(
    id,
    caller,
    (c) => {
      assertProjectAccess(caller, c.project, "tasks", "create", "create tasks");
      validateTaskRefs(c, body.phaseId, body.assigneeIds);
      const maxOrder = Math.max(
        0,
        ...c.tasks.filter((t) => t.status === body.status).map((t) => t.order),
      );
      const task: TaskDoc = {
        id: tasksCol(id).doc().id,
        projectId: id,
        projectName: c.project.name,
        ...body,
        assigneeIds: Array.from(new Set(body.assigneeIds)),
        completedAt: body.status === "done" ? c.today : null,
        completedBy: body.status === "done" ? caller.uid : null,
        hoursLogged: 0,
        updateCount: 0,
        lastUpdateAt: null,
        order: maxOrder + 1000,
        createdBy: caller.uid,
      };
      Object.assign(task, { createdAt: FieldValue.serverTimestamp() });
      c.markTask(task);
      const phase = c.phases.find((p) => p.id === body.phaseId);
      c.activity({
        type: "task.created",
        entityType: "task",
        entityId: task.id,
        summary: `created task '${task.title}'${phase ? ` in ${phase.name}` : ""}`,
        meta: { phaseId: task.phaseId, assigneeIds: task.assigneeIds },
      });
      if (task.assigneeIds.length) {
        c.activity({
          type: "task.assigned",
          entityType: "task",
          entityId: task.id,
          summary: `assigned '${task.title}'`,
          meta: { assigneeIds: task.assigneeIds },
        });
      }
      for (const uid of task.assigneeIds) {
        c.notify({
          uid,
          type: "task.assigned",
          title: `New task: ${task.title}`,
          body: `${c.project.name}: ${caller.user.fullName} assigned you${task.dueDate ? ` · due ${task.dueDate}` : ""}.`,
          link: `/projects/${id}/tasks?task=${task.id}`,
        });
      }
      return { id: task.id };
    },
    { tasks: true },
  );
});
