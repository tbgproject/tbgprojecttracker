"use client";

import { Flag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/components/auth/auth-provider";
import {
  IssueStatusBadge,
  SeverityBadge,
  SEVERITY_META,
  ISSUE_STATUS_META,
} from "@/components/issues/issue-meta";
import { HealthBadge, PhaseChip, ProgressBar, StatusBadge } from "@/components/projects/badges";
import { Gantt } from "@/components/projects/gantt";
import { PhaseStepper } from "@/components/projects/phase-stepper";
import { SlipDays } from "@/components/projects/projects-list";
import { UserAvatar } from "@/components/users/user-avatar";
import { dateKey, fmtDate } from "@/lib/dates";
import { usePhases, useProjectIssues } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { can, scopeOf } from "@/lib/permissions";
import type { ProjectDoc } from "@/lib/types";

/** Per-project one-pager for management: stepper, Gantt, key risks/issues, milestones, team. */
export function ProjectOnePager({ project: p }: { project: ProjectDoc }) {
  const me = useMe();
  const dir = useDirectory();
  const visible = (m: "lifecycle" | "issues") =>
    me.isSuperAdmin ||
    (can(me, m, "view") && (scopeOf(me, m) === "all" || p.memberIds.includes(me.id)));
  const phases = usePhases(visible("lifecycle") ? p.id : null);
  const issues = useProjectIssues(visible("issues") ? p.id : null);
  const risks = issues.data
    .filter((x) => ISSUE_STATUS_META[x.status].open)
    .sort(
      (a, b) =>
        SEVERITY_META[b.severity].rank - SEVERITY_META[a.severity].rank || a.number - b.number,
    )
    .slice(0, 8);
  const milestones = phases.data
    .filter((ph) => ph.status === "completed" && ph.actualEnd)
    .sort((a, b) => (b.actualEnd ?? "").localeCompare(a.actualEnd ?? ""))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="bg-card grid gap-4 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground font-mono text-xs">{p.code}</span>
            <StatusBadge status={p.status} />
            <HealthBadge health={p.health} />
          </div>
          <p className="mt-1 text-xl font-semibold">{p.name}</p>
          <p className="text-muted-foreground text-sm">
            Manager: {dir.name(p.managerId)}
            {p.client ? ` · ${p.client}` : ""}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Progress</p>
          <p className="text-2xl font-semibold tabular-nums">{p.progress}%</p>
          <ProgressBar value={p.progress} expected={p.expectedProgress} showLabel={false} />
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Current phase</p>
          <PhaseChip name={p.currentPhaseName} />
        </div>
        <div className="text-sm">
          <p className="text-muted-foreground text-xs">Baseline → forecast end</p>
          <p>
            {fmtDate(p.baselineEndDate)} → {fmtDate(p.forecastEndDate)}
          </p>
          <p className="text-xs">
            Slip <SlipDays days={p.slipDays} />
          </p>
        </div>
      </div>

      {visible("lifecycle") && (
        <Card className="break-inside-avoid">
          <CardHeader>
            <CardTitle className="text-base">Lifecycle</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {phases.loading ? (
              <Skeleton className="h-40" />
            ) : (
              <>
                <PhaseStepper phases={phases.data} currentKey={p.currentPhaseKey} />
                <Gantt phases={phases.data} today={dateKey()} compact />
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {visible("issues") && (
          <Card className="break-inside-avoid">
            <CardHeader>
              <CardTitle className="text-base">Key risks & open issues</CardTitle>
            </CardHeader>
            <CardContent>
              {issues.loading ? (
                <Skeleton className="h-24" />
              ) : risks.length === 0 ? (
                <p className="text-muted-foreground text-sm">No open issues.</p>
              ) : (
                <ul className="divide-y">
                  {risks.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="text-muted-foreground font-mono text-xs">#{x.number}</span>
                      <span className="min-w-0 flex-1 truncate">{x.title}</span>
                      <SeverityBadge severity={x.severity} />
                      <IssueStatusBadge status={x.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
        {visible("lifecycle") && (
          <Card className="break-inside-avoid">
            <CardHeader>
              <CardTitle className="text-base">Recent milestones</CardTitle>
            </CardHeader>
            <CardContent>
              {milestones.length === 0 ? (
                <p className="text-muted-foreground text-sm">No phases completed yet.</p>
              ) : (
                <ul className="space-y-2">
                  {milestones.map((m) => (
                    <li key={m.id} className="flex items-start gap-2 text-sm">
                      <Flag className="text-primary mt-0.5 size-3.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p>
                          <span className="font-medium">{m.name}</span> completed{" "}
                          {fmtDate(m.actualEnd)}
                          {m.actualEnd && m.actualEnd > m.plannedEnd && (
                            <span className="text-red-600 dark:text-red-400"> (late)</span>
                          )}
                        </p>
                        {m.signOffNote && (
                          <p className="text-muted-foreground text-xs">“{m.signOffNote}”</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <Card className="break-inside-avoid">
        <CardHeader>
          <CardTitle className="text-base">Team · {p.memberIds.length}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {p.memberIds.map((uid) => {
            const u = dir.byId.get(uid);
            return (
              <div key={uid} className="flex items-center gap-2 text-sm">
                <UserAvatar name={u?.fullName} color={u?.avatarColor} src={u?.photoURL} size="sm" />
                <span className="truncate">{u?.fullName ?? "Unknown"}</span>
                <span className="text-muted-foreground text-xs capitalize">
                  · {p.memberRoles[uid]}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
