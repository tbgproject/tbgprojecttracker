"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Link from "next/link";
import { UserAvatar } from "@/components/users/user-avatar";
import { fmtDate } from "@/lib/dates";
import type { Health, ProjectDoc, TaskStatus, UserDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useChartColors } from "@/lib/hooks/use-chart-colors";
import { HEALTH_META } from "@/components/projects/badges";
import { TASK_STATUS_META, TASK_STATUS_ORDER } from "@/components/tasks/task-meta";

/** Status colours for health (reserved for status; always shown with labels). */
const HEALTH_COLOR: Record<Health, string> = {
  on_track: "#10b981",
  at_risk: "#f59e0b",
  delayed: "#ef4444",
  on_hold: "#94a3b8",
  completed: "#6366f1",
};

export function HealthDonut({ projects }: { projects: ProjectDoc[] }) {
  const c = useChartColors();
  const order: Health[] = ["on_track", "at_risk", "delayed", "on_hold", "completed"];
  const data = order
    .map((h) => ({
      key: h,
      name: HEALTH_META[h].label,
      value: projects.filter((p) => p.health === h).length,
    }))
    .filter((d) => d.value > 0);
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total)
    return <p className="text-muted-foreground py-10 text-center text-sm">No projects yet.</p>;
  const onTrack = projects.filter(
    (p) => p.health === "on_track" || p.health === "completed",
  ).length;
  return (
    <div className="flex flex-col items-center gap-5">
      <div
        className="relative size-40 shrink-0"
        role="img"
        aria-label={`Project health: ${data.map((d) => `${d.name} ${d.value}`).join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={data.length > 1 ? 2 : 0}
              stroke={c.surface}
              strokeWidth={2}
            >
              {data.map((d) => (
                <Cell key={d.key} fill={HEALTH_COLOR[d.key]} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="bg-popover rounded-lg border px-3 py-2 text-xs shadow-sm">
                    <p className="font-medium">{payload[0].name}</p>
                    <p className="text-muted-foreground">{payload[0].value} project(s)</p>
                  </div>
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums">
            {Math.round((onTrack / total) * 100)}%
          </span>
          <span className="text-muted-foreground text-[11px]">healthy</span>
        </div>
      </div>
      <ul className="grid w-full grid-cols-2 gap-x-5 gap-y-2 text-sm">
        {data.map((d) => {
          const Icon = HEALTH_META[d.key].icon;
          return (
            <li key={d.key} className="flex items-center gap-2">
              <Icon className="size-4" style={{ color: HEALTH_COLOR[d.key] }} aria-hidden />
              <span className="flex-1">{d.name}</span>
              <span className="font-semibold tabular-nums">{d.value}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const STATUS_HEX: Record<TaskStatus, string> = {
  todo: "#94a3b8",
  in_progress: "#6366f1",
  blocked: "#ef4444",
  in_review: "#f59e0b",
  done: "#10b981",
};

/** 100% stacked bar of task statuses with a labelled legend (identity never by colour alone). */
export function TaskStatusBar({ counts }: { counts: Record<TaskStatus, number> }) {
  const total = TASK_STATUS_ORDER.reduce((s, k) => s + counts[k], 0);
  if (!total)
    return <p className="text-muted-foreground py-6 text-center text-sm">No tasks yet.</p>;
  return (
    <div className="space-y-4">
      <div
        className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={TASK_STATUS_ORDER.map((k) => `${TASK_STATUS_META[k].label} ${counts[k]}`).join(
          ", ",
        )}
      >
        {TASK_STATUS_ORDER.filter((k) => counts[k] > 0).map((k) => (
          <div
            key={k}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(counts[k] / total) * 100}%`, background: STATUS_HEX[k] }}
            title={`${TASK_STATUS_META[k].label}: ${counts[k]}`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-2 text-sm">
        {TASK_STATUS_ORDER.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-sm"
              style={{ background: STATUS_HEX[k] }}
              aria-hidden
            />
            <span className="text-muted-foreground flex-1 truncate">
              {TASK_STATUS_META[k].label}
            </span>
            <span className="font-semibold tabular-nums">{counts[k]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Activity trend — single series area chart (accent), no legend, hover tooltip. */
export function ActivityTrend({ data }: { data: { date: string; count: number }[] }) {
  const c = useChartColors();
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!total)
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        No activity in the last two weeks.
      </p>
    );
  return (
    <div
      className="h-48"
      role="img"
      aria-label={`Activity over ${data.length} days: ${total} actions`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.primary} stopOpacity={0.35} />
              <stop offset="100%" stopColor={c.primary} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            interval={1}
            tick={{ fill: c.tick, fontSize: 10 }}
            tickFormatter={(d: string) => fmtDate(d).slice(0, 6)}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: c.tick, fontSize: 10 }}
          />
          <Tooltip
            cursor={{ stroke: c.primary, strokeOpacity: 0.3 }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <div className="bg-popover rounded-lg border px-3 py-2 text-xs shadow-sm">
                  <p className="font-medium">
                    {fmtDate((payload[0].payload as { date: string }).date)}
                  </p>
                  <p className="text-muted-foreground">{payload[0].value} action(s)</p>
                </div>
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke={c.primary}
            strokeWidth={2}
            fill="url(#trendFill)"
            isAnimationActive={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: c.surface }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Each active project: actual progress bar with an "expected today" marker, sorted by how far behind. */
export function ProgressVsExpected({ projects }: { projects: ProjectDoc[] }) {
  const rows = [...projects]
    .sort((a, b) => b.expectedProgress - b.progress - (a.expectedProgress - a.progress))
    .slice(0, 8);
  if (!rows.length)
    return <p className="text-muted-foreground py-6 text-center text-sm">No active projects.</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((p) => {
        const gap = p.expectedProgress - p.progress;
        return (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="group block">
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium group-hover:underline">{p.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  <span className="text-foreground font-semibold">{p.progress}%</span> /{" "}
                  {p.expectedProgress}% expected
                </span>
              </div>
              <div className="bg-muted relative h-2.5 overflow-hidden rounded-full">
                <div
                  className={cn(
                    "h-full rounded-full",
                    gap > 15 ? "bg-red-500" : gap >= 5 ? "bg-amber-500" : "bg-emerald-500",
                  )}
                  style={{ width: `${p.progress}%` }}
                />
                <div
                  className="bg-foreground/60 absolute top-0 h-full w-0.5"
                  style={{ left: `${Math.min(99.5, p.expectedProgress)}%` }}
                  title={`Expected ${p.expectedProgress}%`}
                />
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Open tasks per person — single series, bars sized relative to the busiest person. */
export function TeamWorkload({
  rows,
}: {
  rows: { user: UserDoc; open: number; overdue: number }[];
}) {
  if (!rows.length)
    return <p className="text-muted-foreground py-6 text-center text-sm">No assigned tasks yet.</p>;
  const max = Math.max(...rows.map((r) => r.open), 1);
  return (
    <ul className="space-y-3">
      {rows.slice(0, 8).map((r) => (
        <li key={r.user.id} className="flex items-center gap-3">
          <UserAvatar
            name={r.user.fullName}
            color={r.user.avatarColor}
            src={r.user.photoURL}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="truncate">{r.user.fullName}</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                <span className="text-foreground font-semibold">{r.open}</span> open
                {r.overdue > 0 && (
                  <span className="ml-1 text-red-600 dark:text-red-400">· {r.overdue} overdue</span>
                )}
              </span>
            </div>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full"
                style={{ width: `${(r.open / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
