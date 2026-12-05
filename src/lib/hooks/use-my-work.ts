"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, onMutated } from "@/lib/api/client";
import type { IssueDoc, TaskDoc, TS } from "@/lib/types";

type Raw = { tasks: Record<string, unknown>[]; issues: Record<string, unknown>[] };

/** Millis → Timestamp-like so UI code can call toDate()/toMillis(). */
function ts(v: unknown): TS | null {
  if (typeof v !== "number") return (v as TS) ?? null;
  return { toDate: () => new Date(v), toMillis: () => v };
}
function revive<T>(o: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...o };
  for (const k of ["createdAt", "updatedAt", "lastUpdateAt", "resolvedAt", "closedAt"])
    if (k in out) out[k] = ts(out[k]);
  return out as T;
}

let cache: { at: number; data: { tasks: TaskDoc[]; issues: IssueDoc[] } } | null = null;
const listeners = new Set<() => void>();

/**
 * Tasks and issues assigned to me, from /api/me/work (no collection-group index needed).
 * Refreshes after any mutation, when the tab regains focus, and every 30 seconds.
 */
export function useMyWork(enabled = true) {
  const [state, setState] = useState(() => ({
    data: cache?.data ?? { tasks: [] as TaskDoc[], issues: [] as IssueDoc[] },
    loading: !cache,
    error: null as Error | null,
  }));
  const inflight = useRef(false);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const r = await api<Raw>("/api/me/work");
      const data = {
        tasks: r.tasks.map((t) => revive<TaskDoc>(t)),
        issues: r.issues.map((x) => revive<IssueDoc>(x)),
      };
      cache = { at: Date.now(), data };
      listeners.forEach((l) => l());
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e as Error }));
    } finally {
      inflight.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const sync = () => cache && setState({ data: cache.data, loading: false, error: null });
    listeners.add(sync);
    if (!cache || Date.now() - cache.at > 5000) void load();
    const off = onMutated(() => void load());
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    const iv = setInterval(() => void load(), 30_000);
    return () => {
      listeners.delete(sync);
      off();
      window.removeEventListener("focus", onFocus);
      clearInterval(iv);
    };
  }, [enabled, load]);

  return { ...state, reload: load };
}
