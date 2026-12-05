import { AlertOctagon, Bug, CircleHelp, GitPullRequestArrow, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { IssueSeverity, IssueStatus, IssueType } from "@/lib/types";
import { cn } from "@/lib/utils";

export const ISSUE_TYPE_META: Record<IssueType, { label: string; icon: typeof Bug }> = {
  bug: { label: "Bug", icon: Bug },
  blocker: { label: "Blocker", icon: AlertOctagon },
  risk: { label: "Risk", icon: ShieldAlert },
  change_request: { label: "Change request", icon: GitPullRequestArrow },
  question: { label: "Question", icon: CircleHelp },
};

export const SEVERITY_META: Record<
  IssueSeverity,
  { label: string; className: string; rank: number }
> = {
  low: { label: "Low", className: "text-muted-foreground", rank: 0 },
  medium: { label: "Medium", className: "border-sky-300 text-sky-800 dark:text-sky-300", rank: 1 },
  high: {
    label: "High",
    className:
      "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    rank: 2,
  },
  critical: {
    label: "Critical",
    className: "border-red-300 bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300",
    rank: 3,
  },
};

export const ISSUE_STATUS_META: Record<
  IssueStatus,
  { label: string; className: string; open: boolean }
> = {
  open: { label: "Open", className: "border-sky-300 text-sky-800 dark:text-sky-300", open: true },
  in_progress: {
    label: "In progress",
    className: "border-primary/40 bg-primary/10 text-primary",
    open: true,
  },
  reopened: {
    label: "Reopened",
    className:
      "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    open: true,
  },
  resolved: {
    label: "Resolved",
    className:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
    open: false,
  },
  closed: { label: "Closed", className: "text-muted-foreground", open: false },
};

export function SeverityBadge({ severity }: { severity: IssueSeverity }) {
  return (
    <Badge variant="outline" className={cn("font-normal", SEVERITY_META[severity].className)}>
      {SEVERITY_META[severity].label}
    </Badge>
  );
}

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  return (
    <Badge variant="outline" className={cn("font-normal", ISSUE_STATUS_META[status].className)}>
      {ISSUE_STATUS_META[status].label}
    </Badge>
  );
}

export function IssueTypeLabel({ type }: { type: IssueType }) {
  const m = ISSUE_TYPE_META[type];
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      <m.icon className="size-3.5" aria-hidden /> {m.label}
    </span>
  );
}
