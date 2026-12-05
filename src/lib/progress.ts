/**
 * Progress, health and timeline maths (spec §7). Pure functions — no Firebase, unit tested.
 * Dates are calendar days as "yyyy-MM-dd" strings (Asia/Dhaka).
 */
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

export type PhaseStatus = "not_started" | "in_progress" | "completed" | "skipped";
export type ProjectStatus =
  "planning" | "active" | "on_hold" | "completed" | "cancelled" | "archived";
export type Health = "on_track" | "at_risk" | "delayed" | "completed" | "on_hold";

export const HEALTH_THRESHOLDS = {
  /** expected − actual gap (points) above which a project is Delayed */
  delayedGap: 15,
  /** gap at or above which a project is At Risk */
  atRiskGap: 5,
} as const;

export type PhaseCalc = {
  key: string;
  order: number;
  weight: number;
  status: PhaseStatus;
  plannedStart: string;
  plannedEnd: string;
  manualProgress?: number | null;
  tasksTotal?: number;
  tasksDone?: number;
};

export const toDay = (d: string) => parseISO(d);
export const fmtDay = (d: Date) => format(d, "yyyy-MM-dd");
export const daysBetween = (a: string, b: string) => differenceInCalendarDays(toDay(b), toDay(a));
export const addDaysStr = (d: string, n: number) => fmtDay(addDays(toDay(d), n));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** §7.1 — phase progress 0..1 */
export function phaseProgress(p: PhaseCalc): number {
  if (p.status === "completed" || p.status === "skipped") return 1;
  if (p.status === "not_started") return 0;
  if ((p.tasksTotal ?? 0) > 0) return clamp((p.tasksDone ?? 0) / (p.tasksTotal ?? 1), 0, 1);
  return clamp((p.manualProgress ?? 0) / 100, 0, 1);
}

/** Skipped phases get weight 0; their weight is redistributed proportionally to the rest. Sum = 100. */
export function effectiveWeights(phases: PhaseCalc[]): Map<string, number> {
  const out = new Map<string, number>();
  const active = phases.filter((p) => p.status !== "skipped");
  const activeTotal = active.reduce((s, p) => s + p.weight, 0);
  for (const p of phases) {
    if (p.status === "skipped" || activeTotal <= 0) out.set(p.key, 0);
    else out.set(p.key, (p.weight / activeTotal) * 100);
  }
  // Every phase skipped (or all weights zero): spread evenly so the maths stays defined.
  if (activeTotal <= 0 && active.length > 0)
    for (const p of active) out.set(p.key, 100 / active.length);
  return out;
}

/** §7.2 — integer % */
export function projectProgress(phases: PhaseCalc[]): number {
  if (phases.length === 0) return 0;
  if (phases.every((p) => p.status === "skipped")) return 100;
  const w = effectiveWeights(phases);
  return Math.round(phases.reduce((s, p) => s + (w.get(p.key) ?? 0) * phaseProgress(p), 0));
}

/** §7.3 — where we should be today, 0..100 */
export function expectedProgress(phases: PhaseCalc[], today: string): number {
  const w = effectiveWeights(phases);
  let sum = 0;
  for (const p of phases) {
    if (p.status === "skipped") continue;
    // Inclusive day ranges: a 1-day phase is 100% expected by the end of that day.
    const span = daysBetween(p.plannedStart, p.plannedEnd) + 1;
    const elapsed = daysBetween(p.plannedStart, today) + 1;
    sum += (w.get(p.key) ?? 0) * clamp(span > 0 ? elapsed / span : 1, 0, 1);
  }
  return Math.round(sum);
}

/** The phase the project is "in": first in-progress, else first not started, else the last phase. */
export function currentPhase<T extends PhaseCalc>(phases: T[]): T | null {
  const sorted = [...phases].sort((a, b) => a.order - b.order);
  return (
    sorted.find((p) => p.status === "in_progress") ??
    sorted.find((p) => p.status === "not_started") ??
    sorted.at(-1) ??
    null
  );
}

export function isPhaseOverdue(p: PhaseCalc, today: string): boolean {
  return (p.status === "not_started" || p.status === "in_progress") && today > p.plannedEnd;
}

/** §7.4 — RAG health */
export function projectHealth(input: {
  status: ProjectStatus;
  phases: PhaseCalc[];
  today: string;
  openCriticalIssues?: number;
  overdueTasks?: number;
  thresholds?: { delayedGap: number; atRiskGap: number };
}): Health {
  const t = input.thresholds ?? HEALTH_THRESHOLDS;
  if (input.status === "completed") return "completed";
  if (input.status === "on_hold") return "on_hold";
  if (
    input.phases.length > 0 &&
    input.phases.every((p) => p.status === "completed" || p.status === "skipped")
  ) {
    return "completed";
  }
  const gap = expectedProgress(input.phases, input.today) - projectProgress(input.phases);
  if (input.phases.some((p) => isPhaseOverdue(p, input.today)) || gap > t.delayedGap)
    return "delayed";
  if (gap >= t.atRiskGap || (input.openCriticalIssues ?? 0) > 0 || (input.overdueTasks ?? 0) > 0) {
    return "at_risk";
  }
  return "on_track";
}

export function plannedEnd(phases: PhaseCalc[]): string | null {
  const ends = phases.filter((p) => p.status !== "skipped").map((p) => p.plannedEnd);
  return ends.length ? ends.sort().at(-1)! : null;
}

/** §7.5 — slipDays = current planned end − baseline end */
export function slipDays(currentEnd: string | null, baselineEnd: string | null): number {
  if (!currentEnd || !baselineEnd) return 0;
  return daysBetween(baselineEnd, currentEnd);
}

/** §7.5 — forecast = planned end + current phase's overrun (days past its planned end, if still open). */
export function forecastEnd(phases: PhaseCalc[], today: string): string | null {
  const end = plannedEnd(phases);
  if (!end) return null;
  const cur = currentPhase(phases);
  if (!cur || cur.status === "completed" || cur.status === "skipped") return end;
  const overrun = Math.max(0, daysBetween(cur.plannedEnd, today));
  return addDaysStr(end, overrun);
}

/** Lays phases end-to-end from a start date using their durations (days, inclusive). */
export function schedulePhases<T extends { days: number }>(
  start: string,
  phases: T[],
): (T & { plannedStart: string; plannedEnd: string })[] {
  let cursor = start;
  return phases.map((p) => {
    const days = Math.max(1, Math.round(p.days));
    const s = cursor;
    const e = addDaysStr(s, days - 1);
    cursor = addDaysStr(e, 1);
    return { ...p, plannedStart: s, plannedEnd: e };
  });
}

/** Spread 100 across n phases as integers (first phases take the remainder). */
export function equaliseWeights(n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(100 / n);
  const rem = 100 - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

export const weightsTotal = (ws: { weight: number }[]) =>
  Math.round(ws.reduce((s, p) => s + (Number(p.weight) || 0), 0) * 100) / 100;

/** Rolls everything up for the project doc. */
export function computeRollup(input: {
  status: ProjectStatus;
  phases: (PhaseCalc & { name: string })[];
  baselineEndDate: string | null;
  today: string;
  openCriticalIssues?: number;
  overdueTasks?: number;
  thresholds?: { delayedGap: number; atRiskGap: number };
}) {
  const progress = projectProgress(input.phases);
  const cur = currentPhase(input.phases);
  const pEnd = plannedEnd(input.phases);
  return {
    progress,
    expectedProgress: expectedProgress(input.phases, input.today),
    health: projectHealth(input),
    currentPhaseKey: cur?.key ?? null,
    currentPhaseName: cur?.name ?? null,
    plannedEndDate: pEnd,
    forecastEndDate: forecastEnd(input.phases, input.today),
    slipDays: slipDays(pEnd, input.baselineEndDate),
    overduePhases: input.phases.filter((p) => isPhaseOverdue(p, input.today)).length,
  };
}
