import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { Errors } from "@/lib/api/errors";
import type { IssueDoc, IssueEventDoc } from "@/lib/types";
import { issuesCol, type ProjectTxCtx } from "./projects";

export const ISSUE_TYPE_LABEL = {
  bug: "Bug",
  blocker: "Blocker",
  risk: "Risk",
  change_request: "Change request",
  question: "Question",
} as const;

export function findIssue(c: ProjectTxCtx, id: string): IssueDoc {
  const x = c.issues.find((i) => i.id === id);
  if (!x) throw Errors.notFound("Issue");
  return x;
}

let seq = 0;
/** Issue history event (who did what, when) — written in the same transaction. */
export function issueEvent(
  c: ProjectTxCtx,
  issueId: string,
  e: Omit<IssueEventDoc, "id" | "createdAt">,
) {
  const ref = issuesCol(c.pid).doc(issueId).collection("events").doc();
  c.tx.set(ref, { ...e, createdAt: Timestamp.fromMillis(Date.now() + (seq++ % 1000)) });
}
