"use client";

import { useMemo } from "react";
import { useMe } from "@/components/auth/auth-provider";
import { can, scopeOf } from "@/lib/permissions";
import { useProjects } from "./use-firestore";

/**
 * projectId → current code for the projects this user can see. Activity entries carry only the
 * project id and name, so reports look the code up here (missing = project not visible / deleted).
 */
export function useProjectCodes(): Map<string, string> {
  const me = useMe();
  const projects = useProjects(
    me.id,
    scopeOf(me, "projects"),
    can(me, "projects", "view") || can(me, "reportsManagement", "view"),
  );
  return useMemo(() => new Map(projects.data.map((p) => [p.id, p.code])), [projects.data]);
}
