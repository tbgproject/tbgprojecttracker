"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bug, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/components/auth/auth-provider";
import { QueryError } from "@/components/activity/activity-feed";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { useProject } from "@/components/projects/project-context";
import { UserName } from "@/components/users/avatar-stack";
import { fmtDateTime, toDate } from "@/lib/dates";
import { useProjectIssues } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { ISSUE_SEVERITIES, ISSUE_TYPES } from "@/lib/schemas/issues";
import type { IssueDoc } from "@/lib/types";
import { IssueDialog } from "./issue-dialog";
import { IssueDrawer, type IssuePerms } from "./issue-drawer";
import {
  ISSUE_STATUS_META,
  ISSUE_TYPE_META,
  IssueStatusBadge,
  IssueTypeLabel,
  SEVERITY_META,
  SeverityBadge,
} from "./issue-meta";

const ALL = "__all";
const OPEN = "__open";
const ME = "__me";
const col = columnHelper<IssueDoc>();

function age(x: IssueDoc) {
  const start = toDate(x.createdAt)?.getTime() ?? Date.now();
  const end = ISSUE_STATUS_META[x.status].open
    ? Date.now()
    : (toDate(x.resolvedAt ?? x.closedAt)?.getTime() ?? Date.now());
  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

export function IssuesTab() {
  const me = useMe();
  const dir = useDirectory();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { project, phases, canDo } = useProject();
  const issues = useProjectIssues(canDo("issues", "view") ? project.id : null);
  const perms: IssuePerms = {
    log: canDo("issues", "log"),
    assign: canDo("issues", "assign"),
    resolve: canDo("issues", "resolve"),
    close: canDo("issues", "close"),
    delete: canDo("issues", "delete"),
  };
  const [status, setStatus] = useState(OPEN);
  const [severity, setSeverity] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [assignee, setAssignee] = useState(ALL);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<IssueDoc | null>(null);

  const openId = params.get("issue");
  const openIssue = issues.data.find((i) => i.id === openId) ?? null;
  const setOpen = (id: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("issue", id);
    else sp.delete("issue");
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.data
      .filter((x) =>
        status === ALL
          ? true
          : status === OPEN
            ? ISSUE_STATUS_META[x.status].open
            : x.status === status,
      )
      .filter((x) => severity === ALL || x.severity === severity)
      .filter((x) => type === ALL || x.type === type)
      .filter(
        (x) =>
          assignee === ALL ||
          (assignee === ME ? x.assigneeId === me.id : x.assigneeId === assignee),
      )
      .filter(
        (x) =>
          !q || x.title.toLowerCase().includes(q) || `#${x.number}` === q || String(x.number) === q,
      )
      .sort(
        (a, b) =>
          SEVERITY_META[b.severity].rank - SEVERITY_META[a.severity].rank || b.number - a.number,
      );
  }, [issues.data, status, severity, type, assignee, search, me.id]);

  const columns = useMemo(
    () =>
      col.columns([
        col.accessor("number", {
          header: "#",
          sortFn: "basic",
          cell: ({ getValue }) => (
            <span className="text-muted-foreground font-mono text-xs">#{getValue()}</span>
          ),
        }),
        col.accessor("title", {
          header: "Title",
          sortFn: "text",
          cell: ({ row }) => (
            <div className="max-w-72 min-w-40">
              <p className="truncate font-medium">{row.original.title}</p>
              <IssueTypeLabel type={row.original.type} />
            </div>
          ),
        }),
        col.accessor((x) => SEVERITY_META[x.severity].rank, {
          id: "severity",
          header: "Severity",
          sortFn: "basic",
          cell: ({ row }) => <SeverityBadge severity={row.original.severity} />,
        }),
        col.accessor("status", {
          header: "Status",
          cell: ({ row }) => <IssueStatusBadge status={row.original.status} />,
        }),
        col.accessor("reportedBy", {
          header: "Reported by",
          cell: ({ getValue }) => <UserName uid={getValue()} className="text-xs" />,
        }),
        col.accessor((x) => x.assigneeId ?? "", {
          id: "assignee",
          header: "Assignee",
          cell: ({ row }) =>
            row.original.assigneeId ? (
              <UserName uid={row.original.assigneeId} className="text-xs" />
            ) : (
              <span className="text-muted-foreground text-xs">Unassigned</span>
            ),
        }),
        col.accessor((x) => x.resolvedBy ?? "", {
          id: "resolvedBy",
          header: "Resolved by",
          cell: ({ row }) =>
            row.original.resolvedBy ? (
              <UserName uid={row.original.resolvedBy} className="text-xs" />
            ) : (
              <span className="text-muted-foreground text-xs">—</span>
            ),
        }),
        col.accessor((x) => age(x), {
          id: "age",
          header: "Age",
          sortFn: "basic",
          cell: ({ row, getValue }) => (
            <span
              className="text-xs tabular-nums"
              title={`Logged ${fmtDateTime(row.original.createdAt)}`}
            >
              {getValue() as number}d
            </span>
          ),
        }),
      ]),
    [],
  );

  if (!canDo("issues", "view"))
    return <EmptyState icon={Bug} title="You don't have access to issues" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search title or #number…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search issues"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger size="sm" className="min-w-32" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OPEN}>Open issues</SelectItem>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {Object.entries(ISSUE_STATUS_META).map(([k, m]) => (
              <SelectItem key={k} value={k}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger size="sm" className="min-w-32" aria-label="Severity">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any severity</SelectItem>
            {ISSUE_SEVERITIES.map((s) => (
              <SelectItem key={s} value={s}>
                {SEVERITY_META[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" className="min-w-32" aria-label="Type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any type</SelectItem>
            {ISSUE_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {ISSUE_TYPE_META[t].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={assignee} onValueChange={setAssignee}>
          <SelectTrigger size="sm" className="min-w-32" aria-label="Assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Anyone</SelectItem>
            <SelectItem value={ME}>Assigned to me</SelectItem>
            {project.memberIds.map((u) => (
              <SelectItem key={u} value={u}>
                {dir.name(u)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {perms.log && (
          <Button className="lg:ml-auto" onClick={() => setCreating(true)}>
            <Plus /> Log issue
          </Button>
        )}
      </div>

      {issues.error ? (
        <QueryError error={issues.error} what="Issues" />
      ) : !issues.loading && issues.data.length === 0 ? (
        <EmptyState
          icon={Bug}
          title="No issues logged"
          description="Bugs, blockers, risks and change requests for this project will appear here."
          action={
            perms.log && (
              <Button onClick={() => setCreating(true)}>
                <Plus /> Log issue
              </Button>
            )
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={issues.loading}
          getRowId={(x) => x.id}
          onRowClick={(x) => setOpen(x.id)}
          rowClassName={(x) => (ISSUE_STATUS_META[x.status].open ? undefined : "opacity-70")}
          empty={
            <p className="text-muted-foreground p-8 text-center text-sm">
              No issues match these filters.
            </p>
          }
        />
      )}

      <IssueDrawer
        issue={openIssue}
        project={project}
        phases={phases}
        perms={perms}
        onOpenChange={(o) => !o && setOpen(null)}
        onEdit={setEditing}
      />
      <IssueDialog
        open={creating || !!editing}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(false);
            setEditing(null);
          }
        }}
        project={project}
        phases={phases}
        issue={editing}
        canAssign={perms.assign}
        onSaved={(id) => !editing && setOpen(id)}
      />
    </div>
  );
}
