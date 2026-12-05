import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Accent =
  "indigo" | "coral" | "teal" | "sky" | "emerald" | "amber" | "rose" | "violet" | "slate";

const ACCENT: Record<Accent, { chip: string; ink: string; tick: string; bg: string }> = {
  indigo: {
    chip: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    ink: "text-indigo-500",
    tick: "bg-indigo-500",
    bg: "from-indigo-50/80 dark:from-indigo-500/10",
  },
  coral: {
    chip: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300",
    ink: "text-orange-500",
    tick: "bg-orange-500",
    bg: "from-orange-50/80 dark:from-orange-500/10",
  },
  teal: {
    chip: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    ink: "text-teal-500",
    tick: "bg-teal-500",
    bg: "from-teal-50/80 dark:from-teal-500/10",
  },
  sky: {
    chip: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
    ink: "text-sky-500",
    tick: "bg-sky-500",
    bg: "from-sky-50/80 dark:from-sky-500/10",
  },
  emerald: {
    chip: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    ink: "text-emerald-500",
    tick: "bg-emerald-500",
    bg: "from-emerald-50/80 dark:from-emerald-500/10",
  },
  amber: {
    chip: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    ink: "text-amber-500",
    tick: "bg-amber-500",
    bg: "from-amber-50/80 dark:from-amber-500/10",
  },
  rose: {
    chip: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    ink: "text-rose-500",
    tick: "bg-rose-500",
    bg: "from-rose-50/80 dark:from-rose-500/10",
  },
  violet: {
    chip: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    ink: "text-violet-500",
    tick: "bg-violet-500",
    bg: "from-violet-50/80 dark:from-violet-500/10",
  },
  slate: {
    chip: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
    ink: "text-slate-500",
    tick: "bg-slate-500",
    bg: "from-slate-50 dark:from-white/5",
  },
};

export type Kpi = {
  label: string;
  value: string | number;
  /** small superscript next to the value, e.g. "40%" */
  sup?: string;
  href?: string;
  icon?: LucideIcon;
  accent?: Accent;
  /** sparkline of recent values, or a 0–100 tick meter */
  spark?: number[];
  meter?: number;
  hint?: string;
};

function Sparkline({ data, accent }: { data: number[]; accent: Accent }) {
  const w = 120;
  const h = 26;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const pts = data.map((v, i) => {
    const x = data.length === 1 ? w : (i / (data.length - 1)) * w;
    const y = h - 2 - ((v - min) / (max - min || 1)) * (h - 4);
    return [x, y] as const;
  });
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  const [lx, ly] = pts.at(-1) ?? [0, 0];
  return (
    <svg
      viewBox={`0 0 ${w} ${h + 2}`}
      className={cn("h-7 w-full", ACCENT[accent].ink)}
      aria-hidden
      preserveAspectRatio="none"
    >
      <polygon points={area} fill="currentColor" opacity="0.12" />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="spark-draw"
      />
      <circle cx={lx} cy={ly} r="2.4" fill="currentColor" />
    </svg>
  );
}

function Meter({ value, accent }: { value: number; accent: Accent }) {
  const n = 36;
  const at = Math.round((Math.max(0, Math.min(100, value)) / 100) * (n - 1));
  return (
    <div className="relative mt-1 h-7 w-full" aria-hidden>
      <div className="absolute inset-x-0 bottom-0 flex h-3 items-end justify-between">
        {Array.from({ length: n }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "w-px",
              i <= at ? ACCENT[accent].tick : "bg-foreground/15",
              i % 5 === 0 ? "h-3" : "h-2",
            )}
            style={i <= at ? { animation: `rise-in 0.3s ${i * 12}ms both` } : undefined}
          />
        ))}
      </div>
      <span
        className="border-t-foreground absolute bottom-3.5 size-0 -translate-x-1/2 border-x-[4px] border-t-[5px] border-x-transparent"
        style={{ left: `${(at / (n - 1)) * 100}%` }}
      />
    </div>
  );
}

/** Headline numbers as individual cards: round icon badge, large figure, sparkline / tick meter. */
export function KpiStrip({ items }: { items: Kpi[] }) {
  return (
    <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((k) => {
        const accent = k.accent ?? "coral";
        const body = (
          <div className="bg-card ring-border/70 group relative flex h-full flex-col gap-2 overflow-hidden rounded-2xl p-4 ring-1 transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_oklch(0.5_0.08_40/0.25)]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground truncate text-xs font-medium">{k.label}</p>
              {k.icon && (
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full",
                    ACCENT[accent].chip,
                  )}
                >
                  <k.icon className="size-3.5" />
                </span>
              )}
            </div>
            <p className="flex items-start gap-1">
              <span className="text-[28px] leading-none font-bold tracking-tight tabular-nums">
                {k.value}
              </span>
              {k.sup && (
                <span
                  className={cn(
                    "mt-0.5 rounded-full px-1.5 py-px text-[10px] font-semibold",
                    ACCENT[accent].chip,
                  )}
                >
                  {k.sup}
                </span>
              )}
            </p>
            <div className="mt-auto">
              {k.spark && k.spark.length > 1 ? (
                <Sparkline data={k.spark} accent={accent} />
              ) : k.meter !== undefined ? (
                <Meter value={k.meter} accent={accent} />
              ) : (
                <p className="text-muted-foreground text-[11px]">{k.hint ?? " "}</p>
              )}
            </div>
            {k.href && (
              <ArrowUpRight className="text-muted-foreground group-hover:text-primary absolute right-3 bottom-3 size-3.5 transition-colors" />
            )}
          </div>
        );
        return k.href ? (
          <Link
            key={k.label}
            href={k.href}
            className="focus-visible:ring-ring/50 rounded-2xl outline-none focus-visible:ring-3"
          >
            {body}
          </Link>
        ) : (
          <div key={k.label}>{body}</div>
        );
      })}
    </div>
  );
}
