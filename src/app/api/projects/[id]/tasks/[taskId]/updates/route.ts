import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { workUpdateSchema } from "@/lib/schemas/tasks";
import { mutateProject, tasksCol } from "@/lib/server/projects";
import { applyStatus, assertCanWorkOnTask, findTask } from "@/lib/server/tasks";

/** Post a work update against a task (optionally logging hours and changing status). */
export const POST = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/tasks/[taskId]/updates">) => {
    const { id, taskId } = await ctx.params;
    const caller = await getCaller(req);
    const body = await parseBody(req, workUpdateSchema);

    return mutateProject(
      id,
      caller,
      (c) => {
        const t = findTask(c, taskId);
        assertCanWorkOnTask(caller, c, t, "post updates on this task");
        const from = t.status;
        const ref = tasksCol(id).doc(taskId).collection("updates").doc();
        c.tx.set(ref, {
          projectId: id,
          taskId,
          taskTitle: t.title,
          authorId: caller.uid,
          text: body.text,
          hoursSpent: body.hoursSpent,
          statusChange: body.status && body.status !== from ? { from, to: body.status } : null,
          progressNote: body.progressNote,
          links: body.links,
          createdAt: FieldValue.serverTimestamp(),
        });
        t.updateCount = (t.updateCount ?? 0) + 1;
        t.hoursLogged = Math.round(((t.hoursLogged ?? 0) + (body.hoursSpent ?? 0)) * 100) / 100;
        t.lastUpdateAt = Timestamp.now();
        const excerpt = body.text.length > 80 ? `${body.text.slice(0, 77)}…` : body.text;
        c.activity({
          type: "update.posted",
          entityType: "update",
          entityId: ref.id,
          summary: `posted an update on '${t.title}': ${excerpt}`,
          meta: { taskId, hoursSpent: body.hoursSpent ?? 0, phaseId: t.phaseId },
        });
        if (body.status) applyStatus(c, caller, t, body.status);
        c.markTask(t);
        for (const uid of new Set([...t.assigneeIds, t.createdBy])) {
          c.notify({
            uid,
            type: "update.posted",
            title: `Update on ${t.title}`,
            body: `${caller.user.fullName}: ${excerpt}`,
            link: `/projects/${id}/tasks?task=${taskId}`,
          });
        }
        return { id: ref.id };
      },
      { tasks: true },
    );
  },
);
