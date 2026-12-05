import { Badge } from "@/components/ui/badge";
import type { Priority, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; dot: string; className: string }
> = {
  todo: { label: "To do", dot: "bg-slate-400", className: "text-muted-foreground" },
  in_progress: {
    label: "In progress",
    dot: "bg-primary",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  blocked: {
    label: "Blocked",
    dot: "bg-red-500",
    className: "border-red-300 bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300",
  },
  in_review: {
    label: "In review",
    dot: "bg-amber-500",
    className:
      "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
  },
  done: {
    label: "Done",
    dot: "bg-emerald-500",
    className:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
  },
};
export const TASK_STATUS_ORDER: TaskStatus[] = [
  "todo",
  "in_progress",
  "blocked",
  "in_review",
  "done",
];

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const m = TASK_STATUS_META[status];
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-normal", m.className)}>
      <span className={cn("size-1.5 rounded-full", m.dot)} aria-hidden />
      {m.label}
    </Badge>
  );
}

export const PRIORITY_META: Record<Priority, { label: string; className: string }> = {
  low: { label: "Low", className: "text-muted-foreground" },
  medium: { label: "Medium", className: "text-foreground" },
  high: { label: "High", className: "text-amber-700 dark:text-amber-400" },
  critical: { label: "Critical", className: "text-red-700 dark:text-red-400 font-medium" },
};

export function PriorityLabel({ priority }: { priority: Priority }) {
  const m = PRIORITY_META[priority];
  return <span className={cn("text-xs", m.className)}>{m.label}</span>;
}

/** Due date chip: red when overdue, amber when due within 2 days. */
export function DueChip({
  due,
  done,
  today,
}: {
  due: string | null;
  done: boolean;
  today: string;
}) {
  if (!due) return null;
  const overdue = !done && due < today;
  const soon = !done && !overdue && due <= addDays(today, 2);
  const d = new Date(`${due}T00:00:00`);
  const label = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  return (
    <span
      className={cn(
        "text-xs tabular-nums",
        overdue
          ? "font-medium text-red-600 dark:text-red-400"
          : soon
            ? "text-amber-700 dark:text-amber-400"
            : "text-muted-foreground",
      )}
      title={overdue ? "Overdue" : soon ? "Due soon" : "Due date"}
    >
      {overdue ? "Overdue · " : ""}
      {label}
    </span>
  );
}

function addDays(d: string, n: number) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
