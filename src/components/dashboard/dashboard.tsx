"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, getDocs } from "firebase/firestore";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  AtSign,
  Bug,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock,
  FolderKanban,
  Gauge,
  History,
  Layers,
  ListChecks,
  Plus,
  TimerOff,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { ActivityFeed, QueryError } from "@/components/activity/activity-feed";
import { IssueStatusBadge, ISSUE_STATUS_META, SeverityBadge } from "@/components/issues/issue-meta";
import { bucketTasks } from "@/components/my-work/my-work";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { HealthBadge, PhaseChip, ProgressBar } from "@/components/projects/badges";
import { DueChip } from "@/components/tasks/task-meta";
import { dateKey, fmtDate } from "@/lib/dates";
import { db } from "@/lib/firebase/client";
import {
  useActivityRange,
  useMyActivity,
  useMyIssues,
  useMyTasks,
  useProjects,
  useRecentActivity,
} from "@/lib/hooks/use-firestore";
import { useRefreshRollups } from "@/lib/hooks/use-refresh-rollups";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { can, scopeOf } from "@/lib/permissions";
import { addDaysStr, daysBetween } from "@/lib/progress";
import { dailySeries, rangeBounds, type ActivityLike } from "@/lib/reports";
import type { ProjectDoc, TaskDoc, TaskStatus } from "@/lib/types";
import { ActivityTrend, ProgressVsExpected, TaskStatusBar, TeamWorkload } from "./dashboard-charts";
import { PhaseBarChart } from "./phase-bar-chart";
import { KpiStrip } from "./kpi-strip";
import { HealthComparison, HealthGauge } from "./health-compare";

const LIVE = (p: ProjectDoc) => p.status !== "archived" && p.status !== "cancelled";
const ACTIVE = (p: ProjectDoc) => p.status === "active" || p.status === "planning";

/** One-off read of the tasks of the given projects (for portfolio-wide charts). */
function useTasksOf(projectIds: string[], enabled: boolean) {
  const key = enabled ? [...projectIds].sort().join(",") : "";
  const [state, setState] = useState<{ key: string; data: TaskDoc[] }>({ key: "", data: [] });
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    Promise.all(
      key.split(",").map((pid) =>
        getDocs(collection(db, "projects", pid, "tasks"))
          .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }) as TaskDoc))
          .catch(() => [] as TaskDoc[]),
      ),
    ).then((all) => !cancelled && setState({ key, data: all.flat() }));
    return () => {
      cancelled = true;
    };
  }, [key]);
  return { data: state.key === key ? state.data : [], loading: !!key && state.key !== key };
}

export function Dashboard() {
  const me = useMe();
  const management =
    me.isSuperAdmin || scopeOf(me, "projects") === "all" || can(me, "reportsManagement", "view");
  const projects = useProjects(me.id, scopeOf(me, "projects"), can(me, "projects", "view"));
  useRefreshRollups(projects.data);
  const tasks = useMyTasks(me.id);

  return (
    <div className="space-y-8">
      <WelcomeBanner projects={projects.data} myTasks={tasks.data} />
      {management && (
        <ManagementDashboard
          projects={projects.data}
          loading={projects.loading}
          error={projects.error}
        />
      )}
      <MyDashboard
        projects={projects.data.filter((p) => p.memberIds.includes(me.id))}
        loading={projects.loading}
        tasks={tasks}
        compact={management}
      />
    </div>
  );
}

function WelcomeBanner({ projects, myTasks }: { projects: ProjectDoc[]; myTasks: TaskDoc[] }) {
  const me = useMe();
  const { can: canDo } = useCan();
  const [greeting] = useState(() => {
    const h = Number(
      new Intl.DateTimeFormat("en-GB", {
        hour: "numeric",
        hour12: false,
        timeZone: "Asia/Dhaka",
      }).format(new Date()),
    );
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  });
  const today = dateKey();
  const b = bucketTasks(myTasks, today);
  const chips = [
    { label: "Active projects", value: projects.filter(ACTIVE).length },
    { label: "My open tasks", value: myTasks.filter((t) => t.status !== "done").length },
    { label: "Due this week", value: b.week.length },
    { label: "Overdue", value: b.overdue.length },
  ];
  return (
    <section className="animate-rise relative flex flex-col gap-4 overflow-hidden rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50/70 to-teal-50 px-6 py-6 ring-1 ring-orange-100 lg:flex-row lg:items-end lg:justify-between dark:from-orange-500/10 dark:via-amber-500/5 dark:to-teal-500/10 dark:ring-white/10">
      <div>
        <p className="text-muted-foreground text-xs font-medium">{fmtDate(today)}</p>
        <h1 className="mt-0.5 text-3xl font-bold tracking-tight">
          {greeting}, <span className="text-primary">{me.fullName.split(" ")[0]}</span> 👋
        </h1>
        <p className="text-muted-foreground mt-1 text-[13px]">
          {chips.map((c) => `${c.value} ${c.label.toLowerCase()}`).join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/my-work">
            <ListChecks /> My Work
          </Link>
        </Button>
        {canDo("projects", "create") && (
          <Button asChild size="sm">
            <Link href="/projects/new">
              <Plus /> New project
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-sm font-semibold">{children}</h2>
      {action}
    </div>
  );
}

function ManagementDashboard({
  projects,
  loading,
  error,
}: {
  projects: ProjectDoc[];
  loading: boolean;
  error: Error | null;
}) {
  const me = useMe();
  const dir = useDirectory();
  const today = dateKey();
  const allActivity =
    me.isSuperAdmin || (can(me, "activity", "view") && scopeOf(me, "activity") === "all");
  const recent = useRecentActivity(allActivity, 10);
  const mine = useMyActivity(allActivity ? null : me.id, 10);
  const feed = allActivity ? recent : mine;

  const [range] = useState(() => ({ from: addDaysStr(dateKey(), -13), to: dateKey() }));
  const [bounds] = useState(() => rangeBounds(range));
  const trendQ = useActivityRange(bounds.start, bounds.end, null, allActivity);
  const trend = useMemo(
    () => dailySeries(trendQ.data as unknown as ActivityLike[], range),
    [trendQ.data, range],
  );

  const live = useMemo(() => projects.filter(LIVE), [projects]);
  const active = useMemo(() => live.filter(ACTIVE), [live]);
  const tasks = useTasksOf(
    active.slice(0, 30).map((p) => p.id),
    active.length > 0,
  );

  const kpi = {
    active: active.length,
    on_track: active.filter((p) => p.health === "on_track").length,
    at_risk: active.filter((p) => p.health === "at_risk").length,
    delayed: active.filter((p) => p.health === "delayed").length,
    critical: live.reduce((s, p) => s + (p.issueCounts?.critical ?? 0), 0),
    overdue: live.reduce((s, p) => s + (p.taskCounts?.overdue ?? 0), 0),
  };
  const pct = (n: number) => (active.length ? (n / active.length) * 100 : 0);
  const avgProgress = active.length
    ? Math.round(active.reduce((s, p) => s + p.progress, 0) / active.length)
    : 0;

  const byPhase = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of active)
      if (p.currentPhaseName) m.set(p.currentPhaseName, (m.get(p.currentPhaseName) ?? 0) + 1);
    return [...m.entries()]
      .map(([phase, count]) => ({ phase, count }))
      .sort((a, b) => b.count - a.count);
  }, [active]);

  const statusCounts = useMemo(() => {
    const c: Record<TaskStatus, number> = {
      todo: 0,
      in_progress: 0,
      blocked: 0,
      in_review: 0,
      done: 0,
    };
    for (const t of tasks.data) c[t.status]++;
    return c;
  }, [tasks.data]);

  const workload = useMemo(() => {
    const m = new Map<string, { open: number; overdue: number }>();
    for (const t of tasks.data) {
      if (t.status === "done") continue;
      for (const u of t.assigneeIds) {
        const r = m.get(u) ?? { open: 0, overdue: 0 };
        r.open++;
        if (t.dueDate && t.dueDate < today) r.overdue++;
        m.set(u, r);
      }
    }
    return [...m.entries()]
      .map(([uid, r]) => ({ user: dir.byId.get(uid), ...r }))
      .filter(
        (r): r is { user: NonNullable<typeof r.user>; open: number; overdue: number } => !!r.user,
      )
      .sort((a, b) => b.open - a.open);
  }, [tasks.data, dir.byId, today]);

  const deadlines = useMemo(() => {
    const end = addDaysStr(today, 14);
    const rows: { id: string; date: string; project: ProjectDoc; what: string }[] = [];
    for (const p of active) {
      if (p.currentPhaseEnd && p.currentPhaseEnd <= end)
        rows.push({
          id: `${p.id}-ph`,
          date: p.currentPhaseEnd,
          project: p,
          what: `${p.currentPhaseName} ends`,
        });
      if (p.plannedEndDate && p.plannedEndDate >= today && p.plannedEndDate <= end)
        rows.push({ id: `${p.id}-end`, date: p.plannedEndDate, project: p, what: "Project ends" });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7);
  }, [active, today]);

  if (error) return <QueryError error={error} what="Projects" />;

  return (
    <section className="space-y-6">
      <SectionTitle
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link href="/reports/management">
              Full report <ArrowRight />
            </Link>
          </Button>
        }
      >
        Portfolio overview
      </SectionTitle>
      {loading ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : (
        <KpiStrip
          items={[
            {
              label: "Active projects",
              value: kpi.active,
              href: "/projects",
              spark: trend.map((d) => d.count),
              icon: FolderKanban,
              accent: "coral",
            },
            {
              label: "Avg. progress",
              value: `${avgProgress}%`,
              meter: avgProgress,
              icon: Gauge,
              accent: "teal",
            },
            {
              label: "On track",
              value: kpi.on_track,
              sup: `${Math.round(pct(kpi.on_track))}%`,
              meter: pct(kpi.on_track),
              icon: CheckCircle2,
              accent: "emerald",
            },
            {
              label: "At risk",
              value: kpi.at_risk,
              sup: `${Math.round(pct(kpi.at_risk))}%`,
              meter: pct(kpi.at_risk),
              icon: AlertTriangle,
              accent: "amber",
            },
            {
              label: "Delayed",
              value: kpi.delayed,
              sup: `${Math.round(pct(kpi.delayed))}%`,
              meter: pct(kpi.delayed),
              icon: XCircle,
              accent: "rose",
            },
            {
              label: "Critical · overdue",
              value: `${kpi.critical} · ${kpi.overdue}`,
              icon: CircleAlert,
              accent: "rose",
              hint: "Critical issues · overdue tasks",
            },
          ]}
        />
      )}

      {loading ? (
        <Skeleton className="h-52 rounded-3xl" />
      ) : (
        live.length > 0 && <HealthComparison projects={live} />
      )}

      <div className="stagger grid gap-6 lg:grid-cols-3">
        {loading ? <Skeleton className="h-80 rounded-2xl" /> : <HealthGauge projects={live} />}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                <Layers className="size-3.5" />
              </span>
              Projects by phase
            </CardTitle>
            <CardDescription>Where active projects are in their lifecycle.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-40" /> : <PhaseBarChart data={byPhase} />}
          </CardContent>
        </Card>
      </div>

      <div className="stagger grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                <Activity className="size-3.5" />
              </span>
              Team activity
            </CardTitle>
            <CardDescription>
              {allActivity
                ? "Actions logged per day, last 14 days."
                : "Available to people who can see all activity."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!allActivity ? (
              <p className="text-muted-foreground py-10 text-center text-sm">—</p>
            ) : trendQ.error ? (
              <QueryError error={trendQ.error} what="Activity" />
            ) : trendQ.loading ? (
              <Skeleton className="h-48" />
            ) : (
              <ActivityTrend data={trend} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                <ListChecks className="size-3.5" />
              </span>
              Task status
            </CardTitle>
            <CardDescription>{tasks.data.length} tasks in active projects.</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.loading ? (
              <Skeleton className="h-24" />
            ) : (
              <TaskStatusBar counts={statusCounts} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="stagger grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <Gauge className="size-3.5" />
              </span>
              Progress vs expected
            </CardTitle>
            <CardDescription>Line = where the project should be today.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-40" /> : <ProgressVsExpected projects={active} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300">
                <Users className="size-3.5" />
              </span>
              Team workload
            </CardTitle>
            <CardDescription>Open tasks per person.</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.loading ? <Skeleton className="h-40" /> : <TeamWorkload rows={workload} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="text-primary size-4" /> Upcoming deadlines
            </CardTitle>
            <CardDescription>Next 14 days, plus anything already late.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-40" />
            ) : deadlines.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No deadlines in the next two weeks.
              </p>
            ) : (
              <ul className="space-y-1">
                {deadlines.map((d) => {
                  const late = d.date < today;
                  return (
                    <li key={d.id}>
                      <Link
                        href={`/projects/${d.project.id}/lifecycle`}
                        className="hover:bg-muted/60 -mx-2 flex items-center gap-3 rounded-lg px-2 py-2"
                      >
                        <div
                          className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1 ${late ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300"}`}
                        >
                          <span className="text-[10px] font-semibold uppercase">
                            {fmtDate(d.date).slice(3, 6)}
                          </span>
                          <span className="text-base leading-none font-bold">
                            {fmtDate(d.date).slice(0, 2)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{d.project.name}</p>
                          <p className="text-muted-foreground truncate text-xs">
                            {d.what} ·{" "}
                            {late
                              ? `${daysBetween(d.date, today)}d late`
                              : d.date === today
                                ? "today"
                                : `in ${daysBetween(today, d.date)}d`}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex size-6 items-center justify-center rounded-md bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300">
              <History className="size-3.5" />
            </span>
            Recent activity
          </CardTitle>
          {!allActivity && <CardDescription>Your own recent actions.</CardDescription>}
        </CardHeader>
        <CardContent>
          <ActivityFeed items={feed.data} loading={feed.loading} error={feed.error} showProject />
        </CardContent>
      </Card>
    </section>
  );
}

function MyDashboard({
  projects,
  loading,
  tasks,
  compact,
}: {
  projects: ProjectDoc[];
  loading: boolean;
  tasks: { data: TaskDoc[]; loading: boolean; error: Error | null };
  compact: boolean;
}) {
  const me = useMe();
  const today = dateKey();
  const b = bucketTasks(tasks.data, today);
  const dueSoon = [...b.overdue, ...b.week.filter((t) => !b.overdue.includes(t))].slice(0, 8);
  const mine = projects.filter(LIVE);
  const issues = useMyIssues(me.id);
  const openIssues = issues.data.filter((x) => ISSUE_STATUS_META[x.status].open);
  const { items: notifs } = useNotifications();
  const mentions = notifs
    .filter((n) => n.type === "chat.mention" || n.type === "chat.reply")
    .slice(0, 5);
  const myCounts = useMemo(() => {
    const c: Record<TaskStatus, number> = {
      todo: 0,
      in_progress: 0,
      blocked: 0,
      in_review: 0,
      done: 0,
    };
    for (const t of tasks.data) c[t.status]++;
    return c;
  }, [tasks.data]);
  const doneThisWeek = tasks.data.filter(
    (t) => t.completedAt && t.completedAt >= addDaysStr(today, -6),
  ).length;

  return (
    <section className="space-y-6">
      <SectionTitle
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link href="/my-work">
              My Work <ArrowRight />
            </Link>
          </Button>
        }
      >
        My work
      </SectionTitle>
      {!compact && (
        <KpiStrip
          items={[
            {
              label: "Open tasks",
              value: tasks.data.filter((t) => t.status !== "done").length,
              href: "/my-work",
              icon: ListChecks,
              accent: "coral",
            },
            { label: "Due this week", value: b.week.length, icon: Clock, accent: "sky" },
            { label: "Overdue", value: b.overdue.length, icon: TimerOff, accent: "rose" },
            { label: "Done this week", value: doneThisWeek, icon: CheckCircle2, accent: "emerald" },
            { label: "Open issues", value: openIssues.length, icon: Bug, accent: "amber" },
            { label: "My projects", value: mine.length, icon: FolderKanban, accent: "teal" },
          ]}
        />
      )}
      <div className="stagger grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                <Clock className="size-3.5" />
              </span>
              Due soon
            </CardTitle>
            <CardDescription>
              {b.overdue.length > 0 ? `${b.overdue.length} overdue · ` : ""}
              {b.week.length} due in the next 7 days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.error ? (
              <QueryError error={tasks.error} what="My tasks" />
            ) : tasks.loading ? (
              <Skeleton className="h-32" />
            ) : dueSoon.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Nothing due in the next 7 days. 🎉
              </p>
            ) : (
              <ul className="divide-y">
                {dueSoon.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/projects/${t.projectId}/tasks?task=${t.id}`}
                      className="hover:bg-muted/50 -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5"
                    >
                      <span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-lg">
                        <ListChecks className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.title}</p>
                        <p className="text-muted-foreground truncate text-xs">{t.projectName}</p>
                      </div>
                      <DueChip due={t.dueDate} done={false} today={today} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                <ListChecks className="size-3.5" />
              </span>
              My task status
            </CardTitle>
            <CardDescription>All tasks assigned to me.</CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.loading ? <Skeleton className="h-24" /> : <TaskStatusBar counts={myCounts} />}
          </CardContent>
        </Card>
      </div>

      <div className="stagger grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-6 items-center justify-center rounded-md bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
                <FolderKanban className="size-3.5" />
              </span>
              My projects
            </CardTitle>
            <CardDescription>Projects you&apos;re a member of.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-32" />
            ) : mine.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                You&apos;re not on any project yet.
              </p>
            ) : (
              <ul className="space-y-1">
                {mine.slice(0, 8).map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      className="hover:bg-muted/50 -mx-2 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-2"
                    >
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                      <HealthBadge health={p.health} />
                      <span className="flex min-w-0 items-center gap-2">
                        <PhaseChip name={p.currentPhaseName} />
                      </span>
                      <ProgressBar value={p.progress} className="w-32" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Bug className="size-4 text-orange-500" /> My open issues · {openIssues.length}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {openIssues.length === 0 ? (
                <p className="text-muted-foreground py-2 text-center text-sm">
                  No open issues assigned to you.
                </p>
              ) : (
                <ul className="divide-y">
                  {openIssues.slice(0, 5).map((x) => (
                    <li key={x.id}>
                      <Link
                        href={`/projects/${x.projectId}/issues?issue=${x.id}`}
                        className="hover:bg-muted/50 -mx-2 flex items-center gap-2 rounded-lg px-2 py-2"
                      >
                        <span className="text-muted-foreground font-mono text-xs">#{x.number}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {x.title}
                        </span>
                        <SeverityBadge severity={x.severity} />
                        <IssueStatusBadge status={x.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <AtSign className="text-primary size-4" /> Recent mentions
              </CardTitle>
            </CardHeader>
            <CardContent>
              {mentions.length === 0 ? (
                <p className="text-muted-foreground py-2 text-center text-sm">
                  No one has mentioned you recently.
                </p>
              ) : (
                <ul className="divide-y">
                  {mentions.map((n) => (
                    <li key={n.id}>
                      <Link
                        href={n.link}
                        className="hover:bg-muted/50 -mx-2 block rounded-lg px-2 py-2"
                      >
                        <p className="text-sm font-medium">{n.title}</p>
                        <p className="text-muted-foreground truncate text-xs">{n.body}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
