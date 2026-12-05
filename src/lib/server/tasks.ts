import "server-only";
import { Errors } from "@/lib/api/errors";
import type { Caller } from "@/lib/api/server";
import type { TaskDoc, TaskStatus } from "@/lib/types";
import { assertProjectAccess, type ProjectTxCtx } from "./projects";

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  in_review: "In review",
  done: "Done",
};

export function findTask(c: ProjectTxCtx, taskId: string): TaskDoc {
  const t = c.tasks.find((x) => x.id === taskId);
  if (!t) throw Errors.notFound("Task");
  return t;
}

/** editAny, or "update own" for tasks the caller is assigned to. */
export function assertCanWorkOnTask(caller: Caller, c: ProjectTxCtx, t: TaskDoc, what: string) {
  try {
    assertProjectAccess(caller, c.project, "tasks", "editAny", what);
  } catch {
    if (!t.assigneeIds.includes(caller.uid)) throw Errors.forbidden(what);
    assertProjectAccess(caller, c.project, "tasks", "updateOwn", what);
  }
}

export function validateTaskRefs(
  c: ProjectTxCtx,
  phaseId: string | null | undefined,
  assigneeIds: string[] | undefined,
) {
  if (phaseId && !c.phases.some((p) => p.id === phaseId))
    throw Errors.invalid("That phase no longer exists.");
  for (const uid of assigneeIds ?? []) {
    if (!c.project.memberIds.includes(uid))
      throw Errors.invalid("Assignees must be project members.");
  }
}

/** Applies a status change with completion bookkeeping + activity. */
export function applyStatus(c: ProjectTxCtx, caller: Caller, t: TaskDoc, to: TaskStatus) {
  const from = t.status;
  if (from === to) return false;
  t.status = to;
  if (to === "done") {
    t.completedAt = c.today;
    t.completedBy = caller.uid;
    c.activity({
      type: "task.completed",
      entityType: "task",
      entityId: t.id,
      summary: `completed task '${t.title}'`,
      meta: {
        from,
        to,
        dueDate: t.dueDate,
        onTime: !t.dueDate || c.today <= t.dueDate,
        phaseId: t.phaseId,
      },
    });
  } else {
    if (from === "done") {
      t.completedAt = null;
      t.completedBy = null;
    }
    c.activity({
      type: "task.status_changed",
      entityType: "task",
      entityId: t.id,
      summary: `moved task '${t.title}' from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to]}`,
      meta: { from, to },
    });
  }
  if (t.createdBy !== caller.uid && (to === "done" || to === "blocked")) {
    c.notify({
      uid: t.createdBy,
      type: `task.${to}`,
      title: to === "done" ? `Task done: ${t.title}` : `Task blocked: ${t.title}`,
      body: `${c.project.name}: ${caller.user.fullName} marked it ${STATUS_LABEL[to].toLowerCase()}.`,
      link: `/projects/${c.pid}/tasks?task=${t.id}`,
    });
  }
  return true;
}
