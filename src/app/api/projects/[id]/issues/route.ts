import { FieldValue } from "firebase-admin/firestore";
import { Errors } from "@/lib/api/errors";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { createIssueSchema } from "@/lib/schemas/issues";
import { ISSUE_TYPE_LABEL, issueEvent } from "@/lib/server/issues";
import { assertProjectAccess, issuesCol, mutateProject } from "@/lib/server/projects";
import { can } from "@/lib/permissions";
import type { IssueDoc } from "@/lib/types";

/** Log an issue. Numbers are a per-project sequence (#1, #2…). */
export const POST = handle(async (req, ctx: RouteContext<"/api/projects/[id]/issues">) => {
  const { id } = await ctx.params;
  const caller = await getCaller(req);
  const body = await parseBody(req, createIssueSchema);

  return mutateProject(
    id,
    caller,
    (c) => {
      assertProjectAccess(caller, c.project, "issues", "log", "log issues");
      if (body.assigneeId && !can(caller.user, "issues", "assign"))
        throw Errors.forbidden("assign issues");
      if (body.assigneeId && !c.project.memberIds.includes(body.assigneeId))
        throw Errors.invalid("The assignee must be a project member.");
      if (body.phaseId && !c.phases.some((p) => p.id === body.phaseId))
        throw Errors.invalid("That phase no longer exists.");

      const number = ((c.project as unknown as { issueSeq?: number }).issueSeq ?? 0) + 1;
      c.projectPatch.issueSeq = number;
      const issue: IssueDoc = {
        id: issuesCol(id).doc().id,
        projectId: id,
        projectName: c.project.name,
        number,
        ...body,
        status: "open",
        reportedBy: caller.uid,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNote: null,
        closedBy: null,
        closedAt: null,
        commentCount: 0,
      };
      Object.assign(issue, { createdAt: FieldValue.serverTimestamp() });
      c.markIssue(issue);
      issueEvent(c, issue.id, { actorId: caller.uid, type: "logged", to: "open" });
      c.activity({
        type: "issue.logged",
        entityType: "issue",
        entityId: issue.id,
        summary: `logged ${ISSUE_TYPE_LABEL[issue.type].toLowerCase()} #${number} '${issue.title}' (${issue.severity})`,
        meta: { number, severity: issue.severity, type: issue.type },
      });
      if (issue.assigneeId) {
        issueEvent(c, issue.id, { actorId: caller.uid, type: "assigned", to: issue.assigneeId });
        c.activity({
          type: "issue.assigned",
          entityType: "issue",
          entityId: issue.id,
          summary: `assigned issue #${number} '${issue.title}'`,
          meta: { number, assigneeId: issue.assigneeId },
        });
        c.notify({
          uid: issue.assigneeId,
          type: "issue.assigned",
          title: `Issue #${number} assigned to you`,
          body: `${c.project.name}: ${issue.title}`,
          link: `/projects/${id}/issues?issue=${issue.id}`,
        });
      }
      if (issue.severity === "critical") {
        c.notify({
          uid: c.project.managerId,
          type: "issue.critical",
          title: `Critical issue #${number} logged`,
          body: `${c.project.name}: ${issue.title}`,
          link: `/projects/${id}/issues?issue=${issue.id}`,
        });
      }
      return { id: issue.id, number };
    },
    { issues: true },
  );
});
