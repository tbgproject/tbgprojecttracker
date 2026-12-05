"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckSquare, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/components/auth/auth-provider";
import { QueryError } from "@/components/activity/activity-feed";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { CheckSquare as CheckSquareIcon } from "lucide-react";
import { PostUpdateForm } from "@/components/tasks/post-update-form";
import {
  DueChip,
  PriorityLabel,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
} from "@/components/tasks/task-meta";
import { api, errorMessage } from "@/lib/api/client";
import { dateKey } from "@/lib/dates";
import { useMyIssues, useMyTasks } from "@/lib/hooks/use-firestore";
import { IssueStatusBadge, ISSUE_STATUS_META, SeverityBadge } from "@/components/issues/issue-meta";
import { addDaysStr } from "@/lib/progress";
import type { IssueDoc, TaskDoc, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type TabKey = "today" | "week" | "overdue" | "all";

export function bucketTasks(tasks: TaskDoc[], today: string) {
  const open = tasks.filter((t) => t.status !== "done");
  const weekEnd = addDaysStr(today, 6);
  return {
    today: open.filter(
      (t) =>
        t.dueDate === today || (t.status === "in_progress" && (!t.dueDate || t.dueDate >= today)),
    ),
    week: open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd),
    overdue: open.filter((t) => t.dueDate && t.dueDate < today),
    all: tasks,
  };
}

export function bucketIssues(issues: IssueDoc[], today: string) {
  const open = issues.filter((x) => ISSUE_STATUS_META[x.status].open);
  const weekEnd = addDaysStr(today, 6);
  return {
    today: open.filter(
      (x) =>
        x.dueDate === today ||
        x.status === "in_progress" ||
        (!x.dueDate && x.severity === "critical"),
    ),
    week: open.filter((x) => x.dueDate && x.dueDate >= today && x.dueDate <= weekEnd),
    overdue: open.filter((x) => x.dueDate && x.dueDate < today),
    all: open,
  };
}

export function MyWork() {
  const me = useMe();
  const tasks = useMyTasks(me.id);
  const issues = useMyIssues(me.id);
  const today = dateKey();
  const [tab, setTab] = useState<TabKey>("today");
  const [posting, setPosting] = useState<TaskDoc | null>(null);
  const [pending, setPending] = useState<Record<string, TaskStatus>>({});

  const buckets = useMemo(() => bucketTasks(tasks.data, today), [tasks.data, today]);
  const list = useMemo(
    () =>
      [...buckets[tab]]
        .map((t) => (pending[t.id] ? { ...t, status: pending[t.id] } : t))
        .sort(
          (a, b) =>
            Number(a.status === "done") - Number(b.status === "done") ||
            (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
            a.title.localeCompare(b.title),
        ),
    [buckets, tab, pending],
  );

  async function setStatus(t: TaskDoc, s: TaskStatus) {
    setPending((p) => ({ ...p, [t.id]: s }));
    try {
      await api(`/api/projects/${t.projectId}/tasks/${t.id}/status`, { body: { status: s } });
      toast.success(`“${t.title}” → ${TASK_STATUS_META[s].label}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPending((p) => {
        const n = { ...p };
        delete n[t.id];
        return n;
      });
    }
  }

  const ib = useMemo(() => bucketIssues(issues.data, today), [issues.data, today]);
  const counts: Record<TabKey, number> = {
    today: buckets.today.length + ib.today.length,
    week: buckets.week.length + ib.week.length,
    overdue: buckets.overdue.length + ib.overdue.length,
    all: buckets.all.filter((t) => t.status !== "done").length + ib.all.length,
  };

  return (
    <>
      <PageHeader
        icon={CheckSquareIcon}
        tone="sky"
        title="My Work"
        description="Everything assigned to you, across all your projects."
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="mb-4">
        <TabsList>
          {(
            [
              ["today", "Today"],
              ["week", "This week"],
              ["overdue", "Overdue"],
              ["all", "All"],
            ] as const
          ).map(([k, label]) => (
            <TabsTrigger key={k} value={k} className="gap-1.5">
              {label}
              {counts[k] > 0 && (
                <Badge
                  variant={k === "overdue" ? "destructive" : "secondary"}
                  className="h-4 min-w-4 px-1 text-[10px]"
                >
                  {counts[k]}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {tasks.error ? (
        <QueryError error={tasks.error} what="My Work" />
      ) : tasks.loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={
            tab === "overdue"
              ? "Nothing overdue"
              : tab === "all"
                ? "No tasks assigned to you yet"
                : "Nothing due here"
          }
          description={
            tab === "all"
              ? "When someone assigns you a task it shows up here."
              : "Nice — check the other tabs for what's next."
          }
          action={
            tab !== "all" && (
              <Button variant="outline" onClick={() => setTab("all")}>
                See all my tasks
              </Button>
            )
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {list.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/projects/${t.projectId}/tasks?task=${t.id}`}
                  className={cn(
                    "font-medium hover:underline",
                    t.status === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {t.title}
                </Link>
                <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                  <span>{t.projectName}</span>
                  <PriorityLabel priority={t.priority} />
                  <DueChip due={t.dueDate} done={t.status === "done"} today={today} />
                  {t.hoursLogged > 0 && <span>{t.hoursLogged}h logged</span>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={t.status}
                  onValueChange={(v) => setStatus(t, v as TaskStatus)}
                  disabled={!!pending[t.id]}
                >
                  <SelectTrigger size="sm" className="w-36" aria-label={`Status of ${t.title}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_STATUS_ORDER.map((s) => (
                      <SelectItem key={s} value={s}>
                        {TASK_STATUS_META[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={() => setPosting(t)}>
                  <MessageSquarePlus /> Post update
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {ib[tab].length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-medium">Issues assigned to me</h2>
          <ul className="divide-y rounded-xl border">
            {ib[tab].map((x) => (
              <li key={x.id}>
                <Link
                  href={`/projects/${x.projectId}/issues?issue=${x.id}`}
                  className="hover:bg-muted/40 flex flex-wrap items-center gap-3 p-3"
                >
                  <span className="text-muted-foreground font-mono text-xs">#{x.number}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{x.title}</span>
                  <span className="text-muted-foreground text-xs">{x.projectName}</span>
                  <SeverityBadge severity={x.severity} />
                  <IssueStatusBadge status={x.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {issues.error && (
        <div className="mt-6">
          <QueryError error={issues.error} what="My issues" />
        </div>
      )}

      <Dialog open={!!posting} onOpenChange={(o) => !o && setPosting(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Post a work update</DialogTitle>
            <DialogDescription>
              {posting?.title} · {posting?.projectName}
            </DialogDescription>
          </DialogHeader>
          {posting && <PostUpdateForm task={posting} autoFocus onPosted={() => setPosting(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
