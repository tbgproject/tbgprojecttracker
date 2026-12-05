"use client";

import { createContext, useContext, useMemo } from "react";
import { useMe } from "@/components/auth/auth-provider";
import { useLiveDoc, usePhases } from "@/lib/hooks/use-firestore";
import { can, scopeOf, type ActionOf, type ModuleKey } from "@/lib/permissions";
import type { PhaseDoc, ProjectDoc } from "@/lib/types";

type Ctx = {
  project: ProjectDoc;
  phases: PhaseDoc[];
  phasesLoading: boolean;
  /** Mirrors the server's assertProjectAccess: permission + scope/membership + viewer is read-only. */
  canDo: <M extends ModuleKey>(module: M, action: ActionOf<M>) => boolean;
  isMember: boolean;
};

const ProjectCtx = createContext<Ctx | null>(null);

export function useProjectLoader(id: string) {
  return useLiveDoc<ProjectDoc>(`projects/${id}`);
}

export function ProjectProvider({
  project,
  children,
}: {
  project: ProjectDoc;
  children: React.ReactNode;
}) {
  const me = useMe();
  const phases = usePhases(can(me, "lifecycle", "view") ? project.id : null);
  const value = useMemo<Ctx>(() => {
    const isMember = project.memberIds.includes(me.id);
    const viewer = project.memberRoles?.[me.id] === "viewer";
    return {
      project,
      phases: phases.data,
      phasesLoading: phases.loading,
      isMember,
      canDo: (module, action) => {
        if (me.isSuperAdmin) return true;
        if (!can(me, module, action)) return false;
        const all = scopeOf(me, module) === "all";
        if (!all && !isMember) return false;
        if (action !== "view" && viewer && !all) return false;
        return true;
      },
    };
  }, [project, phases.data, phases.loading, me]);
  return <ProjectCtx.Provider value={value}>{children}</ProjectCtx.Provider>;
}

export function useProject() {
  const v = useContext(ProjectCtx);
  if (!v) throw new Error("useProject must be used inside ProjectProvider");
  return v;
}
