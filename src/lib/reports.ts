/**
 * Report maths (spec §8.6–8.7). Pure functions over activity entries — the activity log is the
 * single source of truth for "who did what", so report numbers always match the log.
 */
import { addDays, endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { daysBetween } from "./progress";

export type RangePreset = "7" | "30" | "90" | "this_month" | "last_month" | "custom";
export type DateRange = { from: string; to: string }; // inclusive yyyy-MM-dd (Asia/Dhaka)

export const PRESET_LABEL: Record<RangePreset, string> = {
  "7": "Last 7 days",
  "30": "Last 30 days",
  "90": "Last 90 days",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

export function presetRange(p: Exclude<RangePreset, "custom">, today: string): DateRange {
  const t = parseISO(today);
  const f = (d: Date) => format(d, "yyyy-MM-dd");
  switch (p) {
    case "7":
    case "30":
    case "90":
      return { from: f(addDays(t, -(Number(p) - 1))), to: today };
    case "this_month":
      return { from: f(startOfMonth(t)), to: today };
    case "last_month": {
      const m = subMonths(t, 1);
      return { from: f(startOfMonth(m)), to: f(endOfMonth(m)) };
    }
  }
}

/** UTC instants bounding a Dhaka-calendar range (Dhaka is UTC+6, no DST). */
export function rangeBounds(r: DateRange): { start: Date; end: Date } {
  return {
    start: new Date(`${r.from}T00:00:00+06:00`),
    end: new Date(`${format(addDays(parseISO(r.to), 1), "yyyy-MM-dd")}T00:00:00+06:00`),
  };
}

export function eachDay(r: DateRange): string[] {
  const n = daysBetween(r.from, r.to) + 1;
  return Array.from({ length: Math.max(0, n) }, (_, i) =>
    format(addDays(parseISO(r.from), i), "yyyy-MM-dd"),
  );
}

export type ActivityLike = {
  id: string;
  actorId: string;
  projectId: string | null;
  projectName: string | null;
  type: string;
  entityId: string;
  summary: string;
  meta?: Record<string, unknown>;
  dateKey: string;
};

export type Kpis = {
  tasksCompleted: number;
  updatesPosted: number;
  hoursLogged: number;
  issuesLogged: number;
  issuesResolved: number;
  phasesCompleted: number;
  onTimeCompletions: number;
  /** % of completed tasks finished on or before their due date (null when none completed) */
  onTimePct: number | null;
  total: number;
};

export function emptyKpis(): Kpis {
  return {
    tasksCompleted: 0,
    updatesPosted: 0,
    hoursLogged: 0,
    issuesLogged: 0,
    issuesResolved: 0,
    phasesCompleted: 0,
    onTimeCompletions: 0,
    onTimePct: null,
    total: 0,
  };
}

function add(k: Kpis, a: ActivityLike) {
  k.total++;
  switch (a.type) {
    case "task.completed":
      k.tasksCompleted++;
      if (a.meta?.onTime !== false) k.onTimeCompletions++;
      break;
    case "update.posted":
      k.updatesPosted++;
      k.hoursLogged += Number(a.meta?.hoursSpent ?? 0) || 0;
      break;
    case "issue.logged":
      k.issuesLogged++;
      break;
    case "issue.resolved":
      k.issuesResolved++;
      break;
    case "phase.completed":
      k.phasesCompleted++;
      break;
  }
}

function finish<K extends Kpis>(k: K): K {
  k.hoursLogged = Math.round(k.hoursLogged * 100) / 100;
  k.onTimePct = k.tasksCompleted
    ? Math.round((k.onTimeCompletions / k.tasksCompleted) * 100)
    : null;
  return k;
}

/** Only entries inside the range (and project filter). */
export function filterActivity(items: ActivityLike[], r: DateRange, projectId?: string | null) {
  return items.filter(
    (a) => a.dateKey >= r.from && a.dateKey <= r.to && (!projectId || a.projectId === projectId),
  );
}

export function kpisFor(items: ActivityLike[]): Kpis {
  const k = emptyKpis();
  for (const a of items) add(k, a);
  return finish(k);
}

export type ProjectRow = Kpis & {
  projectId: string;
  projectName: string;
  lastActivity: string;
  items: ActivityLike[];
};

/** Per-project breakdown, most active first. */
export function byProject(items: ActivityLike[]): ProjectRow[] {
  const m = new Map<string, ProjectRow>();
  for (const a of items) {
    if (!a.projectId) continue;
    let row = m.get(a.projectId);
    if (!row) {
      row = {
        ...emptyKpis(),
        projectId: a.projectId,
        projectName: a.projectName ?? "Project",
        lastActivity: a.dateKey,
        items: [],
      };
      m.set(a.projectId, row);
    }
    add(row, a);
    row.items.push(a);
    if (a.dateKey > row.lastActivity) row.lastActivity = a.dateKey;
  }
  return [...m.values()]
    .map((r) => finish(r))
    .sort((a, b) => b.total - a.total || a.projectName.localeCompare(b.projectName));
}

/** Daily counts for the activity-over-time chart (every day in range, zeros included). */
export function dailySeries(items: ActivityLike[], r: DateRange) {
  const counts = new Map<string, number>();
  for (const a of items) counts.set(a.dateKey, (counts.get(a.dateKey) ?? 0) + 1);
  return eachDay(r).map((d) => ({ date: d, count: counts.get(d) ?? 0 }));
}

/** Project share for the donut: top 5 + Other. */
export function projectShare(rows: ProjectRow[], top = 5) {
  const sorted = [...rows].sort((a, b) => b.total - a.total);
  const head = sorted
    .slice(0, top)
    .map((r) => ({ key: r.projectId, name: r.projectName, value: r.total }));
  const rest = sorted.slice(top).reduce((s, r) => s + r.total, 0);
  return rest > 0 ? [...head, { key: "__other", name: "Other", value: rest }] : head;
}

export function byPerson(items: ActivityLike[]): Map<string, Kpis> {
  const m = new Map<string, ActivityLike[]>();
  for (const a of items) m.set(a.actorId, [...(m.get(a.actorId) ?? []), a]);
  return new Map([...m.entries()].map(([k, v]) => [k, kpisFor(v)]));
}

/** Notable items for the expanded per-project row ("completed 'Homepage UI' (12 Nov)"). */
export const NOTABLE = new Set([
  "task.completed",
  "issue.resolved",
  "issue.logged",
  "phase.completed",
  "update.posted",
  "phase.started",
]);
