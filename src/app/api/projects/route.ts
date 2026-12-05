import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody, requirePerm } from "@/lib/api/server";
import { dateKey } from "@/lib/dates";
import { computeRollup, plannedEnd, type PhaseCalc } from "@/lib/progress";
import { createProjectSchema } from "@/lib/schemas/lifecycle";
import { slugKey, writeNotification } from "@/lib/server/projects";
import type { PhaseDoc, ProjectRole } from "@/lib/types";

/** Create a project: phases are copied from the wizard (not linked to the template), baseline saved. */
export const POST = handle(async (req) => {
  const caller = await getCaller(req);
  requirePerm(caller, "projects", "create", "create projects");
  const body = await parseBody(req, createProjectSchema);
  const db = adminDb();
  const today = dateKey();

  // Members: PM is always a manager; the creator is added so they can see what they made.
  const memberRoles: Record<string, ProjectRole> = {};
  for (const m of body.members) memberRoles[m.uid] = m.role;
  memberRoles[body.managerId] = "manager";
  memberRoles[caller.uid] ??= "manager";
  const memberIds = Object.keys(memberRoles);

  const userSnaps = await db.getAll(...memberIds.map((u) => db.doc(`users/${u}`)));
  const names: Record<string, string> = {};
  for (const s of userSnaps) {
    if (!s.exists || s.data()?.status !== "active")
      throw Errors.invalid("A selected team member is not an active user.");
    names[s.id] = s.data()?.fullName;
  }

  const projectRef = db.collection("projects").doc();
  const taken = new Set<string>();
  const startNow = body.startDate <= today;
  const phases: PhaseDoc[] = body.phases.map((p, i) => ({
    id: db.collection(`projects/${projectRef.id}/phases`).doc().id,
    key: slugKey(p.key || p.name, taken),
    name: p.name,
    description: p.description,
    order: i,
    weight: p.weight,
    status: i === 0 && startNow ? "in_progress" : "not_started",
    plannedStart: p.plannedStart,
    plannedEnd: p.plannedEnd,
    baselineStart: p.plannedStart,
    baselineEnd: p.plannedEnd,
    actualStart: i === 0 && startNow ? today : null,
    actualEnd: null,
    ownerId: p.ownerId && memberRoles[p.ownerId] ? p.ownerId : null,
    checklist: p.checklist.map((text, j) => ({
      id: `c${j + 1}`,
      text,
      done: false,
      doneBy: null,
      doneAt: null,
    })),
    manualProgress: 0,
    progress: 0,
    tasksTotal: 0,
    tasksDone: 0,
    signOffNote: null,
    completedBy: null,
  }));
  const baselineEnd = plannedEnd(phases as PhaseCalc[]);
  const rollup = computeRollup({ status: "active", phases, baselineEndDate: baselineEnd, today });

  const code = await db.runTransaction(async (tx) => {
    const counterRef = db.doc("counters/projects");
    const c = await tx.get(counterRef);
    const next = ((c.data()?.value as number) ?? 0) + 1;
    const code = `TBG-${String(next).padStart(4, "0")}`;
    tx.set(counterRef, { value: next }, { merge: true });

    tx.set(projectRef, {
      code,
      name: body.name,
      description: body.description,
      category: body.category,
      priority: body.priority,
      client: body.client,
      managerId: body.managerId,
      vendor: body.vendor && Object.values(body.vendor).some(Boolean) ? body.vendor : null,
      status: "active",
      startDate: body.startDate,
      baselineEndDate: baselineEnd,
      memberIds,
      memberRoles,
      templateId: body.templateId,
      ...rollup,
      phaseCount: phases.length,
      taskCounts: { total: 0, done: 0, overdue: 0 },
      issueCounts: { open: 0, critical: 0, resolved: 0 },
      issueSeq: 0,
      lastActivityAt: FieldValue.serverTimestamp(),
      lastActivitySummary: `created the project`,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: caller.uid,
    });
    for (const { id, ...p } of phases) tx.set(db.doc(`projects/${projectRef.id}/phases/${id}`), p);

    const base = { actorId: caller.uid, projectId: projectRef.id, projectName: body.name };
    logActivity(tx, {
      ...base,
      type: "project.created",
      entityType: "project",
      entityId: projectRef.id,
      summary: `created project ${code} · ${body.name} with ${phases.length} phases`,
      meta: { code, templateId: body.templateId },
    });
    if (startNow) {
      logActivity(tx, {
        ...base,
        type: "phase.started",
        entityType: "phase",
        entityId: phases[0].id,
        summary: `started phase ${phases[0].name}`,
      });
    }
    for (const uid of memberIds) {
      if (uid === caller.uid) continue;
      logActivity(tx, {
        ...base,
        type: "member.added",
        entityType: "member",
        entityId: uid,
        summary: `added ${names[uid]} as ${memberRoles[uid]}`,
        meta: { uid, role: memberRoles[uid] },
      });
      writeNotification(tx, {
        uid,
        type: "member.added",
        title: `You were added to ${body.name}`,
        body: `${caller.user.fullName} added you as ${memberRoles[uid]}.`,
        link: `/projects/${projectRef.id}`,
      });
    }
    return code;
  });

  return { id: projectRef.id, code };
});
