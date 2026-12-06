import "server-only";
import { Timestamp, type Transaction, type WriteBatch } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { dateKey } from "@/lib/dates";

export type ActivityEntityType =
  | "project"
  | "phase"
  | "task"
  | "update"
  | "issue"
  | "member"
  | "timeline"
  | "user"
  | "role"
  | "template"
  | "codeMaster"
  | "message"
  | "comment";

export type ActivityInput = {
  actorId: string;
  type: string;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  projectId?: string | null;
  projectName?: string | null;
  meta?: Record<string, unknown>;
};

let lastMs = 0;

/**
 * Adds an activity (audit log) entry to an existing batch or transaction. Never skip this on a mutation.
 * Timestamps are strictly increasing per server instance so entries written together keep their order.
 */
export function logActivity(writer: WriteBatch | Transaction, input: ActivityInput) {
  lastMs = Math.max(Date.now(), lastMs + 1);
  const ref = adminDb().collection("activity").doc();
  const data = {
    ...input,
    projectId: input.projectId ?? null,
    projectName: input.projectName ?? null,
    meta: input.meta ?? {},
    createdAt: Timestamp.fromMillis(lastMs),
    dateKey: dateKey(new Date(lastMs)),
  };
  (writer as WriteBatch).set(ref, data);
  return ref;
}
