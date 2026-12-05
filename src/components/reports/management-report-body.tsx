"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, getDocs, query, where } from "firebase/firestore";
import { CheckCircle2, CircleAlert, Clock, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PhaseBarChart } from "@/components/dashboard/phase-bar-chart";
import { KpiBoard } from "./kpi-board";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { HealthBadge, PhaseChip, ProgressBar, STATUS_LABEL } from "@/components/projects/badges";
import { SlipDays } from "@/components/projects/projects-list";
import { fmtDate, fmtRelative, toDate } from "@/lib/dates";
import { db } from "@/lib/firebase/client";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { DateRange } from "@/lib/reports";
import type { Health, IssueDoc, ProjectDoc, ProjectStatus } from "@/lib/types";

export const isLive = (p: ProjectDoc) => p.status !== "archived" && p.status !== "cancelled";

export function ExecSummary({ projects, range }: { projects: ProjectDoc[]; range: DateRange }) {
  const live = projects.filter(isLive);
  const active = live.filter((p) => p.status === "active" || p.status === "planning");
  const count = (h: Health) => active.filter((p) => p.health === h).length;
  const completed = projects.filter(
    (p) => p.completedAt && p.completedAt >= range.from && p.completedAt <= range.to,
  );
  const byStatus = (Object.keys(STATUS_LABEL) as ProjectStatus[])
    .map((s) => ({ s, n: projects.filter((p) => p.status === s).length }))
    .filter((x) => x.n > 0);
  const phaseCounts = new Map<string, number>();
  for (const p of active)
    if (p.currentPhaseName)
      phaseCounts.set(p.currentPhaseName, (phaseCounts.get(p.currentPhaseName) ?? 0) + 1);
  const phaseData = [...phaseCounts.entries()]
    .map(([phase, count]) => ({ phase, count }))
    .sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-6">
      <KpiBoard
        columns={3}
        items={[
          {
            label: "Active projects",
            value: active.length,
            tone: "indigo",
            desc: "Projects currently running (active or planning).",
          },
          {
            label: "On track",
            value: count("on_track"),
            tone: "emerald",
            desc: "Progress is where the plan says it should be today.",
          },
          {
            label: "At risk",
            value: count("at_risk"),
            tone: "amber",
            desc: "Slightly behind plan, or has critical issues / overdue tasks.",
          },
          {
            label: "Delayed",
            value: count("delayed"),
            tone: "rose",
            desc: "Well behind plan, or a phase is past its planned end date.",
          },
          {
            label: "Completed in period",
            value: completed.length,
            hint: `${fmtDate(range.from)} – ${fmtDate(range.to)}`,
            tone: "violet",
            desc: "Projects that reached completion in the selected period.",
          },
          {
            label: "Open critical issues",
            value: live.reduce((s, p) => s + (p.issueCounts?.critical ?? 0), 0),
            tone: "rose",
            desc: "Critical-severity issues not yet resolved, across all projects.",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="break-inside-avoid lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="size-2 rounded-full bg-indigo-500" />
              Where projects are in their lifecycle
            </CardTitle>
            <CardDescription>Active projects by current phase.</CardDescription>
          </CardHeader>
          <CardContent>
            <PhaseBarChart data={phaseData} />
          </CardContent>
        </Card>
        <Card className="break-inside-avoid lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="size-2 rounded-full bg-violet-500" />
              By status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {byStatus.map(({ s, n }) => (
                <li key={s} className="flex items-center justify-between">
                  <span>{STATUS_LABEL[s]}</span>
                  <span className="font-medium tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
            {completed.length > 0 && (
              <div className="mt-4 border-t pt-3">
                <p className="text-muted-foreground mb-1 text-xs">Completed in this period</p>
                <ul className="space-y-1 text-sm">
                  {completed.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {fmtDate(p.completedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const col = columnHelper<ProjectDoc>();

export function PortfolioTable({
  projects,
  linkTo = "report",
}: {
  projects: ProjectDoc[];
  linkTo?: "report" | "none";
}) {
  const dir = useDirectory();
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("name", {
          header: "Project",
          sortFn: "text",
          cell: ({ row }) => (
            <div className="max-w-44 min-w-32">
              {linkTo === "report" ? (
                <Link
                  href={`/reports/management/${row.original.id}`}
                  className="font-medium hover:underline"
                >
                  {row.original.name}
                </Link>
              ) : (
                <span className="font-medium">{row.original.name}</span>
              )}
              <p className="text-muted-foreground truncate text-[11px]">
                <span className="font-mono">{row.original.code}</span> ·{" "}
                {dir.name(row.original.managerId)}
              </p>
            </div>
          ),
        }),
        col.accessor((p) => p.currentPhaseName ?? "", {
          id: "phase",
          header: "Phase",
          sortFn: "text",
          cell: ({ row }) => (
            <PhaseChip name={row.original.currentPhaseName} className="max-w-28" />
          ),
        }),
        col.accessor("progress", {
          header: "Progress",
          sortFn: "basic",
          cell: ({ row }) => (
            <ProgressBar
              value={row.original.progress}
              expected={row.original.expectedProgress}
              className="w-20"
            />
          ),
        }),
        col.accessor(
          (p) => ["delayed", "at_risk", "on_track", "on_hold", "completed"].indexOf(p.health),
          {
            id: "health",
            header: "Health",
            sortFn: "basic",
            cell: ({ row }) => <HealthBadge health={row.original.health} />,
          },
        ),
        col.accessor((p) => p.forecastEndDate ?? "", {
          id: "dates",
          header: "Schedule",
          sortFn: "text",
          cell: ({ row }) => (
            <div className="text-xs leading-tight">
              <p className="text-muted-foreground">{fmtDate(row.original.baselineEndDate)} →</p>
              <p className="flex items-center gap-1.5">
                {fmtDate(row.original.forecastEndDate)}
                <SlipDays days={row.original.slipDays} />
              </p>
            </div>
          ),
        }),
        col.accessor((p) => p.issueCounts?.open ?? 0, {
          id: "issues",
          header: "Issues",
          sortFn: "basic",
          cell: ({ row }) => (
            <span className="text-sm tabular-nums">
              {row.original.issueCounts?.open ?? 0}
              {(row.original.issueCounts?.critical ?? 0) > 0 && (
                <span className="ml-1 text-red-600 dark:text-red-400">
                  ({row.original.issueCounts.critical})
                </span>
              )}
            </span>
          ),
        }),
        col.accessor((p) => toDate(p.lastActivityAt)?.getTime() ?? 0, {
          id: "last",
          header: "Last update",
          sortFn: "basic",
          cell: ({ row }) => (
            <div className="w-40 text-xs whitespace-normal">
              <p className="line-clamp-2">{row.original.lastActivitySummary ?? "—"}</p>
              <p className="text-muted-foreground">{fmtRelative(row.original.lastActivityAt)}</p>
            </div>
          ),
        }),
      ]),
    [dir, linkTo],
  );
  return (
    <DataTable
      columns={columns}
      data={projects}
      getRowId={(p) => p.id}
      empty={<p className="text-muted-foreground p-8 text-center text-sm">No projects.</p>}
    />
  );
}

type Attention = {
  id: string;
  project: ProjectDoc;
  kind: "delayed" | "overdue_phase" | "critical_issue";
  text: string;
  href: string;
};

/** Delayed projects, overdue phases, and critical issues open for more than 3 days. */
export function useAttention(projects: ProjectDoc[]) {
  const [issues, setIssues] = useState<{ key: string; data: IssueDoc[] }>({ key: "", data: [] });
  const [now] = useState(() => Date.now());
  const withCritical = projects
    .filter((p) => isLive(p) && (p.issueCounts?.critical ?? 0) > 0)
    .map((p) => p.id);
  const key = withCritical.join(",");
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    Promise.all(
      key.split(",").map((pid) =>
        getDocs(
          query(collection(db, "projects", pid, "issues"), where("severity", "==", "critical")),
        )
          .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }) as IssueDoc))
          .catch(() => [] as IssueDoc[]),
      ),
    ).then((all) => !cancelled && setIssues({ key, data: all.flat() }));
    return () => {
      cancelled = true;
    };
  }, [key]);

  return useMemo<Attention[]>(() => {
    const out: Attention[] = [];
    const threeDaysAgo = now - 3 * 86_400_000;
    for (const p of projects.filter(isLive)) {
      if (p.health === "delayed")
        out.push({
          id: `${p.id}-d`,
          project: p,
          kind: "delayed",
          text: `Delayed — ${p.progress}% done vs ${p.expectedProgress}% expected${p.slipDays > 0 ? `, ${p.slipDays}d behind baseline` : ""}`,
          href: `/projects/${p.id}/lifecycle`,
        });
      if (p.overduePhases > 0)
        out.push({
          id: `${p.id}-o`,
          project: p,
          kind: "overdue_phase",
          text: `${p.overduePhases} phase${p.overduePhases > 1 ? "s" : ""} past planned end${p.currentPhaseName ? ` (current: ${p.currentPhaseName})` : ""}`,
          href: `/projects/${p.id}/lifecycle`,
        });
    }
    if (issues.key === key) {
      for (const x of issues.data) {
        const open = x.status === "open" || x.status === "in_progress" || x.status === "reopened";
        const created = toDate(x.createdAt)?.getTime() ?? now;
        const p = projects.find((pp) => pp.id === x.projectId);
        if (!open || created > threeDaysAgo || !p) continue;
        out.push({
          id: x.id,
          project: p,
          kind: "critical_issue",
          text: `Critical issue #${x.number} “${x.title}” open ${Math.floor((now - created) / 86_400_000)} days`,
          href: `/projects/${p.id}/issues?issue=${x.id}`,
        });
      }
    }
    return out;
  }, [projects, issues, key, now]);
}

export function AttentionList({ items }: { items: Attention[] }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="size-4" /> Nothing needs attention right now.
      </p>
    );
  }
  const icon = { delayed: XCircle, overdue_phase: Clock, critical_issue: CircleAlert };
  return (
    <ul className="divide-y">
      {items.map((a) => {
        const Icon = icon[a.kind];
        return (
          <li key={a.id}>
            <Link
              href={a.href}
              className="hover:bg-muted/50 -mx-2 flex items-start gap-3 rounded-lg px-2 py-2"
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{a.project.name}</p>
                <p className="text-muted-foreground text-xs">{a.text}</p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
