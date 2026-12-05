import { Timestamp } from "firebase-admin/firestore";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { issueActionSchema } from "@/lib/schemas/issues";
import { findIssue, issueEvent } from "@/lib/server/issues";
import { assertProjectAccess, mutateProject, userName } from "@/lib/server/projects";

/** Issue workflow: assign → start → resolve (with note) → close → reopen. Every step is logged. */
export const POST = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/issues/[issueId]/action">) => {
    const { id, issueId } = await ctx.params;
    const caller = await getCaller(req);
    const body = await parseBody(req, issueActionSchema);
    const assigneeName =
      body.action === "assign" && body.assigneeId ? await userName(body.assigneeId) : null;

    await mutateProject(
      id,
      caller,
      (c) => {
        const x = findIssue(c, issueId);
        const link = `/projects/${id}/issues?issue=${issueId}`;
        const tag = `#${x.number} '${x.title}'`;
        const from = x.status;
        const isOpen = x.status === "open" || x.status === "in_progress" || x.status === "reopened";

        switch (body.action) {
          case "assign": {
            assertProjectAccess(caller, c.project, "issues", "assign", "assign issues");
            if (body.assigneeId && !c.project.memberIds.includes(body.assigneeId)) {
              throw Errors.invalid("The assignee must be a project member.");
            }
            if (x.assigneeId === body.assigneeId) return;
            issueEvent(c, issueId, {
              actorId: caller.uid,
              type: "assigned",
              from: x.assigneeId,
              to: body.assigneeId,
            });
            x.assigneeId = body.assigneeId;
            c.activity({
              type: "issue.assigned",
              entityType: "issue",
              entityId: issueId,
              summary: body.assigneeId
                ? `assigned issue ${tag} to ${assigneeName}`
                : `unassigned issue ${tag}`,
              meta: { number: x.number, assigneeId: body.assigneeId },
            });
            if (body.assigneeId) {
              c.notify({
                uid: body.assigneeId,
                type: "issue.assigned",
                title: `Issue #${x.number} assigned to you`,
                body: `${c.project.name}: ${x.title}`,
                link,
              });
            }
            break;
          }
          case "start": {
            if (x.assigneeId !== caller.uid)
              assertProjectAccess(caller, c.project, "issues", "resolve", "work on this issue");
            if (!isOpen || x.status === "in_progress")
              throw Errors.conflict("Only an open issue can be started.");
            x.status = "in_progress";
            if (!x.assigneeId) x.assigneeId = caller.uid;
            issueEvent(c, issueId, {
              actorId: caller.uid,
              type: "started",
              from,
              to: "in_progress",
            });
            c.activity({
              type: "issue.started",
              entityType: "issue",
              entityId: issueId,
              summary: `started working on issue ${tag}`,
              meta: { number: x.number },
            });
            break;
          }
          case "resolve": {
            assertProjectAccess(caller, c.project, "issues", "resolve", "resolve issues");
            if (!isOpen) throw Errors.conflict("This issue is already resolved or closed.");
            x.status = "resolved";
            x.resolvedBy = caller.uid;
            x.resolvedAt = Timestamp.now();
            x.resolutionNote = body.note;
            issueEvent(c, issueId, {
              actorId: caller.uid,
              type: "resolved",
              from,
              to: "resolved",
              note: body.note,
            });
            c.activity({
              type: "issue.resolved",
              entityType: "issue",
              entityId: issueId,
              summary: `resolved issue ${tag}: ${body.note.length > 80 ? `${body.note.slice(0, 77)}…` : body.note}`,
              meta: { number: x.number, severity: x.severity, note: body.note },
            });
            c.notify({
              uid: x.reportedBy,
              type: "issue.resolved",
              title: `Issue #${x.number} resolved`,
              body: `${caller.user.fullName}: ${body.note}`,
              link,
            });
            break;
          }
          case "close": {
            assertProjectAccess(caller, c.project, "issues", "close", "close issues");
            if (x.status === "closed") throw Errors.conflict("This issue is already closed.");
            x.status = "closed";
            x.closedBy = caller.uid;
            x.closedAt = Timestamp.now();
            issueEvent(c, issueId, {
              actorId: caller.uid,
              type: "closed",
              from,
              to: "closed",
              note: body.note || null,
            });
            c.activity({
              type: "issue.closed",
              entityType: "issue",
              entityId: issueId,
              summary: `closed issue ${tag}${body.note ? ` — ${body.note}` : ""}`,
              meta: { number: x.number },
            });
            for (const uid of new Set(
              [x.reportedBy, x.assigneeId].filter((u): u is string => !!u),
            )) {
              c.notify({
                uid,
                type: "issue.closed",
                title: `Issue #${x.number} closed`,
                body: `${c.project.name}: ${x.title}`,
                link,
              });
            }
            break;
          }
          case "reopen": {
            assertProjectAccess(caller, c.project, "issues", "close", "reopen issues");
            if (isOpen) throw Errors.conflict("This issue is still open.");
            x.status = "reopened";
            x.closedBy = null;
            x.closedAt = null;
            x.resolvedBy = null;
            x.resolvedAt = null;
            issueEvent(c, issueId, {
              actorId: caller.uid,
              type: "reopened",
              from,
              to: "reopened",
              note: body.note,
            });
            c.activity({
              type: "issue.reopened",
              entityType: "issue",
              entityId: issueId,
              summary: `reopened issue ${tag}: ${body.note}`,
              meta: { number: x.number, note: body.note },
            });
            if (x.assigneeId)
              c.notify({
                uid: x.assigneeId,
                type: "issue.reopened",
                title: `Issue #${x.number} reopened`,
                body: body.note,
                link,
              });
            break;
          }
        }
        c.markIssue(x);
      },
      { issues: true },
    );
    return { ok: true };
  },
);
