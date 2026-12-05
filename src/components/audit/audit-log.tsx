"use client";

import { useMemo, useState } from "react";
import {
  Bug,
  ChevronDown,
  FileText,
  FolderKanban,
  Layers,
  ListChecks,
  MessageSquare,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/components/auth/auth-provider";
import { ActivityFeed, QueryError } from "@/components/activity/activity-feed";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ScrollText as ScrollTextIcon } from "lucide-react";
import { UserAvatar } from "@/components/users/user-avatar";
import { fmtDateTime, fmtRelative } from "@/lib/dates";
import { useDeletions, useRecentActivity } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { DeletionDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

const ALL = "__all";
const ENTITY: Record<string, { label: string; icon: typeof Trash2; tone: string }> = {
  project: {
    label: "Project",
    icon: FolderKanban,
    tone: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },
  task: {
    label: "Task",
    icon: ListChecks,
    tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  },
  update: {
    label: "Work update",
    icon: FileText,
    tone: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  },
  issue: {
    label: "Issue",
    icon: Bug,
    tone: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  },
  comment: {
    label: "Comment",
    icon: MessageSquare,
    tone: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
  },
  message: {
    label: "Chat message",
    icon: MessageSquare,
    tone: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
  },
  user: {
    label: "User",
    icon: User,
    tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  role: {
    label: "Role",
    icon: ShieldCheck,
    tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  template: {
    label: "Template",
    icon: Layers,
    tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
};
const ACTIVITY_GROUPS: Record<string, string> = {
  project: "Projects",
  phase: "Phases",
  timeline: "Timeline",
  member: "Team",
  task: "Tasks",
  update: "Work updates",
  issue: "Issues",
  user: "Users",
  role: "Roles",
  template: "Templates",
};

export function AuditLog() {
  const { isSuperAdmin, scope, can } = useCan();
  const allowed = isSuperAdmin || (can("activity", "view") && scope("activity") === "all");
  const [tab, setTab] = useState("deleted");
  if (!allowed)
    return <EmptyState icon={ScrollText} title="You don't have access to the audit log" />;
  return (
    <>
      <PageHeader
        icon={ScrollTextIcon}
        tone="rose"
        title="Audit log"
        description="Every change is recorded here — including everything that was deleted, by whom and when. Entries can't be edited or removed."
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="deleted" className="gap-1.5">
            <Trash2 className="size-3.5" /> Deleted items
          </TabsTrigger>
          <TabsTrigger value="all" className="gap-1.5">
            <ScrollText className="size-3.5" /> All activity
          </TabsTrigger>
        </TabsList>
        <TabsContent value="deleted">
          <DeletedItems />
        </TabsContent>
        <TabsContent value="all">
          <AllActivity />
        </TabsContent>
      </Tabs>
    </>
  );
}

function DeletedItems() {
  const dir = useDirectory();
  const [max, setMax] = useState(50);
  const [type, setType] = useState(ALL);
  const [who, setWho] = useState(ALL);
  const [q, setQ] = useState("");
  const del = useDeletions(true, max);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return del.data.filter(
      (d) =>
        (type === ALL || d.entityType === type) &&
        (who === ALL || d.actorId === who) &&
        (!s ||
          d.label.toLowerCase().includes(s) ||
          (d.projectName ?? "").toLowerCase().includes(s)),
    );
  }, [del.data, type, who, q]);
  const actors = Array.from(new Set(del.data.map((d) => d.actorId)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search deleted items…"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search deleted items"
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" className="min-w-36" aria-label="Type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {Object.entries(ENTITY).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={who} onValueChange={setWho}>
          <SelectTrigger size="sm" className="min-w-36" aria-label="Deleted by">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Anyone</SelectItem>
            {actors.map((u) => (
              <SelectItem key={u} value={u}>
                {dir.name(u)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {del.error ? (
        <QueryError error={del.error} what="Deleted items" />
      ) : del.loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title={del.data.length ? "Nothing matches these filters" : "Nothing has been deleted"}
          description="When a Super Admin (or someone with delete permission) removes something, it shows up here."
        />
      ) : (
        <ul className="space-y-2">
          {rows.map((d) => (
            <DeletionRow key={d.id} d={d} />
          ))}
        </ul>
      )}
      {del.data.length >= max && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={() => setMax((m) => m + 50)}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

function DeletionRow({ d }: { d: DeletionDoc }) {
  const dir = useDirectory();
  const [open, setOpen] = useState(false);
  const meta = ENTITY[d.entityType] ?? {
    label: d.entityType,
    icon: Trash2,
    tone: "bg-muted text-muted-foreground",
  };
  const actor = dir.byId.get(d.actorId);
  const details = Object.entries(d.details ?? {}).filter(
    ([, v]) => v !== null && v !== "" && v !== undefined,
  );
  const pretty = (k: string, v: unknown) => {
    if ((k === "author" || k === "role") && typeof v === "string")
      return dir.byId.get(v)?.fullName ?? v;
    if (Array.isArray(v)) return v.join(", ");
    return String(v);
  };
  return (
    <li className="bg-card overflow-hidden rounded-xl border shadow-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hover:bg-muted/40 flex w-full items-center gap-3 p-3 text-left"
        aria-expanded={open}
      >
        <span
          className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", meta.tone)}
        >
          <meta.icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            <span className="font-medium">{actor?.fullName ?? "Someone"}</span> deleted{" "}
            <span className="font-medium">{d.label}</span>
          </p>
          <p className="text-muted-foreground text-xs" title={fmtDateTime(d.createdAt)}>
            {fmtDateTime(d.createdAt)} · {fmtRelative(d.createdAt)}
            {d.projectName && d.entityType !== "project" ? ` · ${d.projectName}` : ""}
          </p>
        </div>
        <Badge variant="outline" className="hidden font-normal sm:inline-flex">
          {meta.label}
        </Badge>
        <ChevronDown
          className={cn("text-muted-foreground size-4 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="bg-muted/30 border-t px-4 py-3">
          <div className="mb-2 flex items-center gap-2 text-xs">
            <UserAvatar
              name={actor?.fullName}
              color={actor?.avatarColor}
              src={actor?.photoURL}
              size="sm"
            />
            <span className="text-muted-foreground">
              Deleted by {actor?.fullName ?? "unknown"} ({actor?.email ?? d.actorId})
            </span>
          </div>
          {details.length === 0 ? (
            <p className="text-muted-foreground text-xs">No extra details were captured.</p>
          ) : (
            <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 text-xs">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground capitalize">
                    {k.replace(/([A-Z])/g, " $1")}
                  </dt>
                  <dd className="break-words whitespace-pre-wrap">{pretty(k, v)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </li>
  );
}

function AllActivity() {
  const dir = useDirectory();
  const [max, setMax] = useState(100);
  const [group, setGroup] = useState(ALL);
  const [who, setWho] = useState(ALL);
  const [q, setQ] = useState("");
  const act = useRecentActivity(true, max);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return act.data.filter(
      (a) =>
        (group === ALL || a.entityType === group) &&
        (who === ALL || a.actorId === who) &&
        (!s ||
          a.summary.toLowerCase().includes(s) ||
          (a.projectName ?? "").toLowerCase().includes(s)),
    );
  }, [act.data, group, who, q]);
  const actors = Array.from(new Set(act.data.map((a) => a.actorId)));
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-xs flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              placeholder="Search activity…"
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search activity"
            />
          </div>
          <Select value={group} onValueChange={setGroup}>
            <SelectTrigger size="sm" className="min-w-36" aria-label="Type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {Object.entries(ACTIVITY_GROUPS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={who} onValueChange={setWho}>
            <SelectTrigger size="sm" className="min-w-36" aria-label="Person">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Everyone</SelectItem>
              {actors.map((u) => (
                <SelectItem key={u} value={u}>
                  {dir.name(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ActivityFeed
          items={rows}
          loading={act.loading}
          error={act.error}
          showProject
          groupByDay
          emptyText="Nothing matches these filters."
        />
        {act.data.length >= max && (
          <div className="flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setMax((m) => m + 100)}>
              Load more
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
