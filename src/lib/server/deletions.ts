import "server-only";
import { Timestamp, type Transaction, type WriteBatch } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { logActivity, type ActivityEntityType } from "@/lib/activity";
import { dateKey } from "@/lib/dates";

export type DeletionInput = {
  actorId: string;
  entityType: ActivityEntityType;
  entityId: string;
  /** Human label, e.g. "Task 'Homepage UI'" */
  label: string;
  projectId?: string | null;
  projectName?: string | null;
  /** Small snapshot of the deleted record, shown in the Audit Log. */
  details?: Record<string, unknown>;
  reason?: string;
};

/** Records a deletion in the audit trail (deletions collection + activity log). Never skip this. */
export function recordDeletion(
  writer: WriteBatch | Transaction,
  d: DeletionInput,
  opts: { activity?: boolean } = {},
) {
  const ref = adminDb().collection("deletions").doc();
  (writer as WriteBatch).set(ref, {
    ...d,
    projectId: d.projectId ?? null,
    projectName: d.projectName ?? null,
    details: sanitize(d.details ?? {}),
    reason: d.reason ?? "",
    createdAt: Timestamp.now(),
    dateKey: dateKey(),
  });
  if (opts.activity === false) return ref;
  logActivity(writer, {
    actorId: d.actorId,
    type: `${d.entityType}.deleted`,
    entityType: d.entityType,
    entityId: d.entityId,
    summary: `deleted ${d.label}`,
    projectId: d.projectId ?? null,
    projectName: d.projectName ?? null,
    meta: { deletionId: ref.id },
  });
  return ref;
}

/** Keep snapshots small and Firestore-safe (drop nested subcollection data, timestamps → ISO). */
function sanitize(v: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (val === undefined) continue;
    if (val instanceof Timestamp) out[k] = val.toDate().toISOString();
    else if (typeof val === "string") out[k] = val.length > 500 ? `${val.slice(0, 497)}…` : val;
    else if (Array.isArray(val))
      out[k] = val
        .slice(0, 20)
        .map((x) => (typeof x === "object" ? JSON.stringify(x).slice(0, 200) : x));
    else if (val && typeof val === "object") out[k] = JSON.stringify(val).slice(0, 500);
    else out[k] = val;
  }
  return out;
}
