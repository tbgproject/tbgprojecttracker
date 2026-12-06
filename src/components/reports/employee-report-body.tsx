"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Mail } from "lucide-react";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { UserAvatar } from "@/components/users/user-avatar";
import { fmtDate } from "@/lib/dates";
import {
  byPerson,
  byProject,
  dailySeries,
  kpisFor,
  NOTABLE,
  projectShare,
  type ActivityLike,
  type DateRange,
  type Kpis,
  type ProjectRow,
} from "@/lib/reports";
import type { ActivityDoc, UserDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useProjectCodes } from "@/lib/hooks/use-project-codes";
import { ProjectCode } from "@/components/projects/project-code";
import { DailyActivityChart, ShareDonut } from "./charts";
import { KpiBoard } from "./kpi-board";
import { ReportSection } from "./report-document";

export type PersonStatus = { activeProjects: number; openTasks: number; overdueTasks: number };

const BAR = [
  "bg-indigo-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-pink-500",
  "bg-violet-500",
];

export function SinglePersonReport({
  person,
  activity,
  range,
  status,
  print = false,
}: {
  person: UserDoc;
  activity: ActivityDoc[];
  range: DateRange;
  status: PersonStatus | null;
  print?: boolean;
}) {
  const items = activity as unknown as ActivityLike[];
  const kpis = useMemo(() => kpisFor(items), [items]);
  const rows = useMemo(() => byProject(items), [items]);
  const daily = useMemo(() => dailySeries(items, range), [items, range]);
  const share = useMemo(() => projectShare(rows), [rows]);
  const activeDays = daily.filter((d) => d.count > 0).length;
  const first = person.fullName.split(" ")[0];
  const s = (n: number) => (n === 1 ? "" : "s");

  return (
    <>
      <div className="flex flex-wrap items-center gap-5 rounded-xl bg-gradient-to-r from-indigo-50 via-violet-50 to-pink-50 p-5 ring-1 ring-indigo-100 dark:from-indigo-500/10 dark:via-violet-500/10 dark:to-pink-500/10 dark:ring-white/10">
        <UserAvatar
          name={person.fullName}
          color={person.avatarColor}
          src={person.photoURL}
          size="xl"
          className="ring-4 ring-white dark:ring-white/10"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-semibold">{person.fullName}</p>
          <p className="text-muted-foreground text-sm">
            {[person.designation, person.department].filter(Boolean).join(" · ") || "—"}
          </p>
          <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
            <Mail className="size-3" /> {person.email}
          </p>
        </div>
        <div className="flex gap-2">
          {(
            [
              [
                "Active projects",
                status?.activeProjects ?? "—",
                "text-indigo-700 dark:text-indigo-300",
              ],
              ["Open tasks", status?.openTasks ?? "—", "text-sky-700 dark:text-sky-300"],
              [
                "Overdue now",
                status?.overdueTasks ?? "—",
                status?.overdueTasks
                  ? "text-rose-600 dark:text-rose-300"
                  : "text-emerald-700 dark:text-emerald-300",
              ],
            ] as const
          ).map(([l, v, c]) => (
            <div
              key={l}
              className="bg-card/80 min-w-24 rounded-lg px-3 py-2 text-center ring-1 ring-black/5 dark:ring-white/10"
            >
              <p className={cn("text-xl font-semibold tabular-nums", c)}>{v}</p>
              <p className="text-muted-foreground text-[10px] font-medium uppercase">{l}</p>
            </div>
          ))}
        </div>
      </div>

      <ReportSection
        n={1}
        title="Summary"
        description={`${fmtDate(range.from)} – ${fmtDate(range.to)}`}
        accent="indigo"
      >
        <p className="bg-muted/50 mb-4 rounded-lg px-4 py-3 text-sm leading-relaxed">
          {kpis.total === 0 ? (
            <>No activity was recorded for {first} in this period.</>
          ) : (
            <>
              In this period <b>{first}</b> completed <b>{kpis.tasksCompleted}</b> task
              {s(kpis.tasksCompleted)} across <b>{rows.length}</b> project{s(rows.length)}, posted{" "}
              <b>{kpis.updatesPosted}</b> work update
              {s(kpis.updatesPosted)}
              {kpis.hoursLogged ? (
                <>
                  {" "}
                  (<b>{kpis.hoursLogged} h</b> logged)
                </>
              ) : null}{" "}
              and resolved <b>{kpis.issuesResolved}</b> issue{s(kpis.issuesResolved)}, active on{" "}
              <b>{activeDays}</b> day
              {s(activeDays)}.
              {kpis.onTimePct !== null && (
                <>
                  {" "}
                  On-time completion was <b>{kpis.onTimePct}%</b>.
                </>
              )}
            </>
          )}
        </p>
        <KpiBoard
          print={print}
          items={[
            {
              label: "Tasks completed",
              value: kpis.tasksCompleted,
              tone: "indigo",
              desc: "Tasks this person marked Done in the period.",
            },
            {
              label: "Work updates",
              value: kpis.updatesPosted,
              tone: "sky",
              desc: "Progress notes posted against tasks — how often they reported their work.",
            },
            {
              label: "Hours logged",
              value: kpis.hoursLogged ? `${kpis.hoursLogged}h` : "—",
              tone: "violet",
              desc: "Total hours entered on their work updates.",
            },
            {
              label: "Active days",
              value: activeDays,
              hint: `of ${daily.length} days`,
              tone: "slate",
              desc: "Days with at least one recorded action.",
            },
            {
              label: "Issues logged",
              value: kpis.issuesLogged,
              tone: "amber",
              desc: "Bugs, risks and questions they raised.",
            },
            {
              label: "Issues resolved",
              value: kpis.issuesResolved,
              tone: "emerald",
              desc: "Issues they fixed and closed out with a resolution note.",
            },
            {
              label: "Phases completed",
              value: kpis.phasesCompleted,
              tone: "violet",
              desc: "Lifecycle phases they signed off as complete.",
            },
            {
              label: "On-time completion",
              value: kpis.onTimePct === null ? "—" : `${kpis.onTimePct}%`,
              hint: kpis.tasksCompleted
                ? `${kpis.onTimeCompletions} of ${kpis.tasksCompleted} on time`
                : undefined,
              tone:
                kpis.onTimePct === null
                  ? "slate"
                  : kpis.onTimePct >= 80
                    ? "emerald"
                    : kpis.onTimePct >= 50
                      ? "amber"
                      : "rose",
              desc: "Share of completed tasks finished on or before their due date.",
            },
          ]}
        />
      </ReportSection>

      <ReportSection
        n={2}
        title="Activity"
        description="Actions per day, and how they split across projects."
        accent="sky"
      >
        <div className="grid gap-6 md:grid-cols-5">
          <div className="rounded-xl border p-4 md:col-span-3">
            <DailyActivityChart data={daily} animate={!print} />
          </div>
          <div className="rounded-xl border p-4 md:col-span-2">
            <ShareDonut data={share} animate={!print} />
          </div>
        </div>
      </ReportSection>

      <ReportSection
        n={3}
        title="By project"
        description="What was delivered on each project."
        accent="emerald"
      >
        <ProjectBreakdown rows={rows} total={kpis.total} print={print} />
      </ReportSection>

      <ReportSection
        n={4}
        title="Timeline"
        description="Everything recorded, day by day."
        accent="violet"
      >
        <div className="rounded-xl border p-4">
          <ActivityFeed
            items={activity}
            loading={false}
            error={null}
            showProject
            groupByDay
            emptyText="Nothing recorded in this period."
          />
        </div>
      </ReportSection>
    </>
  );
}

function ProjectBreakdown({
  rows,
  total,
  print,
}: {
  rows: ProjectRow[];
  total: number;
  print: boolean;
}) {
  const codes = useProjectCodes();
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground rounded-xl border py-6 text-center text-sm">
        No project activity in this period.
      </p>
    );
  }
  const toggle = (id: string) =>
    setOpen((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground text-[11px] uppercase">
          <tr>
            <th className="px-4 py-2.5 text-left font-medium">Code</th>
            <th className="px-3 py-2.5 text-left font-medium">Project</th>
            <th className="px-3 py-2.5 text-left font-medium">Share</th>
            <th className="px-3 py-2.5 text-right font-medium">Tasks done</th>
            <th className="px-3 py-2.5 text-right font-medium">Updates</th>
            <th className="px-3 py-2.5 text-right font-medium">Resolved</th>
            <th className="px-3 py-2.5 text-right font-medium">Hours</th>
            <th className="px-4 py-2.5 text-right font-medium">Last activity</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const expanded = print || open.has(r.projectId);
            const notable = r.items.filter((a) => NOTABLE.has(a.type));
            const pct = total ? Math.round((r.total / total) * 100) : 0;
            return (
              <Fragment key={r.projectId}>
                <tr className="border-t">
                  <td className="px-4 py-2.5">
                    <ProjectCode code={codes.get(r.projectId)} size="xs" />
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      className="flex items-center gap-2 font-medium hover:underline"
                      onClick={() => toggle(r.projectId)}
                      aria-expanded={expanded}
                    >
                      {!print &&
                        (expanded ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        ))}
                      <span className={cn("size-2 rounded-full", BAR[i % BAR.length])} />
                      {r.projectName}
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="bg-muted h-1.5 w-20 overflow-hidden rounded-full">
                        <div
                          className={cn("animate-grow h-full rounded-full", BAR[i % BAR.length])}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-muted-foreground text-xs tabular-nums">{pct}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                    {r.tasksCompleted}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.updatesPosted}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.issuesResolved}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.hoursLogged || "—"}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {fmtDate(r.lastActivity)}
                  </td>
                </tr>
                {expanded && (
                  <tr className="bg-muted/30 border-t">
                    <td colSpan={8} className="px-4 py-3 text-xs leading-relaxed">
                      {notable.length === 0 ? (
                        <span className="text-muted-foreground">
                          Only minor activity (comments, edits).
                        </span>
                      ) : (
                        <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                          {notable
                            .slice()
                            .reverse()
                            .slice(0, 40)
                            .map((a) => (
                              <li key={a.id} className="flex gap-2">
                                <span className="text-muted-foreground w-12 shrink-0 tabular-nums">
                                  {fmtDate(a.dateKey).slice(0, 6)}
                                </span>
                                <span className="min-w-0">{a.summary}</span>
                              </li>
                            ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type TeamRow = Kpis & {
  uid: string;
  name: string;
  designation: string;
  color?: string;
  photo?: string;
};
const col = columnHelper<TeamRow>();

export function TeamComparison({
  activity,
  people,
  print = false,
}: {
  activity: ActivityDoc[];
  people: UserDoc[];
  print?: boolean;
}) {
  const map = useMemo(() => byPerson(activity as unknown as ActivityLike[]), [activity]);
  const rows: TeamRow[] = useMemo(
    () =>
      people
        .filter((p) => p.status !== "deleted" || map.has(p.id))
        .map((p) => ({
          ...(map.get(p.id) ?? kpisFor([])),
          uid: p.id,
          name: p.fullName,
          designation: p.designation ?? "",
          color: p.avatarColor,
          photo: p.photoURL,
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    [people, map],
  );
  const team = useMemo(() => kpisFor(activity as unknown as ActivityLike[]), [activity]);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("name", {
          header: "Person",
          sortFn: "text",
          cell: ({ row }) => (
            <Link
              href={`/reports/employees?person=${row.original.uid}`}
              className="flex items-center gap-2 hover:underline print:no-underline"
            >
              <UserAvatar
                name={row.original.name}
                color={row.original.color}
                src={row.original.photo}
                size="sm"
              />
              <span>
                <span className="block font-medium">{row.original.name}</span>
                <span className="text-muted-foreground block text-xs">
                  {row.original.designation}
                </span>
              </span>
            </Link>
          ),
        }),
        ...(
          [
            ["tasksCompleted", "Tasks done"],
            ["updatesPosted", "Updates"],
            ["hoursLogged", "Hours"],
            ["issuesLogged", "Issues logged"],
            ["issuesResolved", "Resolved"],
            ["phasesCompleted", "Phases"],
          ] as const
        ).map(([k, label]) =>
          col.accessor(k, {
            header: label,
            sortFn: "basic",
            cell: ({ getValue }) => (
              <span className={cn("tabular-nums", !getValue() && "text-muted-foreground")}>
                {getValue() || 0}
              </span>
            ),
          }),
        ),
        col.accessor((r) => r.onTimePct ?? -1, {
          id: "onTime",
          header: "On time",
          sortFn: "basic",
          cell: ({ row }) => (
            <span className="tabular-nums">
              {row.original.onTimePct === null ? "—" : `${row.original.onTimePct}%`}
            </span>
          ),
        }),
      ]),
    [],
  );
  return (
    <>
      <ReportSection n={1} title="Team summary" accent="indigo">
        <KpiBoard
          print={print}
          items={[
            {
              label: "Tasks completed",
              value: team.tasksCompleted,
              tone: "indigo",
              desc: "Tasks marked Done by anyone in the period.",
            },
            {
              label: "Work updates",
              value: team.updatesPosted,
              tone: "sky",
              desc: "Progress notes posted across all projects.",
            },
            {
              label: "Hours logged",
              value: team.hoursLogged ? `${team.hoursLogged}h` : "—",
              tone: "violet",
              desc: "Total hours entered on work updates.",
            },
            {
              label: "Issues resolved",
              value: team.issuesResolved,
              tone: "emerald",
              desc: "Issues fixed with a resolution note.",
            },
          ]}
        />
      </ReportSection>
      <ReportSection
        n={2}
        title="Who contributed most"
        description="Total actions recorded per person."
        accent="sky"
      >
        <ul className="space-y-2.5 rounded-xl border p-4">
          {rows
            .filter((r) => r.total > 0)
            .map((r, i) => (
              <li key={r.uid} className="flex items-center gap-3">
                <UserAvatar name={r.name} color={r.color} src={r.photo} size="sm" />
                <span className="w-40 truncate text-sm">{r.name}</span>
                <div className="bg-muted h-2.5 flex-1 overflow-hidden rounded-full">
                  <div
                    className={cn("animate-grow h-full rounded-full", BAR[i % BAR.length])}
                    style={{ width: `${(r.total / max) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right text-sm font-semibold tabular-nums">
                  {r.total}
                </span>
              </li>
            ))}
          {rows.every((r) => r.total === 0) && (
            <li className="text-muted-foreground py-4 text-center text-sm">
              No activity in this period.
            </li>
          )}
        </ul>
      </ReportSection>
      <ReportSection
        n={3}
        title="Comparison"
        description={print ? undefined : "Click a column to sort, or a name to open their report."}
        accent="emerald"
      >
        <DataTable
          columns={columns}
          data={rows}
          getRowId={(r) => r.uid}
          empty={
            <p className="text-muted-foreground p-8 text-center text-sm">No people to compare.</p>
          }
        />
      </ReportSection>
    </>
  );
}
