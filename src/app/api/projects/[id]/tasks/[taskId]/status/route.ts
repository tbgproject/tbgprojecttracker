import { getCaller, handle, parseBody } from "@/lib/api/server";
import { taskStatusChangeSchema } from "@/lib/schemas/tasks";
import { mutateProject } from "@/lib/server/projects";
import { applyStatus, assertCanWorkOnTask, findTask } from "@/lib/server/tasks";

/** Change status (board drag / quick change). editAny, or updateOwn on own tasks. */
export const POST = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/tasks/[taskId]/status">) => {
    const { id, taskId } = await ctx.params;
    const caller = await getCaller(req);
    const { status, order } = await parseBody(req, taskStatusChangeSchema);

    await mutateProject(
      id,
      caller,
      (c) => {
        const t = findTask(c, taskId);
        assertCanWorkOnTask(caller, c, t, "change this task's status");
        const changed = applyStatus(c, caller, t, status);
        if (order !== undefined && order !== t.order) t.order = order;
        if (changed || order !== undefined) c.markTask(t);
      },
      { tasks: true },
    );
    return { ok: true };
  },
);
