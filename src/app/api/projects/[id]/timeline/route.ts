import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { fmtDate } from "@/lib/dates";
import { timelineChangeSchema } from "@/lib/schemas/lifecycle";
import { assertProjectAccess, mutateProject } from "@/lib/server/projects";

/** Change planned dates (needs lifecycle.changeTimeline + a reason). Baseline is never touched. */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/timeline">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, timelineChangeSchema);

  await mutateProject(id, caller, (c) => {
    assertProjectAccess(caller, c.project, "lifecycle", "changeTimeline", "change the timeline");
    const changes = [];
    for (const ch of body.changes) {
      const phase = c.phases.find((p) => p.id === ch.phaseId);
      if (!phase) throw Errors.notFound("Phase");
      if (phase.plannedStart === ch.plannedStart && phase.plannedEnd === ch.plannedEnd) continue;
      changes.push({
        phaseId: phase.id,
        phaseName: phase.name,
        oldStart: phase.plannedStart,
        oldEnd: phase.plannedEnd,
        newStart: ch.plannedStart,
        newEnd: ch.plannedEnd,
      });
      phase.plannedStart = ch.plannedStart;
      phase.plannedEnd = ch.plannedEnd;
      c.markPhase(phase);
    }
    if (changes.length === 0) throw Errors.invalid("No dates were changed.");

    c.tx.set(adminDb().collection(`projects/${id}/timelineChanges`).doc(), {
      actorId: caller.uid,
      reason: body.reason,
      changes,
      createdAt: FieldValue.serverTimestamp(),
    });
    const first = changes[0];
    c.activity({
      type: "timeline.changed",
      entityType: "timeline",
      entityId: id,
      summary:
        changes.length === 1
          ? `moved ${first.phaseName} to ${fmtDate(first.newStart)} – ${fmtDate(first.newEnd)}: ${body.reason}`
          : `changed the timeline of ${changes.length} phases: ${body.reason}`,
      meta: { changes, reason: body.reason },
    });
  });
  return { ok: true };
});
