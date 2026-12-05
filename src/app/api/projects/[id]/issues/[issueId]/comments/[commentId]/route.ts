import { Errors } from "@/lib/api/errors";
import { getCaller, handle } from "@/lib/api/server";
import { recordDeletion } from "@/lib/server/deletions";
import { findIssue } from "@/lib/server/issues";
import { assertProjectAccess, issuesCol, mutateProject } from "@/lib/server/projects";

/** Delete an issue comment (issues.delete; Super Admin always). */
export const DELETE = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/issues/[issueId]/comments/[commentId]">) => {
    const { id, issueId, commentId } = await ctx.params;
    const caller = await getCaller(req);
    const ref = issuesCol(id).doc(issueId).collection("comments").doc(commentId);
    await mutateProject(
      id,
      caller,
      async (c) => {
        assertProjectAccess(caller, c.project, "issues", "delete", "delete comments");
        const snap = await c.tx.get(ref);
        if (!snap.exists) throw Errors.notFound("Comment");
        const x = findIssue(c, issueId);
        x.commentCount = Math.max(0, (x.commentCount ?? 1) - 1);
        c.markIssue(x);
        c.tx.delete(ref);
        recordDeletion(
          c.tx,
          {
            actorId: caller.uid,
            entityType: "comment",
            entityId: commentId,
            label: `a comment on issue #${x.number}`,
            projectId: id,
            projectName: c.project.name,
            details: {
              issue: `#${x.number} ${x.title}`,
              author: snap.get("authorId"),
              text: snap.get("text"),
            },
          },
          { activity: false },
        );
        c.activity({
          type: "comment.deleted",
          entityType: "issue",
          entityId: issueId,
          summary: `deleted a comment on issue #${x.number}`,
        });
      },
      { issues: true },
    );
    return { ok: true };
  },
);
