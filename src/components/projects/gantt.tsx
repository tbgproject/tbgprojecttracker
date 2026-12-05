"use client";

import { eachMonthOfInterval, format } from "date-fns";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtDate } from "@/lib/dates";
import { addDaysStr, daysBetween, toDay, type PhaseStatus } from "@/lib/progress";
import { cn } from "@/lib/utils";

export type GanttPhase = {
  id: string;
  name: string;
  status: PhaseStatus;
  plannedStart: string;
  plannedEnd: string;
  baselineStart?: string;
  baselineEnd?: string;
  actualStart?: string | null;
  actualEnd?: string | null;
  progress?: number;
};

const STATUS_BAR: Record<PhaseStatus, string> = {
  completed: "bg-primary/80",
  in_progress: "bg-primary",
  not_started: "bg-primary/35",
  skipped: "bg-muted-foreground/25",
};

/**
 * Custom CSS-grid Gantt (no library). Shows baseline (ghost), current plan and actual per phase,
 * plus a "today" line and per-phase slip in days.
 */
export function Gantt({
  phases,
  today,
  showBaseline = true,
  compact = false,
}: {
  phases: GanttPhase[];
  today: string;
  showBaseline?: boolean;
  compact?: boolean;
}) {
  if (phases.length === 0) {
    return <p className="text-muted-foreground p-6 text-center text-sm">No phases to show.</p>;
  }
  const dates = phases.flatMap((p) =>
    [
      p.plannedStart,
      p.plannedEnd,
      p.baselineStart,
      p.baselineEnd,
      p.actualStart,
      p.actualEnd,
    ].filter((d): d is string => !!d),
  );
  let min = dates.reduce((a, b) => (a < b ? a : b));
  let max = dates.reduce((a, b) => (a > b ? a : b));
  if (today < min) min = today;
  if (today > max && daysBetween(max, today) < 60) max = today;
  min = addDaysStr(min, -1);
  max = addDaysStr(max, 2);
  const total = daysBetween(min, max) + 1;
  const pos = (d: string) => (daysBetween(min, d) / total) * 100;
  const width = (s: string, e: string) => ((daysBetween(s, e) + 1) / total) * 100;
  const months = eachMonthOfInterval({ start: toDay(min), end: toDay(max) });
  const todayIn = today >= min && today <= max;

  return (
    <div className="overflow-x-auto">
      <div className={cn("min-w-[640px]", compact ? "text-xs" : "text-sm")}>
        {/* header */}
        <div className="grid grid-cols-[minmax(140px,200px)_1fr] border-b">
          <div className="text-muted-foreground px-3 py-2 text-xs font-medium">Phase</div>
          <div className="relative h-8">
            {months.map((m) => {
              const d = format(m, "yyyy-MM-dd");
              const left = Math.max(0, pos(d < min ? min : d));
              return (
                <div
                  key={d}
                  className="text-muted-foreground absolute top-0 h-full border-l pl-1.5 text-[11px] leading-8"
                  style={{ left: `${left}%` }}
                >
                  {format(m, "MMM yyyy")}
                </div>
              );
            })}
          </div>
        </div>
        {/* rows */}
        <div className="relative">
          {phases.map((p) => {
            const slip = p.baselineEnd ? daysBetween(p.baselineEnd, p.plannedEnd) : 0;
            const actualEnd = p.actualEnd ?? (p.status === "in_progress" ? today : null);
            return (
              <div
                key={p.id}
                className="grid grid-cols-[minmax(140px,200px)_1fr] border-b last:border-b-0"
              >
                <div className="flex min-w-0 items-center justify-between gap-2 px-3 py-2">
                  <span
                    className={cn(
                      "truncate",
                      p.status === "skipped" && "text-muted-foreground line-through",
                    )}
                  >
                    {p.name}
                  </span>
                  {slip !== 0 && p.status !== "skipped" && (
                    <span
                      className={cn(
                        "shrink-0 text-[11px] font-medium tabular-nums",
                        slip > 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400",
                      )}
                      title={`${slip > 0 ? "+" : ""}${slip} days vs baseline`}
                    >
                      {slip > 0 ? "+" : ""}
                      {slip}d
                    </span>
                  )}
                </div>
                <div className={cn("relative", compact ? "h-9" : "h-11")}>
                  {showBaseline && p.baselineStart && p.baselineEnd && (
                    <div
                      className="border-muted-foreground/40 absolute top-1 h-2 rounded-sm border border-dashed"
                      style={{
                        left: `${pos(p.baselineStart)}%`,
                        width: `${width(p.baselineStart, p.baselineEnd)}%`,
                      }}
                      aria-hidden
                    />
                  )}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div
                        tabIndex={0}
                        className={cn(
                          "absolute top-1/2 h-3.5 -translate-y-1/2 rounded-sm outline-none focus-visible:ring-2",
                          STATUS_BAR[p.status],
                        )}
                        style={{
                          left: `${pos(p.plannedStart)}%`,
                          width: `${width(p.plannedStart, p.plannedEnd)}%`,
                        }}
                        aria-label={`${p.name}: planned ${fmtDate(p.plannedStart)} to ${fmtDate(p.plannedEnd)}`}
                      />
                    </TooltipTrigger>
                    <TooltipContent className="space-y-0.5 text-xs">
                      <p className="font-medium">{p.name}</p>
                      <p>
                        Plan: {fmtDate(p.plannedStart)} – {fmtDate(p.plannedEnd)}
                      </p>
                      {p.baselineStart && p.baselineEnd && (
                        <p>
                          Baseline: {fmtDate(p.baselineStart)} – {fmtDate(p.baselineEnd)}
                        </p>
                      )}
                      {p.actualStart && (
                        <p>
                          Actual: {fmtDate(p.actualStart)} –{" "}
                          {p.actualEnd ? fmtDate(p.actualEnd) : "ongoing"}
                        </p>
                      )}
                    </TooltipContent>
                  </Tooltip>
                  {p.actualStart && actualEnd && actualEnd >= p.actualStart && (
                    <div
                      className={cn(
                        "absolute bottom-1 h-1.5 rounded-sm",
                        p.actualEnd && p.actualEnd > p.plannedEnd ? "bg-red-500" : "bg-emerald-500",
                      )}
                      style={{
                        left: `${pos(p.actualStart)}%`,
                        width: `${width(p.actualStart, actualEnd)}%`,
                      }}
                      aria-hidden
                    />
                  )}
                </div>
              </div>
            );
          })}
          {todayIn && (
            <div
              className="pointer-events-none absolute inset-y-0 grid w-full grid-cols-[minmax(140px,200px)_1fr]"
              aria-hidden
            >
              <div />
              <div className="relative">
                <div
                  className="absolute inset-y-0 w-px bg-red-500/70"
                  style={{ left: `${pos(today)}%` }}
                />
              </div>
            </div>
          )}
        </div>
        {!compact && (
          <div className="text-muted-foreground flex flex-wrap gap-4 border-t px-3 py-2 text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="bg-primary inline-block h-2.5 w-5 rounded-sm" /> Current plan
            </span>
            {showBaseline && (
              <span className="flex items-center gap-1.5">
                <span className="border-muted-foreground/50 inline-block h-2.5 w-5 rounded-sm border border-dashed" />
                Baseline
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-5 rounded-sm bg-emerald-500" /> Actual
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-5 rounded-sm bg-red-500" /> Actual (late)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-px bg-red-500" /> Today
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
