"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderKanban, LayoutGrid, List, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Can, useMe } from "@/components/auth/auth-provider";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { FolderKanban as FolderKanbanIcon } from "lucide-react";
import { AvatarStack, UserName } from "@/components/users/avatar-stack";
import { fmtDate, fmtDateTime, fmtRelative } from "@/lib/dates";
import { useProjects } from "@/lib/hooks/use-firestore";
import { useRefreshRollups } from "@/lib/hooks/use-refresh-rollups";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { scopeOf } from "@/lib/permissions";
import { matchesCode } from "@/lib/project-code";
import type { Health, ProjectDoc, ProjectStatus } from "@/lib/types";
import {
  HEALTH_META,
  HealthBadge,
  PhaseChip,
  ProgressBar,
  STATUS_LABEL,
  StatusBadge,
} from "./badges";
import { ProjectCode } from "./project-code";

const ALL = "__all";
const OPEN = "__open"; // everything except archived / cancelled
const col = columnHelper<ProjectDoc>();

export function SlipDays({ days }: { days: number }) {
  if (!days) return <span className="text-muted-foreground tabular-nums">0d</span>;
  return (
    <span
      className={
        days > 0
          ? "font-medium text-red-600 tabular-nums dark:text-red-400"
          : "text-emerald-600 tabular-nums dark:text-emerald-400"
      }
    >
      {days > 0 ? "+" : ""}
      {days}d
    </span>
  );
}

export function ProjectsList() {
  const me = useMe();
  const router = useRouter();
  const dir = useDirectory();
  const projects = useProjects(me.id, scopeOf(me, "projects"));
  useRefreshRollups(projects.data);

  const [view, setView] = useState<"table" | "cards">("table");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(OPEN);
  const [health, setHealth] = useState<string>(ALL);
  const [phase, setPhase] = useState<string>(ALL);
  const [manager, setManager] = useState<string>(ALL);
  const [member, setMember] = useState<string>(ALL);
  const [category, setCategory] = useState<string>(ALL);

  const opts = useMemo(() => {
    const d = projects.data;
    return {
      phases: Array.from(
        new Set(d.map((p) => p.currentPhaseName).filter((x): x is string => !!x)),
      ).sort(),
      managers: Array.from(new Set(d.map((p) => p.managerId))),
      members: Array.from(new Set(d.flatMap((p) => p.memberIds))),
      categories: Array.from(new Set(d.map((p) => p.category).filter(Boolean))).sort(),
    };
  }, [projects.data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.data
      .filter((p) =>
        status === OPEN
          ? p.status !== "archived" && p.status !== "cancelled"
          : status === ALL || p.status === status,
      )
      .filter((p) => health === ALL || p.health === health)
      .filter((p) => phase === ALL || p.currentPhaseName === phase)
      .filter((p) => manager === ALL || p.managerId === manager)
      .filter((p) => member === ALL || p.memberIds.includes(member))
      .filter((p) => category === ALL || p.category === category)
      .filter(
        (p) =>
          !q ||
          matchesCode(p, q) ||
          [p.name, p.client, p.category, p.currentPhaseName].some((f) =>
            f?.toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => (b.lastActivityAt?.toMillis() ?? 0) - (a.lastActivityAt?.toMillis() ?? 0));
  }, [projects.data, search, status, health, phase, manager, member, category]);

  const filtered =
    search || status !== OPEN || [health, phase, manager, member, category].some((f) => f !== ALL);
  const reset = () => {
    setSearch("");
    setStatus(OPEN);
    setHealth(ALL);
    setPhase(ALL);
    setManager(ALL);
    setMember(ALL);
    setCategory(ALL);
  };

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("code", {
          header: "Code",
          sortFn: "alphanumeric",
          cell: ({ row }) => (
            <ProjectCode
              code={row.original.code}
              size="xs"
              names={{ phase: row.original.currentPhaseName }}
            />
          ),
        }),
        col.accessor("name", {
          header: "Project",
          sortFn: "text",
          cell: ({ row }) => (
            <div className="min-w-40">
              <Link
                href={`/projects/${row.original.id}`}
                className="font-medium hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {row.original.name}
              </Link>
              <p className="text-muted-foreground truncate text-xs">
                {[row.original.client, row.original.category].filter(Boolean).join(" · ") ||
                  STATUS_LABEL[row.original.status]}
              </p>
            </div>
          ),
        }),
        col.accessor((p) => p.currentPhaseName ?? "", {
          id: "phase",
          header: "Phase",
          sortFn: "text",
          cell: ({ row }) => <PhaseChip name={row.original.currentPhaseName} />,
        }),
        col.accessor("progress", {
          header: "Progress",
          sortFn: "basic",
          cell: ({ row }) => (
            <ProgressBar
              value={row.original.progress}
              expected={row.original.expectedProgress}
              className="w-32"
            />
          ),
        }),
        col.accessor("health", {
          header: "Health",
          sortFn: (a, b) => order(a.original.health) - order(b.original.health),
          cell: ({ row }) => <HealthBadge health={row.original.health} />,
        }),
        col.display({
          id: "team",
          header: "Team",
          cell: ({ row }) => <AvatarStack uids={row.original.memberIds} />,
        }),
        col.accessor((p) => p.forecastEndDate ?? p.plannedEndDate ?? "", {
          id: "end",
          header: "Planned end",
          sortFn: "text",
          cell: ({ row }) => (
            <span className="text-sm whitespace-nowrap">
              {fmtDate(row.original.plannedEndDate)}
            </span>
          ),
        }),
        col.accessor("slipDays", {
          header: "Slip",
          sortFn: "basic",
          cell: ({ getValue }) => <SlipDays days={getValue()} />,
        }),
        col.accessor((p) => p.issueCounts?.open ?? 0, {
          id: "issues",
          header: "Issues",
          sortFn: "basic",
          cell: ({ row }) => {
            const c = row.original.issueCounts ?? { open: 0, critical: 0 };
            return (
              <span className="text-sm tabular-nums">
                {c.open}
                {c.critical > 0 && (
                  <span className="ml-1 text-xs text-red-600 dark:text-red-400">
                    ({c.critical} crit)
                  </span>
                )}
              </span>
            );
          },
        }),
        col.accessor((p) => p.lastActivityAt?.toMillis() ?? 0, {
          id: "activity",
          header: "Last activity",
          sortFn: "basic",
          cell: ({ row }) => (
            <div className="max-w-56 text-xs" title={fmtDateTime(row.original.lastActivityAt)}>
              <p className="truncate">{row.original.lastActivitySummary ?? "—"}</p>
              <p className="text-muted-foreground">{fmtRelative(row.original.lastActivityAt)}</p>
            </div>
          ),
        }),
      ]),
    [],
  );

  const filterSelect = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    items: { value: string; label: string }[],
    allLabel = "All",
  ) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="min-w-32" aria-label={label}>
        <span className="text-muted-foreground mr-1 text-xs">{label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      <PageHeader
        icon={FolderKanbanIcon}
        tone="indigo"
        title="Projects"
        description="Every project, its current phase, progress and health."
        actions={
          <Can module="projects" action="create">
            <Button asChild>
              <Link href="/projects/new">
                <Plus /> New project
              </Link>
            </Button>
          </Can>
        }
      />
      <div className="mb-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-sm flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              placeholder="Search name, code, client…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search projects"
            />
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            value={view}
            onValueChange={(v) => v && setView(v as "table" | "cards")}
            className="sm:ml-auto"
            aria-label="View"
          >
            <ToggleGroupItem value="table" aria-label="Table view">
              <List />
            </ToggleGroupItem>
            <ToggleGroupItem value="cards" aria-label="Card view">
              <LayoutGrid />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger size="sm" className="min-w-32" aria-label="Status">
              <span className="text-muted-foreground mr-1 text-xs">Status:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={OPEN}>Open</SelectItem>
              <SelectItem value={ALL}>All</SelectItem>
              {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filterSelect(
            "Health",
            health,
            setHealth,
            (Object.keys(HEALTH_META) as Health[]).map((h) => ({
              value: h,
              label: HEALTH_META[h].label,
            })),
          )}
          {filterSelect(
            "Phase",
            phase,
            setPhase,
            opts.phases.map((p) => ({ value: p, label: p })),
          )}
          {filterSelect(
            "Manager",
            manager,
            setManager,
            opts.managers.map((u) => ({ value: u, label: dir.name(u) })),
          )}
          {filterSelect(
            "Member",
            member,
            setMember,
            opts.members.map((u) => ({ value: u, label: dir.name(u) })),
          )}
          {opts.categories.length > 0 &&
            filterSelect(
              "Category",
              category,
              setCategory,
              opts.categories.map((c) => ({ value: c, label: c })),
            )}
          {filtered && (
            <Button variant="ghost" size="sm" onClick={reset}>
              <X /> Clear
            </Button>
          )}
          <span className="text-muted-foreground ml-auto text-xs">
            {rows.length} of {projects.data.length}
          </span>
        </div>
      </div>

      {projects.error ? (
        <EmptyState
          icon={FolderKanban}
          title="Couldn't load projects"
          description={projects.error.message}
        />
      ) : !projects.loading && projects.data.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create your first project to start tracking its lifecycle."
          action={
            <Can module="projects" action="create">
              <Button asChild>
                <Link href="/projects/new">
                  <Plus /> New project
                </Link>
              </Button>
            </Can>
          }
        />
      ) : view === "table" ? (
        <DataTable
          columns={columns}
          data={rows}
          loading={projects.loading}
          getRowId={(p) => p.id}
          onRowClick={(p) => router.push(`/projects/${p.id}`)}
          empty={
            <EmptyState
              icon={Search}
              title="No projects match these filters"
              action={
                <Button variant="outline" onClick={reset}>
                  Clear filters
                </Button>
              }
            />
          }
        />
      ) : projects.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No projects match these filters"
          action={
            <Button variant="outline" onClick={reset}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="group focus-visible:outline-none"
            >
              <Card className="group-hover:border-primary/40 group-focus-visible:ring-ring/50 h-full transition-colors group-focus-visible:ring-3">
                <CardContent className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <ProjectCode code={p.code} size="xs" />
                      <p className="truncate font-medium">{p.name}</p>
                    </div>
                    <HealthBadge health={p.health} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <PhaseChip name={p.currentPhaseName} />
                    <StatusBadge status={p.status} />
                  </div>
                  <ProgressBar value={p.progress} expected={p.expectedProgress} />
                  <div className="text-muted-foreground flex items-center justify-between text-xs">
                    <span>
                      Ends {fmtDate(p.plannedEndDate)} · <SlipDays days={p.slipDays} />
                    </span>
                    <span>{p.issueCounts?.open ?? 0} open issues</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <UserName uid={p.managerId} className="text-xs" />
                    <AvatarStack uids={p.memberIds} />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

const HEALTH_ORDER: Health[] = ["delayed", "at_risk", "on_track", "on_hold", "completed"];
const order = (h: Health) => HEALTH_ORDER.indexOf(h);
