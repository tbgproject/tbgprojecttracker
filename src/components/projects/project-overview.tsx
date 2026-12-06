"use client";

import Link from "next/link";
import { AlertCircle, ArrowRight, Bug, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { UserAvatar } from "@/components/users/user-avatar";
import { fmtDate } from "@/lib/dates";
import { useProjectActivity, useProjectTasks } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { CodeBreakdown } from "./code-breakdown";
import { PhaseStepper } from "./phase-stepper";
import { useProject } from "./project-context";

export function ProjectOverview() {
  const { project, phases, phasesLoading, canDo } = useProject();
  const dir = useDirectory();
  const activity = useProjectActivity(canDo("activity", "view") ? project.id : null, 8);
  const active = phases.filter((p) => p.status === "in_progress");
  const tasks = useProjectTasks(canDo("tasks", "view") ? project.id : null);
  const working = (uid: string) =>
    tasks.data.filter(
      (t) =>
        t.assigneeIds.includes(uid) &&
        (t.status === "in_progress" || t.status === "blocked" || t.status === "in_review"),
    );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {canDo("lifecycle", "view") && (
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Lifecycle</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/projects/${project.id}/lifecycle`}>
                Timeline <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {phasesLoading ? (
              <Skeleton className="h-16" />
            ) : (
              <PhaseStepper phases={phases} currentKey={project.currentPhaseKey} />
            )}
          </CardContent>
        </Card>
      )}

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" /> Who&apos;s working on what now
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {project.memberIds.map((uid) => {
              const u = dir.byId.get(uid);
              const owns = active.filter((p) => p.ownerId === uid);
              return (
                <li key={uid} className="flex items-center gap-3 py-2.5">
                  <UserAvatar name={u?.fullName} color={u?.avatarColor} src={u?.photoURL} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u?.fullName ?? "Unknown user"}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {project.memberRoles[uid] === "manager"
                        ? "Manager"
                        : project.memberRoles[uid] === "viewer"
                          ? "Viewer"
                          : "Member"}
                      {u?.designation ? ` · ${u.designation}` : ""}
                    </p>
                  </div>
                  <div className="max-w-[55%] space-y-0.5 text-right text-xs">
                    {working(uid).length > 0 ? (
                      working(uid)
                        .slice(0, 3)
                        .map((t) => (
                          <Link
                            key={t.id}
                            href={`/projects/${project.id}/tasks?task=${t.id}`}
                            className="block truncate hover:underline"
                          >
                            <span
                              className={
                                t.status === "blocked"
                                  ? "text-red-600 dark:text-red-400"
                                  : "text-muted-foreground"
                              }
                            >
                              {t.status === "blocked"
                                ? "Blocked"
                                : t.status === "in_review"
                                  ? "In review"
                                  : "Working on"}
                            </span>{" "}
                            <span className="font-medium">{t.title}</span>
                          </Link>
                        ))
                    ) : owns.length > 0 ? (
                      owns.map((p) => (
                        <p key={p.id}>
                          Owns <span className="font-medium">{p.name}</span> · {p.progress}%
                        </p>
                      ))
                    ) : (
                      <p className="text-muted-foreground">No active work</p>
                    )}
                    {working(uid).length > 3 && (
                      <p className="text-muted-foreground">+{working(uid).length - 3} more</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <CodeBreakdown project={project} phases={phases} />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bug className="size-4" /> Issues
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-2 text-center">
            {(
              [
                ["Open", project.issueCounts?.open ?? 0, ""],
                ["Critical", project.issueCounts?.critical ?? 0, "text-red-600 dark:text-red-400"],
                [
                  "Resolved",
                  project.issueCounts?.resolved ?? 0,
                  "text-emerald-600 dark:text-emerald-400",
                ],
              ] as const
            ).map(([label, n, cls]) => (
              <div key={label} className="rounded-lg border p-3">
                <p className={`text-2xl font-semibold tabular-nums ${cls}`}>{n}</p>
                <p className="text-muted-foreground text-xs">{label}</p>
              </div>
            ))}
          </CardContent>
        </Card>
        {project.overduePhases > 0 && (
          <Card className="border-red-200 dark:border-red-500/30">
            <CardContent className="flex gap-3 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
              <p>
                {project.overduePhases} phase{project.overduePhases > 1 ? "s are" : " is"} past the
                planned end date.
              </p>
            </CardContent>
          </Card>
        )}
        {project.vendor && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Vendor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{project.vendor.name || "—"}</p>
              {project.vendor.contactPerson && <p>{project.vendor.contactPerson}</p>}
              {project.vendor.phone && (
                <p className="text-muted-foreground">{project.vendor.phone}</p>
              )}
              {project.vendor.email && (
                <a href={`mailto:${project.vendor.email}`} className="text-primary hover:underline">
                  {project.vendor.email}
                </a>
              )}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardContent className="text-muted-foreground space-y-1 text-xs">
            <p>Started {fmtDate(project.startDate)}</p>
            <p>Created {fmtDate(project.createdAt)}</p>
            {project.category && <p>Category: {project.category}</p>}
            {project.client && <p>Client: {project.client}</p>}
          </CardContent>
        </Card>
      </div>

      {canDo("activity", "view") && (
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Latest updates</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/projects/${project.id}/activity`}>
                All activity <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ActivityFeed items={activity.data} loading={activity.loading} error={activity.error} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
