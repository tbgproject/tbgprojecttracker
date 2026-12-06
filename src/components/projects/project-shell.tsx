"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, FolderX, Hash, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useCan } from "@/components/auth/auth-provider";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { api } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/layout/empty-state";
import { AvatarStack, UserName } from "@/components/users/avatar-stack";
import { fmtDate } from "@/lib/dates";
import type { ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { HealthBadge, PhaseChip, ProgressBar, StatusBadge } from "./badges";
import { ProjectProvider, useProject, useProjectLoader } from "./project-context";
import { CodeIdentityDialog } from "./code-identity-dialog";
import { CodeHistoryButton, ProjectCode } from "./project-code";
import { EditProjectDialog, StatusDialog } from "./project-dialogs";
import { SlipDays } from "./projects-list";

export function ProjectShell({ id, children }: { id: string; children: React.ReactNode }) {
  const { data, loading, error } = useProjectLoader(id);
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <EmptyState
        icon={FolderX}
        title={error ? "You don't have access to this project" : "Project not found"}
        description={
          error ? "Ask the project manager to add you to the team." : "It may have been removed."
        }
        action={
          <Button variant="outline" asChild>
            <Link href="/projects">Back to projects</Link>
          </Button>
        }
      />
    );
  }
  return (
    <ProjectProvider project={data}>
      <Header />
      <Tabs />
      <div className="mt-6">{children}</div>
    </ProjectProvider>
  );
}

function Header() {
  const { project: p, canDo } = useProject();
  const [editing, setEditing] = useState(false);
  const [statusTarget, setStatusTarget] = useState<ProjectStatus | null>(null);
  const canEdit = canDo("projects", "edit");
  const canArchive = canDo("projects", "archive");
  const { isSuperAdmin } = useCan();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [changingCode, setChangingCode] = useState(false);

  const statusActions: ProjectStatus[] = (
    (p.status === "archived"
      ? ["active"]
      : p.status === "on_hold" || p.status === "cancelled" || p.status === "completed"
        ? ["active", "archived"]
        : ["on_hold", "completed", "cancelled", "archived"]) as ProjectStatus[]
  ).filter((s) => (s === "archived" || p.status === "archived" ? canArchive : canEdit));

  return (
    <header className="space-y-4">
      <Link
        href="/projects"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-3.5" /> Projects
      </Link>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-0.5">
              <ProjectCode code={p.code} highlightPhase names={{ phase: p.currentPhaseName }} />
              <CodeHistoryButton history={p.codeHistory} />
            </span>
            <StatusBadge status={p.status} />
            <HealthBadge health={p.health} />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{p.name}</h1>
          {p.description && (
            <p className="text-muted-foreground line-clamp-2 max-w-3xl text-sm">{p.description}</p>
          )}
        </div>
        {(canEdit || statusActions.length > 0 || isSuperAdmin) && (
          <div className="flex shrink-0 gap-2">
            {canEdit && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {(statusActions.length > 0 || isSuperAdmin) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Project status</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {statusActions.map((s) => (
                    <DropdownMenuItem
                      key={s}
                      variant={s === "archived" || s === "cancelled" ? "destructive" : "default"}
                      onSelect={() => setStatusTarget(s)}
                    >
                      {
                        {
                          active: "Resume / reactivate",
                          on_hold: "Put on hold",
                          completed: "Mark completed",
                          cancelled: "Cancel project",
                          archived: "Archive",
                          planning: "Planning",
                        }[s]
                      }
                    </DropdownMenuItem>
                  ))}
                  {isSuperAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      {p.baseCode && (
                        <DropdownMenuItem onSelect={() => setChangingCode(true)}>
                          <Hash /> Change project code…
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                        <Trash2 /> Delete project permanently
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>
      <div className="card-shadow ring-border/80 dark:via-card dark:to-card grid gap-4 rounded-xl bg-gradient-to-r from-orange-50 via-white to-white p-5 ring-1 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr] dark:from-orange-500/10">
        <div>
          <p className="text-muted-foreground text-xs">Progress</p>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-semibold tabular-nums">{p.progress}%</span>
            <span className="text-muted-foreground text-xs">
              expected {p.expectedProgress ?? 0}%
            </span>
          </div>
          <ProgressBar
            value={p.progress}
            expected={p.expectedProgress}
            showLabel={false}
            className="mt-2"
          />
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Current phase</p>
          <PhaseChip name={p.currentPhaseName} />
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Manager</p>
          <UserName uid={p.managerId} className="text-sm" />
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Team</p>
          <AvatarStack uids={p.memberIds} max={6} />
        </div>
        <div className="space-y-0.5 text-sm">
          <p className="text-muted-foreground text-xs">Planned → forecast end</p>
          <p className="whitespace-nowrap">
            {fmtDate(p.plannedEndDate)}
            {p.forecastEndDate && p.forecastEndDate !== p.plannedEndDate && (
              <span className="text-red-600 dark:text-red-400">
                {" "}
                → {fmtDate(p.forecastEndDate)}
              </span>
            )}
          </p>
          <p className="text-muted-foreground text-xs">
            Baseline {fmtDate(p.baselineEndDate)} · <SlipDays days={p.slipDays} />
          </p>
        </div>
      </div>
      <EditProjectDialog project={p} open={editing} onOpenChange={setEditing} />
      <CodeIdentityDialog project={p} open={changingCode} onOpenChange={setChangingCode} />
      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${p.code} · ${p.name}?`}
        description="The project and all its phases, tasks, work updates, issues, chat and timeline history are deleted permanently. Activity history stays in the audit log. Archiving is usually the better choice."
        typeToConfirm={p.name}
        confirmLabel="Delete project"
        successMessage={`${p.name} deleted.`}
        onConfirm={async () => {
          await api(`/api/projects/${p.id}`, { method: "DELETE" });
          router.replace("/projects");
        }}
      />
      <StatusDialog
        project={p}
        target={statusTarget}
        onOpenChange={(o) => !o && setStatusTarget(null)}
      />
    </header>
  );
}

function Tabs() {
  const { project, canDo } = useProject();
  const pathname = usePathname();
  const base = `/projects/${project.id}`;
  const tabs = [
    { href: base, label: "Overview", show: true },
    { href: `${base}/lifecycle`, label: "Lifecycle & timeline", show: canDo("lifecycle", "view") },
    { href: `${base}/tasks`, label: "Tasks", show: canDo("tasks", "view") },
    { href: `${base}/issues`, label: "Issues", show: canDo("issues", "view") },
    { href: `${base}/chat`, label: "Chat", show: canDo("chat", "view") },
    { href: `${base}/team`, label: "Team", show: canDo("team", "view") },
    { href: `${base}/activity`, label: "Activity", show: canDo("activity", "view") },
  ].filter((t) => t.show);
  return (
    <nav className="mt-6 -mb-px flex gap-1 overflow-x-auto border-b" aria-label="Project sections">
      {tabs.map((t) => {
        const active = t.href === base ? pathname === base : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors",
              active
                ? "border-primary text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground hover:border-border border-transparent",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
