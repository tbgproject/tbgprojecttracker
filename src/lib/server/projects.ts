import "server-only";
import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type Transaction,
} from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity, type ActivityInput } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import type { Caller } from "@/lib/api/server";
import { dateKey } from "@/lib/dates";
import { can, scopeOf, type ActionOf, type ModuleKey } from "@/lib/permissions";
import { computeRollup, phaseProgress } from "@/lib/progress";
import { buildCode, codeSearchTerms, describeCodeChange } from "@/lib/project-code";
import type { CodeHistoryEntry, IssueDoc, PhaseDoc, ProjectDoc, TaskDoc } from "@/lib/types";
import { getSettings } from "./settings";

export const projectRef = (pid: string) => adminDb().doc(`projects/${pid}`);
export const phasesCol = (pid: string) => adminDb().collection(`projects/${pid}/phases`);

export function isMember(project: Pick<ProjectDoc, "memberIds">, uid: string) {
  return project.memberIds?.includes(uid) ?? false;
}

/**
 * Module permission + project scope: scope "all" sees every project, "assigned" only member projects.
 * Project "viewer" members are read-only regardless of module permissions.
 */
export function assertProjectAccess<M extends ModuleKey>(
  caller: Caller,
  project: ProjectDoc,
  module: M,
  action: ActionOf<M>,
  what?: string,
) {
  if (caller.user.isSuperAdmin) return;
  if (!can(caller.user, module, action)) throw Errors.forbidden(what);
  const member = isMember(project, caller.uid);
  if (scopeOf(caller.user, module) !== "all" && !member) throw Errors.forbidden(what);
  if (
    action !== "view" &&
    member &&
    project.memberRoles?.[caller.uid] === "viewer" &&
    scopeOf(caller.user, module) !== "all"
  ) {
    throw Errors.forbidden(`${what ?? "do that"} (you're a viewer on this project)`);
  }
}

export type Notification = { uid: string; type: string; title: string; body: string; link: string };

export type ProjectTxCtx = {
  tx: Transaction;
  pid: string;
  project: ProjectDoc;
  /** Ordered phases — mutate in place and call markPhase() so they're written + rolled up. */
  phases: PhaseDoc[];
  markPhase: (phase: PhaseDoc) => void;
  /** Extra project fields to write alongside the roll-up. */
  projectPatch: Record<string, unknown>;
  activity: (
    a: Omit<ActivityInput, "actorId" | "projectId" | "projectName"> & { actorId?: string },
  ) => void;
  notify: (n: Notification) => void;
  today: string;
  /** Loaded when opts.tasks — mutate in place and markTask()/deleteTask() */
  tasks: TaskDoc[];
  markTask: (t: TaskDoc) => void;
  deleteTask: (id: string) => void;
  /** Loaded when opts.issues */
  issues: IssueDoc[];
  markIssue: (i: IssueDoc) => void;
  deleteIssue: (id: string) => void;
  /** Set by the Super Admin identity change: recorded on the code history entry. */
  codeChangeReason: string | null;
};

export const tasksCol = (pid: string) => adminDb().collection(`projects/${pid}/tasks`);
export const issuesCol = (pid: string) => adminDb().collection(`projects/${pid}/issues`);

const OPEN_ISSUE = new Set(["open", "in_progress", "reopened"]);

/**
 * Runs a project mutation in one transaction: reads project + phases, lets `fn` read/modify,
 * then writes changed phases, recomputed roll-ups, activity entries and notifications.
 * Every business mutation on a project goes through here.
 */
export async function mutateProject<T>(
  pid: string,
  caller: Caller,
  fn: (ctx: ProjectTxCtx) => Promise<T> | T,
  opts: { tasks?: boolean; issues?: boolean } = {},
): Promise<T> {
  const db = adminDb();
  const { healthThresholds } = await getSettings();
  return db.runTransaction(async (tx) => {
    const pSnap = await tx.get(projectRef(pid));
    if (!pSnap.exists) throw Errors.notFound("Project");
    const project = { id: pSnap.id, ...pSnap.data() } as ProjectDoc;
    const phSnap = await tx.get(phasesCol(pid).orderBy("order"));
    const phases = phSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PhaseDoc);
    const tasks = opts.tasks
      ? (await tx.get(tasksCol(pid))).docs.map((d) => ({ id: d.id, ...d.data() }) as TaskDoc)
      : [];
    const issues = opts.issues
      ? (await tx.get(issuesCol(pid))).docs.map((d) => ({ id: d.id, ...d.data() }) as IssueDoc)
      : [];

    const dirty = new Set<string>();
    const dirtyTasks = new Set<string>();
    const deletedTasks = new Set<string>();
    const dirtyIssues = new Set<string>();
    const deletedIssues = new Set<string>();
    const activities: ActivityInput[] = [];
    const notifications: Notification[] = [];
    const ctx: ProjectTxCtx = {
      tx,
      pid,
      project,
      phases,
      markPhase: (p) => dirty.add(p.id),
      projectPatch: {},
      activity: (a) =>
        activities.push({
          ...a,
          actorId: a.actorId ?? caller.uid,
          projectId: pid,
          projectName: project.name,
        }),
      notify: (n) => {
        if (n.uid && n.uid !== caller.uid) notifications.push(n);
      },
      today: dateKey(),
      tasks,
      markTask: (t) => {
        if (!tasks.includes(t)) tasks.push(t);
        dirtyTasks.add(t.id);
      },
      deleteTask: (id) => {
        deletedTasks.add(id);
        const i = tasks.findIndex((t) => t.id === id);
        if (i >= 0) tasks.splice(i, 1);
      },
      issues,
      markIssue: (x) => {
        if (!issues.includes(x)) issues.push(x);
        dirtyIssues.add(x.id);
      },
      deleteIssue: (id) => {
        deletedIssues.add(id);
        const i = issues.findIndex((x) => x.id === id);
        if (i >= 0) issues.splice(i, 1);
      },
      codeChangeReason: null,
    };

    const result = await fn(ctx);

    if (opts.tasks) {
      for (const id of deletedTasks) tx.delete(tasksCol(pid).doc(id));
      for (const t of tasks) {
        if (!dirtyTasks.has(t.id)) continue;
        const { id, ...data } = t;
        tx.set(
          tasksCol(pid).doc(id),
          { ...data, updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        );
      }
      // Recount per-phase task progress and project task counts.
      for (const p of ctx.phases) {
        const mine = tasks.filter((t) => t.phaseId === p.id);
        const total = mine.length;
        const done = mine.filter((t) => t.status === "done").length;
        if (p.tasksTotal !== total || p.tasksDone !== done) {
          p.tasksTotal = total;
          p.tasksDone = done;
          dirty.add(p.id);
        }
      }
      ctx.projectPatch.taskCounts = {
        total: tasks.length,
        done: tasks.filter((t) => t.status === "done").length,
        overdue: tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate < ctx.today)
          .length,
      };
    }
    if (opts.issues) {
      for (const id of deletedIssues) tx.delete(issuesCol(pid).doc(id));
      for (const x of issues) {
        if (!dirtyIssues.has(x.id)) continue;
        const { id, ...data } = x;
        tx.set(
          issuesCol(pid).doc(id),
          { ...data, updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        );
      }
      ctx.projectPatch.issueCounts = {
        open: issues.filter((x) => OPEN_ISSUE.has(x.status)).length,
        critical: issues.filter((x) => OPEN_ISSUE.has(x.status) && x.severity === "critical")
          .length,
        resolved: issues.filter((x) => x.status === "resolved" || x.status === "closed").length,
      };
    }

    // phases (new ones have ids pre-allocated by the caller via phasesCol(pid).doc())
    for (const p of ctx.phases) {
      if (!dirty.has(p.id)) continue;
      const { id, ...data } = p;
      data.progress = Math.round(phaseProgress(p) * 100);
      tx.set(phasesCol(pid).doc(id), data);
    }

    if (ctx.projectPatch.status && ctx.projectPatch.status !== project.status) {
      ctx.projectPatch.completedAt = ctx.projectPatch.status === "completed" ? ctx.today : null;
    }
    const merged = { ...project, ...ctx.projectPatch } as ProjectDoc;
    const rollup = computeRollup({
      status: merged.status,
      phases: ctx.phases,
      baselineEndDate: merged.baselineEndDate,
      today: ctx.today,
      openCriticalIssues: merged.issueCounts?.critical ?? 0,
      overdueTasks: merged.taskCounts?.overdue ?? 0,
      thresholds: healthThresholds,
    });
    const last = activities.at(-1);
    const codePatch = syncProjectCode(merged, ctx, rollup.currentPhaseKey, caller.uid, (a) =>
      activities.push({ ...a, actorId: caller.uid, projectId: pid, projectName: project.name }),
    );
    tx.update(projectRef(pid), {
      ...ctx.projectPatch,
      ...codePatch,
      progress: rollup.progress,
      expectedProgress: rollup.expectedProgress,
      health: rollup.health,
      currentPhaseKey: rollup.currentPhaseKey,
      currentPhaseName: rollup.currentPhaseName,
      plannedEndDate: rollup.plannedEndDate,
      forecastEndDate: rollup.forecastEndDate,
      slipDays: rollup.slipDays,
      overduePhases: rollup.overduePhases,
      phaseCount: ctx.phases.length,
      currentPhaseEnd: ctx.phases.find((p) => p.key === rollup.currentPhaseKey)?.plannedEnd ?? null,
      rollupDate: ctx.today,
      updatedAt: FieldValue.serverTimestamp(),
      ...(last
        ? { lastActivityAt: FieldValue.serverTimestamp(), lastActivitySummary: last.summary }
        : {}),
    });

    for (const a of activities) logActivity(tx, a);
    for (const n of notifications) writeNotification(tx, n);
    return result;
  });
}

/**
 * Keeps `code` in step with the current phase (and with a changed baseCode), in the same
 * transaction as the change that caused it. When every phase is finished the last code is kept.
 */
function syncProjectCode(
  merged: ProjectDoc,
  ctx: ProjectTxCtx,
  currentPhaseKey: string | null,
  uid: string,
  log: (a: Omit<ActivityInput, "actorId" | "projectId" | "projectName">) => void,
): Record<string, unknown> {
  if (!merged.baseCode) return {}; // legacy project, not migrated yet
  const cur = ctx.phases.find((p) => p.key === currentPhaseKey) ?? null;
  const finished =
    ctx.phases.length > 0 &&
    ctx.phases.every((p) => p.status === "completed" || p.status === "skipped");
  const phaseCode = finished
    ? (merged.currentPhaseCode ?? cur?.phaseCode ?? null)
    : (cur?.phaseCode ?? merged.currentPhaseCode ?? null);
  const code = buildCode(merged.baseCode, phaseCode);
  if (code === merged.code && phaseCode === (merged.currentPhaseCode ?? null)) return {};

  const history = merged.codeHistory ?? [];
  const prevPhaseName = history.at(-1)?.phaseName ?? null;
  const phaseName = finished
    ? (prevPhaseName ?? cur?.name ?? null)
    : (cur?.name ?? prevPhaseName ?? null);
  const entry: CodeHistoryEntry = {
    code,
    phaseCode,
    phaseName,
    changedAt: Timestamp.now(),
    changedBy: uid,
    ...(ctx.codeChangeReason ? { reason: ctx.codeChangeReason } : {}),
  };
  const nextHistory = code === merged.code ? history : [...history, entry];
  if (code !== merged.code && !ctx.codeChangeReason) {
    log({
      type: "project.code_changed",
      entityType: "project",
      entityId: ctx.pid,
      summary: `Code changed ${describeCodeChange(merged.code, code)}${
        prevPhaseName && phaseName && prevPhaseName !== phaseName
          ? ` (${prevPhaseName} → ${phaseName})`
          : ""
      }`,
      meta: { from: merged.code, to: code, phaseCode },
    });
  }
  return {
    code,
    currentPhaseCode: phaseCode,
    codeHistory: nextHistory,
    codeSearch: codeSearchTerms([
      code,
      ...nextHistory.map((h) => h.code),
      merged.legacyCode ?? null,
    ]),
  };
}

export function writeNotification(tx: Transaction | FirebaseFirestore.WriteBatch, n: Notification) {
  const ref: DocumentReference = adminDb().collection(`users/${n.uid}/notifications`).doc();
  (tx as Transaction).set(ref, {
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    read: false,
    createdAt: FieldValue.serverTimestamp(),
  });
}

/** Display name lookup for activity summaries. */
export async function userName(uid: string | null | undefined): Promise<string> {
  if (!uid) return "nobody";
  const s = await adminDb().doc(`users/${uid}`).get();
  return (s.data()?.fullName as string) ?? "a user";
}

export function slugKey(name: string, taken: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 40) || "phase";
  let k = base;
  let i = 2;
  while (taken.has(k)) k = `${base}_${i++}`;
  taken.add(k);
  return k;
}
