import "server-only";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { Errors } from "@/lib/api/errors";
import { CODE_MASTERS, type CodeMasterKind } from "@/lib/project-code";
import type { CodeMasterDoc } from "@/lib/types";

export const masterCol = (kind: CodeMasterKind) =>
  adminDb().collection(CODE_MASTERS[kind].collection);

export function parseKind(kind: string): CodeMasterKind {
  if (kind in CODE_MASTERS) return kind as CodeMasterKind;
  throw Errors.notFound("Code list");
}

/**
 * Reads master entries inside a transaction (must run before any write in it).
 * `requireActive` lists ids that are newly being selected — those must not be deactivated.
 */
export async function readMasters(
  tx: Transaction,
  kind: CodeMasterKind,
  ids: string[],
  requireActive: Iterable<string> = ids,
): Promise<Map<string, CodeMasterDoc>> {
  const unique = [...new Set(ids)];
  const out = new Map<string, CodeMasterDoc>();
  if (!unique.length) return out;
  const snaps = await tx.getAll(...unique.map((id) => masterCol(kind).doc(id)));
  for (const s of snaps) {
    if (!s.exists)
      throw Errors.invalid(`${CODE_MASTERS[kind].label} not found. Reload and try again.`);
    out.set(s.id, { id: s.id, ...s.data() } as CodeMasterDoc);
  }
  for (const id of requireActive) {
    const m = out.get(id);
    if (m && !m.isActive)
      throw Errors.invalid(`${CODE_MASTERS[kind].label} "${m.name}" is deactivated.`);
  }
  return out;
}

/** Adjusts server-maintained usage counters. Call only after all reads in the transaction. */
export function bumpUsage(tx: Transaction, kind: CodeMasterKind, deltas: Map<string, number>) {
  for (const [id, d] of deltas) {
    if (!d) continue;
    tx.update(masterCol(kind).doc(id), { usageCount: FieldValue.increment(d) });
  }
}

/** Per-master difference in references between two lists of ids. */
export function usageDelta(
  before: (string | null | undefined)[],
  after: (string | null | undefined)[],
) {
  const m = new Map<string, number>();
  for (const id of before) if (id) m.set(id, (m.get(id) ?? 0) - 1);
  for (const id of after) if (id) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}
