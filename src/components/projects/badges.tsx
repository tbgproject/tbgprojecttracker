import { AlertTriangle, CheckCircle2, CircleDot, PauseCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Health, ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const HEALTH_META: Record<
  Health,
  { label: string; className: string; dot: string; icon: typeof CircleDot }
> = {
  on_track: {
    label: "On track",
    className:
      "border-transparent bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    dot: "bg-emerald-500",
    icon: CheckCircle2,
  },
  at_risk: {
    label: "At risk",
    className:
      "border-transparent bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "bg-amber-500",
    icon: AlertTriangle,
  },
  delayed: {
    label: "Delayed",
    className: "border-transparent bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    dot: "bg-red-500",
    icon: XCircle,
  },
  completed: {
    label: "Completed",
    className: "border-transparent bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    dot: "bg-slate-500",
    icon: CheckCircle2,
  },
  on_hold: {
    label: "On hold",
    className:
      "border-transparent bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300",
    dot: "bg-slate-400",
    icon: PauseCircle,
  },
};

export function HealthBadge({ health, className }: { health: Health; className?: string }) {
  const m = HEALTH_META[health] ?? HEALTH_META.on_track;
  const Icon = m.icon;
  return (
    <Badge
      variant="outline"
      className={cn("h-5 gap-1 rounded-md px-1.5 text-[11px] font-medium", m.className, className)}
    >
      <Icon className="size-3" aria-hidden />
      {m.label}
    </Badge>
  );
}

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
  archived: "Archived",
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge
      variant="outline"
      className="h-5 rounded-md border-transparent bg-neutral-100 px-1.5 text-[11px] font-medium text-neutral-600 dark:bg-white/10 dark:text-neutral-300"
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export const PRIORITY_LABEL = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
} as const;

export function PhaseChip({ name, className }: { name: string | null; className?: string }) {
  if (!name) return <span className="text-muted-foreground text-sm">—</span>;
  return (
    <span
      className={cn(
        "bg-card text-foreground inline-flex max-w-full items-center truncate rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        className,
      )}
    >
      {name}
    </span>
  );
}

export function ProgressBar({
  value,
  expected,
  className,
  showLabel = true,
}: {
  value: number;
  expected?: number;
  className?: string;
  showLabel?: boolean;
}) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className="bg-muted relative h-1.5 flex-1 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${v}%` }} />
        {expected !== undefined && expected > 0 && expected < 100 && (
          <div
            className="bg-foreground/40 absolute top-0 h-full w-0.5"
            style={{ left: `${expected}%` }}
            title={`Expected today: ${expected}%`}
          />
        )}
      </div>
      {showLabel && <span className="w-9 text-right text-xs font-medium tabular-nums">{v}%</span>}
    </div>
  );
}
