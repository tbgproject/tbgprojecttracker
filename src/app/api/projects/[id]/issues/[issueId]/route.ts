import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { updateIssueSchema } from "@/lib/schemas/issues";
import { recordDeletion } from "@/lib/server/deletions";
import { findIssue, issueEvent } from "@/lib/server/issues";
import { assertProjectAccess, issuesCol, mutateProject } from "@/lib/server/projects";

/** Edit an issue's details: the reporter, or anyone who can assign issues. */
export const PATCH = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/issues/[issueId]">) => {
    const { id, issueId } = await ctx.params;
    const caller = await getCaller(req);
    const body = await parseBody(req, updateIssueSchema);

    await mutateProject(
      id,
      caller,
      (c) => {
        const x = findIssue(c, issueId);
        try {
          assertProjectAccess(caller, c.project, "issues", "assign", "edit this issue");
        } catch (e) {
          if (x.reportedBy !== caller.uid) throw e;
          assertProjectAccess(caller, c.project, "issues", "log", "edit this issue");
        }
        if (body.phaseId && !c.phases.some((p) => p.id === body.phaseId))
          throw Errors.invalid("That phase no longer exists.");
        const changed = (Object.keys(body) as (keyof typeof body)[]).filter(
          (k) => JSON.stringify(body[k]) !== JSON.stringify(x[k as keyof typeof x]),
        );
        if (!changed.length) return;
        Object.assign(x, body);
        c.markIssue(x);
        issueEvent(c, issueId, { actorId: caller.uid, type: "edited", note: changed.join(", ") });
        c.activity({
          type: "issue.updated",
          entityType: "issue",
          entityId: issueId,
          summary: `edited issue #${x.number} '${x.title}' (${changed.join(", ")})`,
          meta: { number: x.number, fields: changed },
        });
      },
      { issues: true },
    );
    return { ok: true };
  },
);

/** Delete an issue (issues.delete). Prefer closing — deletion removes its comments and history. */
export const DELETE = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/issues/[issueId]">) => {
    const { id, issueId } = await ctx.params;
    const caller = await getCaller(req);
    const ref = issuesCol(id).doc(issueId);
    const children = [
      ...(await ref.collection("comments").listDocuments()),
      ...(await ref.collection("events").listDocuments()),
    ];

    await mutateProject(
      id,
      caller,
      (c) => {
        assertProjectAccess(caller, c.project, "issues", "delete", "delete issues");
        const x = findIssue(c, issueId);
        c.deleteIssue(issueId);
        for (const d of children) c.tx.delete(d);
        recordDeletion(
          c.tx,
          {
            actorId: caller.uid,
            entityType: "issue",
            entityId: issueId,
            label: `issue #${x.number} '${x.title}'`,
            projectId: id,
            projectName: c.project.name,
            details: {
              number: x.number,
              title: x.title,
              type: x.type,
              severity: x.severity,
              status: x.status,
              description: x.description,
              comments: x.commentCount,
            },
          },
          { activity: false },
        );
        c.activity({
          type: "issue.deleted",
          entityType: "issue",
          entityId: issueId,
          summary: `deleted issue #${x.number} '${x.title}'`,
          meta: { number: x.number },
        });
      },
      { issues: true },
    );
    return { ok: true };
  },
);
