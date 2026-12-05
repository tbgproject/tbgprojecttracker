"use client";

import { useEffect, useMemo, useState } from "react";
import { useMe } from "@/components/auth/auth-provider";
import { api } from "@/lib/api/client";
import { useActivityRange } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { scopeOf } from "@/lib/permissions";
import type { ActivityDoc } from "@/lib/types";
import type { PersonStatus } from "./employee-report-body";
import { useReportParams } from "./use-report-params";

export const ALL_PEOPLE = "all";

/** Shared by the screen and the print route so both show exactly the same numbers. */
export function useEmployeeReport() {
  const me = useMe();
  const dir = useDirectory();
  const canAll = me.isSuperAdmin || scopeOf(me, "reportsEmployee") === "all";
  const p = useReportParams({ person: canAll ? ALL_PEOPLE : me.id });
  const person = canAll ? (p.person ?? ALL_PEOPLE) : me.id;
  const team = person === ALL_PEOPLE;

  // "all" scope reads the whole range (filtered client-side); "self" must query by actorId (rules).
  const act = useActivityRange(p.bounds.start, p.bounds.end, canAll ? null : me.id);

  const activity = useMemo(
    () =>
      act.data.filter(
        (a: ActivityDoc) =>
          (team || a.actorId === person) && (!p.project || a.projectId === p.project),
      ),
    [act.data, team, person, p.project],
  );

  const projectOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of act.data) if (a.projectId && a.projectName) m.set(a.projectId, a.projectName);
    return [...m.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [act.data]);

  const [status, setStatus] = useState<{ uid: string; data: PersonStatus | null } | null>(null);
  useEffect(() => {
    if (team) return;
    let cancelled = false;
    api<PersonStatus>("/api/reports/person-status", { body: { uid: person } })
      .then((d) => !cancelled && setStatus({ uid: person, data: d }))
      .catch(() => !cancelled && setStatus({ uid: person, data: null }));
    return () => {
      cancelled = true;
    };
  }, [person, team]);

  return {
    ...p,
    canAll,
    person,
    team,
    personDoc: team ? null : (dir.byId.get(person) ?? null),
    people: dir.users.filter(
      (u) => u.status === "active" || act.data.some((a) => a.actorId === u.id),
    ),
    activity,
    loading: act.loading,
    error: act.error,
    projectOptions,
    status: status?.uid === person ? status.data : null,
  };
}
