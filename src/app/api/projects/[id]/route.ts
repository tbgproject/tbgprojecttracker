import { FieldValue } from "firebase-admin/firestore";
import { getCaller, handle, parseBody, requireSuper } from "@/lib/api/server";
import { masterCol } from "@/lib/server/code-masters";
import { recordDeletion } from "@/lib/server/deletions";
import type { ProjectDoc } from "@/lib/types";
import { Errors } from "@/lib/api/errors";
import { adminDb } from "@/lib/firebase/admin";
import { projectBasicsSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject, userName } from "@/lib/server/projects";

/** Edit project basics (name, description, category, priority, client, manager, vendor). */
export const PATCH = handle(async (req, ctx: RouteContext<"/api/projects/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, projectBasicsSchema);
  const mgr = await adminDb().doc(`users/${body.managerId}`).get();
  if (!mgr.exists || mgr.data()?.status !== "active")
    throw Errors.invalid("Choose an active project manager.");
  const mgrName = await userName(body.managerId);

  await mutateProject(id, caller, ({ project, projectPatch, activity, notify }) => {
    assertProjectAccess(caller, project, "projects", "edit", "edit this project");
    Object.assign(projectPatch, {
      ...body,
      vendor: body.vendor && Object.values(body.vendor).some(Boolean) ? body.vendor : null,
    });
    const changed: string[] = [];
    if (body.name !== project.name) changed.push("name");
    if (body.managerId !== project.managerId) {
      changed.push("manager");
      projectPatch.memberRoles = { ...project.memberRoles, [body.managerId]: "manager" };
      projectPatch.memberIds = Array.from(new Set([...project.memberIds, body.managerId]));
      notify({
        uid: body.managerId,
        type: "member.added",
        title: `You're now managing ${body.name}`,
        body: `${caller.user.fullName} made you the project manager.`,
        link: `/projects/${id}`,
      });
    }
    activity({
      type: "project.updated",
      entityType: "project",
      entityId: id,
      summary:
        body.managerId !== project.managerId
          ? `changed the project manager to ${mgrName}`
          : `updated project details${changed.length ? ` (${changed.join(", ")})` : ""}`,
    });
  });
  return { ok: true };
});

/** Permanently delete a project and everything inside it — Super Admin only. Recorded in the Audit Log. */
export const DELETE = handle(async (req, ctx: RouteContext<"/api/projects/[id]">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  requireSuper(caller, "delete projects");
  const db = adminDb();
  const ref = db.doc(`projects/${id}`);
  const snap = await ref.get();
  if (!snap.exists) throw Errors.notFound("Project");
  const p = snap.data() as ProjectDoc;
  const [tasks, issues, messages, phases] = await Promise.all([
    ref.collection("tasks").count().get(),
    ref.collection("issues").count().get(),
    ref.collection("messages").count().get(),
    ref.collection("phases").select("phaseMasterId").get(),
  ]);
  const batch = db.batch();
  // Release code-master usage so unused codes become editable again.
  const dec = FieldValue.increment(-1);
  if (p.projectTypeId) batch.update(masterCol("types").doc(p.projectTypeId), { usageCount: dec });
  if (p.companyId) batch.update(masterCol("companies").doc(p.companyId), { usageCount: dec });
  const perPhase = new Map<string, number>();
  for (const d of phases.docs) {
    const mid = d.get("phaseMasterId") as string | undefined;
    if (mid) perPhase.set(mid, (perPhase.get(mid) ?? 0) - 1);
  }
  for (const [mid, n] of perPhase)
    batch.update(masterCol("phases").doc(mid), { usageCount: FieldValue.increment(n) });
  recordDeletion(batch, {
    actorId: caller.uid,
    entityType: "project",
    entityId: id,
    label: `project ${p.code} · ${p.name}`,
    projectId: id,
    projectName: p.name,
    details: {
      code: p.code,
      name: p.name,
      status: p.status,
      progress: p.progress,
      currentPhase: p.currentPhaseName,
      members: p.memberIds.length,
      tasks: tasks.data().count,
      issues: issues.data().count,
      messages: messages.data().count,
    },
  });
  await batch.commit();
  await db.recursiveDelete(ref);
  return { ok: true };
});
