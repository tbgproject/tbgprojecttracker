"use client";

import { useEffect, useState } from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type Query,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { Scope } from "@/lib/permissions";
import { useMyWork } from "./use-my-work";
import { CODE_MASTERS, type CodeMasterKind } from "@/lib/project-code";
import type {
  ActivityDoc,
  CodeMasterDoc,
  CommentDoc,
  DeletionDoc,
  IssueDoc,
  IssueEventDoc,
  LifecycleTemplateDoc,
  PhaseDoc,
  ProjectDoc,
  RoleDoc,
  TaskDoc,
  TimelineChangeDoc,
  UserDoc,
  WorkUpdateDoc,
} from "@/lib/types";

export type LiveResult<T> = { data: T[]; loading: boolean; error: Error | null };

/** Live query; unsubscribes on unmount / when `key` changes. Pass null to skip. */
export function useLiveQuery<T>(q: Query<DocumentData> | null, key: string): LiveResult<T> {
  const [state, setState] = useState<LiveResult<T>>({ data: [], loading: !!q, error: null });
  useEffect(() => {
    if (!q) return;
    return onSnapshot(
      q,
      (snap) =>
        setState({
          data: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T),
          loading: false,
          error: null,
        }),
      (error) => setState({ data: [], loading: false, error }),
    );
    // `key` identifies the query; Query objects aren't referentially stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return q ? state : { data: [], loading: false, error: null };
}

export function useUsers() {
  return useLiveQuery<UserDoc>(query(collection(db, "users"), orderBy("fullName")), "users");
}

export function useRoles() {
  return useLiveQuery<RoleDoc>(query(collection(db, "roles"), orderBy("name")), "roles");
}

// ─── Phase 2: projects & lifecycle ───────────────────────────────────────────

export function useTemplates() {
  return useLiveQuery<LifecycleTemplateDoc>(
    query(collection(db, "lifecycleTemplates"), orderBy("name")),
    "templates",
  );
}

/** Project types, companies or phases from the code masters, ordered by code. */
export function useCodeMasters(kind: CodeMasterKind, enabled = true) {
  return useLiveQuery<CodeMasterDoc>(
    enabled ? query(collection(db, CODE_MASTERS[kind].collection), orderBy("code")) : null,
    `codeMasters:${kind}:${enabled}`,
  );
}

/** Projects the user may see: all, or only those they're a member of (query matches the rules). */
export function useProjects(uid: string | undefined, scope: Scope, enabled = true) {
  const q =
    !enabled || !uid
      ? null
      : scope === "all"
        ? query(collection(db, "projects"))
        : query(collection(db, "projects"), where("memberIds", "array-contains", uid));
  return useLiveQuery<ProjectDoc>(q, `projects:${scope}:${uid}:${enabled}`);
}

export function usePhases(pid: string | null) {
  return useLiveQuery<PhaseDoc>(
    pid ? query(collection(db, "projects", pid, "phases"), orderBy("order")) : null,
    `phases:${pid}`,
  );
}

export function useTimelineChanges(pid: string | null) {
  return useLiveQuery<TimelineChangeDoc>(
    pid
      ? query(
          collection(db, "projects", pid, "timelineChanges"),
          orderBy("createdAt", "desc"),
          limit(50),
        )
      : null,
    `tl:${pid}`,
  );
}

/** A project's activity (equality filter only, sorted here — needs no composite index). */
export function useProjectActivity(pid: string | null, max = 50) {
  const r = useLiveQuery<ActivityDoc>(
    pid ? query(collection(db, "activity"), where("projectId", "==", pid)) : null,
    `act:${pid}`,
  );
  return { ...r, data: newestFirst(r.data).slice(0, max) };
}

const ms = (t: unknown) =>
  t && typeof (t as { toMillis?: () => number }).toMillis === "function"
    ? (t as { toMillis: () => number }).toMillis()
    : Number.MAX_SAFE_INTEGER;
function newestFirst<T extends { createdAt?: unknown }>(xs: T[]): T[] {
  return [...xs].sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}

/** Live single document. */
export function useLiveDoc<T>(path: string | null): {
  data: T | null;
  loading: boolean;
  error: Error | null;
} {
  const [state, setState] = useState<{
    data: T | null;
    loading: boolean;
    error: Error | null;
    path: string | null;
  }>({
    data: null,
    loading: true,
    error: null,
    path,
  });
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      doc(db, path),
      (s) =>
        setState({
          data: s.exists() ? ({ id: s.id, ...s.data() } as T) : null,
          loading: false,
          error: null,
          path,
        }),
      (error) => setState({ data: null, loading: false, error, path }),
    );
  }, [path]);
  if (!path) return { data: null, loading: false, error: null };
  if (state.path !== path) return { data: null, loading: true, error: null };
  return state;
}

// ─── Phase 3: tasks ──────────────────────────────────────────────────────────
export function useProjectTasks(pid: string | null) {
  return useLiveQuery<TaskDoc>(
    pid ? query(collection(db, "projects", pid, "tasks")) : null,
    `tasks:${pid}`,
  );
}

export function useTaskUpdates(pid: string | null, taskId: string | null) {
  return useLiveQuery<WorkUpdateDoc>(
    pid && taskId
      ? query(
          collection(db, "projects", pid, "tasks", taskId, "updates"),
          orderBy("createdAt", "desc"),
          limit(100),
        )
      : null,
    `updates:${pid}:${taskId}`,
  );
}

/** My tasks — served by /api/me/work (no collection-group index needed). */
export function useMyTasks(uid: string | null) {
  const w = useMyWork(!!uid);
  return { data: w.data.tasks, loading: w.loading, error: w.error };
}

/** My own activity (equality filter only, sorted here — needs no composite index). */
export function useMyActivity(uid: string | null, max = 20) {
  const r = useLiveQuery<ActivityDoc>(
    uid ? query(collection(db, "activity"), where("actorId", "==", uid)) : null,
    `myact:${uid}`,
  );
  return { ...r, data: newestFirst(r.data).slice(0, max) };
}

export function useRecentActivity(enabled: boolean, max = 20) {
  return useLiveQuery<ActivityDoc>(
    enabled ? query(collection(db, "activity"), orderBy("createdAt", "desc"), limit(max)) : null,
    `recent:${enabled}:${max}`,
  );
}

// ─── Phase 4: issues ─────────────────────────────────────────────────────────
export function useProjectIssues(pid: string | null) {
  return useLiveQuery<IssueDoc>(
    pid ? query(collection(db, "projects", pid, "issues")) : null,
    `issues:${pid}`,
  );
}

export function useIssueEvents(pid: string | null, issueId: string | null) {
  return useLiveQuery<IssueEventDoc>(
    pid && issueId
      ? query(collection(db, "projects", pid, "issues", issueId, "events"), orderBy("createdAt"))
      : null,
    `ievents:${pid}:${issueId}`,
  );
}

export function useIssueComments(pid: string | null, issueId: string | null) {
  return useLiveQuery<CommentDoc>(
    pid && issueId
      ? query(collection(db, "projects", pid, "issues", issueId, "comments"), orderBy("createdAt"))
      : null,
    `icomments:${pid}:${issueId}`,
  );
}

/** Issues assigned to me — served by /api/me/work. */
export function useMyIssues(uid: string | null) {
  const w = useMyWork(!!uid);
  return { data: w.data.issues, loading: w.loading, error: w.error };
}

// ─── Phase 6: reports ────────────────────────────────────────────────────────
/**
 * Activity within a date range. With `actorId` the query is constrained to that person
 * (needed for "self" scope so the rules can prove it); otherwise the whole range.
 */
export function useActivityRange(start: Date, end: Date, actorId: string | null, enabled = true) {
  // With actorId: equality filter only (rules can prove it; no composite index), range applied here.
  const q = !enabled
    ? null
    : actorId
      ? query(collection(db, "activity"), where("actorId", "==", actorId))
      : query(
          collection(db, "activity"),
          where("createdAt", ">=", start),
          where("createdAt", "<", end),
          orderBy("createdAt", "desc"),
        );
  const r = useLiveQuery<ActivityDoc>(
    q,
    `range:${start.getTime()}:${end.getTime()}:${actorId}:${enabled}`,
  );
  if (!actorId) return r;
  const a = start.getTime();
  const b = end.getTime();
  return {
    ...r,
    data: newestFirst(r.data).filter((x) => {
      const t = ms(x.createdAt);
      return t >= a && t < b;
    }),
  };
}

// ─── Audit log ───────────────────────────────────────────────────────────────
export function useDeletions(enabled: boolean, max: number) {
  return useLiveQuery<DeletionDoc>(
    enabled ? query(collection(db, "deletions"), orderBy("createdAt", "desc"), limit(max)) : null,
    `deletions:${enabled}:${max}`,
  );
}
