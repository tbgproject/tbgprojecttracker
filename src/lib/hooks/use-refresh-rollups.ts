"use client";

import { useEffect, useRef } from "react";
import { api } from "@/lib/api/client";
import { dateKey } from "@/lib/dates";
import type { ProjectDoc } from "@/lib/types";

const asked = new Set<string>();

/**
 * Keeps time-based roll-ups (expected progress, health, overdue counts) current without a cron:
 * projects not recomputed today are refreshed once per session when someone views them.
 */
export function useRefreshRollups(projects: ProjectDoc[]) {
  const busy = useRef(false);
  useEffect(() => {
    const today = dateKey();
    const stale = projects
      .filter((p) => p.rollupDate !== today && p.status !== "archived" && !asked.has(p.id))
      .map((p) => p.id)
      .slice(0, 50);
    if (stale.length === 0 || busy.current) return;
    busy.current = true;
    stale.forEach((id) => asked.add(id));
    api("/api/projects/refresh", { body: { ids: stale } })
      .catch(() => stale.forEach((id) => asked.delete(id)))
      .finally(() => {
        busy.current = false;
      });
  }, [projects]);
}
