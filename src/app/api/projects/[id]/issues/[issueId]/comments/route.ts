import { FieldValue } from "firebase-admin/firestore";
import { getCaller, handle, parseBody } from "@/lib/api/server";
import { commentSchema } from "@/lib/schemas/issues";
import { findIssue } from "@/lib/server/issues";
import { assertProjectAccess, issuesCol, mutateProject } from "@/lib/server/projects";

/** Comment on an issue: anyone who can log or resolve issues on the project, or the assignee. */
export const POST = handle(
  async (req, ctx: RouteContext<"/api/projects/[id]/issues/[issueId]/comments">) => {
    const { id, issueId } = await ctx.params;
    const caller = await getCaller(req);
    const { text } = await parseBody(req, commentSchema);

    return mutateProject(
      id,
      caller,
      (c) => {
        const x = findIssue(c, issueId);
        if (x.assigneeId !== caller.uid) {
          try {
            assertProjectAccess(caller, c.project, "issues", "log", "comment on issues");
          } catch {
            assertProjectAccess(caller, c.project, "issues", "resolve", "comment on issues");
          }
        }
        const ref = issuesCol(id).doc(issueId).collection("comments").doc();
        c.tx.set(ref, { authorId: caller.uid, text, createdAt: FieldValue.serverTimestamp() });
        x.commentCount = (x.commentCount ?? 0) + 1;
        c.markIssue(x);
        c.activity({
          type: "issue.commented",
          entityType: "issue",
          entityId: issueId,
          summary: `commented on issue #${x.number}: ${text.length > 80 ? `${text.slice(0, 77)}…` : text}`,
          meta: { number: x.number },
        });
        for (const uid of new Set([x.reportedBy, x.assigneeId].filter((u): u is string => !!u))) {
          c.notify({
            uid,
            type: "issue.comment",
            title: `New comment on #${x.number}`,
            body: `${caller.user.fullName}: ${text.slice(0, 140)}`,
            link: `/projects/${id}/issues?issue=${issueId}`,
          });
        }
        return { id: ref.id };
      },
      { issues: true },
    );
  },
);
