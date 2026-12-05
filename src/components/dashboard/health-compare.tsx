import Link from "next/link";
import { ArrowRight, HeartPulse } from "lucide-react";
import { HEALTH_META } from "@/components/projects/badges";
import type { Health, ProjectDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

const ORDER: Health[] = ["on_track", "at_risk", "delayed", "on_hold", "completed"];

/** Status colours (reserved for health; always paired with icon + label). */
const TONE: Record<Health, { hex: string; chip: string; bar: string }> = {
  on_track: {
    hex: "#10b981",
    chip: "bg-emerald-500 text-white shadow-emerald-500/30",
    bar: "bg-emerald-500",
  },
  at_risk: {
    hex: "#f59e0b",
    chip: "bg-amber-500 text-white shadow-amber-500/30",
    bar: "bg-amber-500",
  },
  delayed: { hex: "#ef4444", chip: "bg-red-500 text-white shadow-red-500/30", bar: "bg-red-500" },
  on_hold: {
    hex: "#94a3b8",
    chip: "bg-slate-400 text-white shadow-slate-400/30",
    bar: "bg-slate-400",
  },
  completed: { hex: "#0ea5e9", chip: "bg-sky-500 text-white shadow-sky-500/30", bar: "bg-sky-500" },
};

function groups(projects: ProjectDoc[]) {
  const total = projects.length;
  return ORDER.map((h) => {
    const list = projects.filter((p) => p.health === h);
    return {
      key: h,
      count: list.length,
      share: total ? Math.round((list.length / total) * 100) : 0,
      avgProgress: list.length
        ? Math.round(list.reduce((s, p) => s + p.progress, 0) / list.length)
        : 0,
    };
  });
}

/**
 * Comparison panel: one white card per health group on a soft teal panel,
 * comparing count, share of the portfolio and average progress.
 */
export function HealthComparison({ projects }: { projects: ProjectDoc[] }) {
  const rows = groups(projects).filter(
    (r) => r.count > 0 || r.key === "on_track" || r.key === "at_risk" || r.key === "delayed",
  );
  return (
    <section className="bg-teal-panel animate-rise flex flex-col gap-5 rounded-3xl p-5 sm:p-6 lg:flex-row lg:items-center">
      <div className="lg:w-52 lg:shrink-0">
        <h3 className="text-xl font-bold tracking-tight">Health comparison</h3>
        <p className="text-foreground/70 mt-1.5 text-[13px] leading-relaxed">
          How your <span className="text-foreground font-semibold">{projects.length} live</span>{" "}
          projects split by health, with average progress per group.
        </p>
      </div>
      <div className="stagger grid flex-1 grid-cols-2 gap-x-3 gap-y-6 pt-4 sm:grid-cols-3 xl:flex xl:items-stretch">
        {rows.map((r) => {
          const meta = HEALTH_META[r.key];
          const Icon = meta.icon;
          return (
            <div
              key={r.key}
              className="bg-card relative flex flex-col items-center rounded-2xl px-3 pt-7 pb-4 text-center shadow-[0_10px_30px_-18px_oklch(0.35_0.06_180/0.5)] xl:flex-1"
            >
              <span
                className={cn(
                  "absolute -top-4 left-1/2 flex size-9 -translate-x-1/2 items-center justify-center rounded-full shadow-md ring-4 ring-[var(--teal-panel)]",
                  TONE[r.key].chip,
                )}
                aria-hidden
              >
                <Icon className="size-4" />
              </span>
              <p className="text-[13px] font-semibold">{meta.label}</p>
              <p className="text-muted-foreground text-[11px]">
                {r.count} project{r.count === 1 ? "" : "s"}
              </p>
              <p className="mt-2 flex items-start text-[26px] leading-none font-bold tabular-nums">
                {r.share}
                <span className="mt-0.5 ml-0.5 text-[11px] font-semibold">%</span>
              </p>
              <div className="mt-3 w-full">
                <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden>
                  <div
                    className={cn("animate-grow h-full rounded-full", TONE[r.key].bar)}
                    style={{ width: `${r.avgProgress}%` }}
                  />
                </div>
                <p className="text-muted-foreground mt-1 text-[10px]">
                  avg. progress {r.avgProgress}%
                </p>
              </div>
            </div>
          );
        })}
        <Link
          href="/reports/management"
          className="bg-teal-strong group focus-visible:ring-ring/50 col-span-2 flex min-h-32 flex-col justify-between rounded-2xl p-4 text-white outline-none focus-visible:ring-3 sm:col-span-1 xl:w-32 xl:flex-none"
        >
          <span className="text-lg leading-tight font-bold">
            Full
            <br />
            report
          </span>
          <span className="flex size-8 items-center justify-center rounded-full bg-white text-teal-700 transition-transform group-hover:translate-x-1">
            <ArrowRight className="size-4" />
          </span>
        </Link>
      </div>
    </section>
  );
}

/** Concentric semicircle gauge: one arc per health group, share of live projects. */
export function HealthGauge({ projects }: { projects: ProjectDoc[] }) {
  const rows = groups(projects).filter((r) => r.count > 0);
  const total = projects.length;
  const healthy = projects.filter(
    (p) => p.health === "on_track" || p.health === "completed",
  ).length;
  const pctHealthy = total ? Math.round((healthy / total) * 100) : 0;

  const W = 220;
  const cx = W / 2;
  const cy = 112;
  const stroke = 11;
  const gap = 5;
  const outer = 100;

  return (
    <div className="bg-peach-panel relative flex h-full flex-col overflow-hidden rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold tracking-tight">
            <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full">
              <HeartPulse className="size-3.5" />
            </span>
            Project health
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">All live projects.</p>
        </div>
      </div>

      {!total ? (
        <p className="text-muted-foreground py-10 text-center text-sm">No projects yet.</p>
      ) : (
        <>
          <div
            className="relative mx-auto mt-4 w-full max-w-64"
            role="img"
            aria-label={`Project health: ${rows
              .map((r) => `${HEALTH_META[r.key].label} ${r.count}`)
              .join(", ")}`}
          >
            <svg viewBox={`0 0 ${W} ${cy + 6}`} className="w-full overflow-visible">
              {rows.map((r, i) => {
                const rad = outer - i * (stroke + gap);
                if (rad < 24) return null;
                const d = `M ${cx - rad} ${cy} A ${rad} ${rad} 0 0 1 ${cx + rad} ${cy}`;
                return (
                  <g key={r.key}>
                    <path
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={stroke}
                      strokeLinecap="round"
                      className="text-foreground/[0.07]"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={TONE[r.key].hex}
                      strokeWidth={stroke}
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray={`${Math.max(r.share, 1)} 100`}
                      className="gauge-arc"
                      style={{ animationDelay: `${i * 90}ms` }}
                    />
                  </g>
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center">
              <span className="text-3xl leading-none font-bold tabular-nums">{pctHealthy}%</span>
              <span className="text-muted-foreground mt-1 text-[11px]">healthy</span>
            </div>
          </div>

          <ul className="mt-5 grid grid-cols-2 gap-2">
            {rows.map((r) => {
              const meta = HEALTH_META[r.key];
              const Icon = meta.icon;
              return (
                <li
                  key={r.key}
                  className="bg-card/80 flex items-center gap-2 rounded-xl px-2.5 py-2 text-[13px]"
                >
                  <Icon
                    className="size-4 shrink-0"
                    style={{ color: TONE[r.key].hex }}
                    aria-hidden
                  />
                  <span className="flex-1 truncate">{meta.label}</span>
                  <span className="font-bold tabular-nums">{r.count}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
