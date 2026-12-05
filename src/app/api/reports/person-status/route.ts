import { z } from "zod";
import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { dateKey } from "@/lib/dates";
import { can, scopeOf } from "@/lib/permissions";

/** Current state for the employee report: active projects and open / overdue tasks for one person. */
export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  const { uid } = await parseBody(req, z.object({ uid: z.string().min(1) }));
  const self = uid === caller.uid;
  const allowed =
    caller.user.isSuperAdmin ||
    (can(caller.user, "reportsEmployee", "view") &&
      (self || scopeOf(caller.user, "reportsEmployee") === "all"));
  if (!allowed) throw Errors.forbidden("view this person's report");

  const db = adminDb();
  const today = dateKey();
  const projects = await db.collection("projects").where("memberIds", "array-contains", uid).get();
  let activeProjects = 0;
  let openTasks = 0;
  let overdueTasks = 0;
  await Promise.all(
    projects.docs.map(async (p) => {
      const status = p.get("status");
      if (status === "active" || status === "planning") activeProjects++;
      if (status === "archived" || status === "cancelled") return;
      const tasks = await p.ref
        .collection("tasks")
        .where("assigneeIds", "array-contains", uid)
        .get();
      for (const t of tasks.docs) {
        if (t.get("status") === "done") continue;
        openTasks++;
        const due = t.get("dueDate") as string | null;
        if (due && due < today) overdueTasks++;
      }
    }),
  );
  return { activeProjects, openTasks, overdueTasks };
});
