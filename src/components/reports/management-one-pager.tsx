"use client";

import { HEALTH_META, STATUS_LABEL } from "@/components/projects/badges";
import { fmtDate } from "@/lib/dates";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { DateRange } from "@/lib/reports";
import type { Health, ProjectDoc, ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isLive, type useAttention } from "./management-report-body";
import { ReportDocument } from "./report-document";

const HEALTH_BAR: Record<Health, string> = {
  on_track: "bg-emerald-500",
  at_risk: "bg-amber-500",
  delayed: "bg-rose-500",
  on_hold: "bg-slate-400",
  completed: "bg-indigo-500",
};
const PILL: Record<Health, string> = {
  on_track: "bg-emerald-50 text-emerald-700",
  at_risk: "bg-amber-50 text-amber-700",
  delayed: "bg-rose-50 text-rose-700",
  on_hold: "bg-slate-100 text-slate-600",
  completed: "bg-indigo-50 text-indigo-700",
};

/**
 * Management report for print / PDF: one A4 page with letterhead, KPIs, distribution,
 * attention list and a compact portfolio table.
 */
export function ManagementOnePager({
  projects,
  attention,
  range,
  generated,
  preparedBy,
}: {
  projects: ProjectDoc[];
  attention: ReturnType<typeof useAttention>;
  range: DateRange;
  generated: string;
  preparedBy: string;
}) {
  const dir = useDirectory();
  const live = projects.filter(isLive);
  const active = live.filter((p) => p.status === "active" || p.status === "planning");
  const count = (h: Health) => active.filter((p) => p.health === h).length;
  const completed = projects.filter(
    (p) => p.completedAt && p.completedAt >= range.from && p.completedAt <= range.to,
  ).length;
  const critical = live.reduce((s, p) => s + (p.issueCounts?.critical ?? 0), 0);
  const avg = active.length
    ? Math.round(active.reduce((s, p) => s + p.progress, 0) / active.length)
    : 0;

  const phases = new Map<string, number>();
  for (const p of active)
    if (p.currentPhaseName)
      phases.set(p.currentPhaseName, (phases.get(p.currentPhaseName) ?? 0) + 1);
  const phaseRows = [...phases.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  const maxPhase = Math.max(1, ...phaseRows.map((r) => r[1]));
  const healthRows = (["on_track", "at_risk", "delayed", "on_hold"] as Health[]).map(
    (h) => [h, count(h)] as const,
  );
  const statuses = (Object.keys(STATUS_LABEL) as ProjectStatus[])
    .map((s) => [s, projects.filter((p) => p.status === s).length] as const)
    .filter(([, n]) => n > 0);

  const kpis = [
    { l: "Active projects", v: active.length, c: "text-indigo-700 bg-indigo-50 ring-indigo-100" },
    { l: "Avg. progress", v: `${avg}%`, c: "text-violet-700 bg-violet-50 ring-violet-100" },
    { l: "On track", v: count("on_track"), c: "text-emerald-700 bg-emerald-50 ring-emerald-100" },
    { l: "At risk", v: count("at_risk"), c: "text-amber-700 bg-amber-50 ring-amber-100" },
    { l: "Delayed", v: count("delayed"), c: "text-rose-700 bg-rose-50 ring-rose-100" },
    { l: "Critical issues", v: critical, c: "text-rose-700 bg-rose-50 ring-rose-100" },
  ];

  return (
    <ReportDocument
      title="Management & portfolio summary"
      subtitle={`${live.length} live projects · ${completed} completed in period`}
      meta={[
        { label: "Period", value: `${fmtDate(range.from)} – ${fmtDate(range.to)}` },
        { label: "Generated", value: generated },
        { label: "Prepared by", value: preparedBy },
      ]}
      className="one-pager text-[12px]"
    >
      <div className="grid grid-cols-6 gap-2">
        {kpis.map((k) => (
          <div key={k.l} className={cn("rounded-lg px-3 py-2 ring-1", k.c)}>
            <p className="text-[9px] font-semibold tracking-wide uppercase opacity-90">{k.l}</p>
            <p className="text-foreground text-xl font-semibold tabular-nums">{k.v}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-4">
        <div className="col-span-3 rounded-lg border p-3">
          <p className="mb-2 text-[11px] font-semibold">Where projects are in their lifecycle</p>
          <ul className="space-y-1.5">
            {phaseRows.map(([name, n]) => (
              <li key={name} className="flex items-center gap-2">
                <span className="w-36 truncate text-[11px]">{name}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-indigo-50">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${(n / maxPhase) * 100}%` }}
                  />
                </div>
                <span className="w-5 text-right text-[11px] font-semibold tabular-nums">{n}</span>
              </li>
            ))}
            {phaseRows.length === 0 && (
              <li className="text-muted-foreground text-[11px]">No active projects.</li>
            )}
          </ul>
        </div>
        <div className="col-span-2 space-y-3 rounded-lg border p-3">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold">Health (active)</p>
            <div className="flex h-2.5 overflow-hidden rounded-full">
              {healthRows
                .filter(([, n]) => n > 0)
                .map(([h, n]) => (
                  <div
                    key={h}
                    className={HEALTH_BAR[h]}
                    style={{ width: `${(n / Math.max(1, active.length)) * 100}%` }}
                  />
                ))}
            </div>
            <ul className="mt-1.5 grid grid-cols-2 gap-x-3 text-[10px]">
              {healthRows.map(([h, n]) => (
                <li key={h} className="flex items-center gap-1.5">
                  <span className={cn("size-1.5 rounded-full", HEALTH_BAR[h])} />
                  {HEALTH_META[h].label} <b className="ml-auto">{n}</b>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold">Status</p>
            <ul className="grid grid-cols-2 gap-x-3 text-[10px]">
              {statuses.map(([st, n]) => (
                <li key={st} className="flex">
                  {STATUS_LABEL[st]} <b className="ml-auto">{n}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-rose-100 bg-rose-50/40 p-3">
        <p className="mb-1.5 text-[11px] font-semibold text-rose-700">Attention needed</p>
        {attention.length === 0 ? (
          <p className="text-[11px] text-emerald-700">Nothing needs attention right now.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10.5px]">
            {attention.slice(0, 8).map((a) => (
              <li key={a.id} className="truncate">
                <b>{a.project.name}:</b> {a.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <table className="w-full text-[10.5px]">
        <thead>
          <tr className="text-muted-foreground border-b bg-indigo-50/60 text-[9px] uppercase">
            <th className="px-2 py-1.5 text-left font-semibold">Project</th>
            <th className="px-2 py-1.5 text-left font-semibold">Manager</th>
            <th className="px-2 py-1.5 text-left font-semibold">Phase</th>
            <th className="px-2 py-1.5 text-left font-semibold">Progress</th>
            <th className="px-2 py-1.5 text-left font-semibold">Health</th>
            <th className="px-2 py-1.5 text-right font-semibold">Forecast end</th>
            <th className="px-2 py-1.5 text-right font-semibold">Slip</th>
            <th className="px-2 py-1.5 text-right font-semibold">Issues</th>
          </tr>
        </thead>
        <tbody>
          {live.slice(0, 14).map((p) => (
            <tr key={p.id} className="border-b last:border-0">
              <td className="px-2 py-1.5">
                <span className="font-semibold">{p.name}</span>{" "}
                <span className="text-muted-foreground">{p.code}</span>
              </td>
              <td className="px-2 py-1.5">{dir.name(p.managerId)}</td>
              <td className="px-2 py-1.5">{p.currentPhaseName ?? "—"}</td>
              <td className="px-2 py-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-indigo-50">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                  <span className="tabular-nums">{p.progress}%</span>
                </div>
              </td>
              <td className="px-2 py-1.5">
                <span
                  className={cn("rounded px-1.5 py-0.5 text-[9.5px] font-semibold", PILL[p.health])}
                >
                  {HEALTH_META[p.health].label}
                </span>
              </td>
              <td className="px-2 py-1.5 text-right whitespace-nowrap">
                {fmtDate(p.forecastEndDate)}
              </td>
              <td
                className={cn(
                  "px-2 py-1.5 text-right tabular-nums",
                  p.slipDays > 0 && "font-semibold text-rose-600",
                )}
              >
                {p.slipDays > 0 ? `+${p.slipDays}d` : `${p.slipDays}d`}
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">
                {p.issueCounts?.open ?? 0}
                {(p.issueCounts?.critical ?? 0) > 0 && (
                  <span className="text-rose-600"> ({p.issueCounts.critical}!)</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {live.length > 14 && (
        <p className="text-muted-foreground text-[10px]">
          +{live.length - 14} more projects — see the full report in the app.
        </p>
      )}
    </ReportDocument>
  );
}
