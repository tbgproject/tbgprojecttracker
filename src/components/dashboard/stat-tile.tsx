import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: {
    chip: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
    bar: "bg-slate-400",
  },
  indigo: {
    chip: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    bar: "bg-indigo-500",
  },
  violet: {
    chip: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
    bar: "bg-violet-500",
  },
  sky: { chip: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300", bar: "bg-sky-500" },
  good: {
    chip: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  warning: {
    chip: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  critical: {
    chip: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
    bar: "bg-rose-500",
  },
} as const;
export type StatTone = keyof typeof TONE;

/** KPI stat tile: one number, one label, coloured icon chip, optional share bar. Text stays in text inks. */
export function StatTile({
  label,
  value,
  icon: Icon,
  tone = "neutral",
  hint,
  href,
  share,
}: {
  label: string;
  value: number | string;
  icon?: LucideIcon;
  tone?: StatTone;
  hint?: string;
  href?: string;
  /** 0–100: thin bar under the number (e.g. share of all projects) */
  share?: number;
}) {
  const t = TONE[tone];
  const body = (
    <div className="bg-card ring-border hover:bg-muted/30 relative flex h-full flex-col justify-between gap-3 overflow-hidden rounded-xl p-4 ring-1 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          {label}
        </p>
        {Icon && (
          <span
            className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", t.chip)}
            aria-hidden
          >
            <Icon className="size-[18px]" />
          </span>
        )}
      </div>
      <div>
        <p className="text-2xl leading-none font-semibold tracking-tight tabular-nums">{value}</p>
        {share !== undefined && (
          <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden>
            <div
              className={cn("h-full rounded-full", t.bar)}
              style={{ width: `${Math.max(0, Math.min(100, share))}%` }}
            />
          </div>
        )}
        {hint && <p className="text-muted-foreground mt-2 text-xs">{hint}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link
      href={href}
      className="focus-visible:ring-ring/50 rounded-xl outline-none focus-visible:ring-3"
    >
      {body}
    </Link>
  ) : (
    body
  );
}
