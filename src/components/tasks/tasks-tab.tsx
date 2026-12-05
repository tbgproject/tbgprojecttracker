"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Kanban, List, ListChecks, MessageSquareText, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useMe } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/layout/empty-state";
import { QueryError } from "@/components/activity/activity-feed";
import { useProject } from "@/components/projects/project-context";
import { AvatarStack } from "@/components/users/avatar-stack";
import { api, errorMessage } from "@/lib/api/client";
import { dateKey } from "@/lib/dates";
import { useProjectTasks } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { TaskDoc, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TaskDialog } from "./task-dialog";
import { canWorkOn, TaskDrawer, type TaskPerms } from "./task-drawer";
import {
  DueChip,
  PriorityLabel,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  TaskStatusBadge,
} from "./task-meta";

const ALL = "__all";
const ME = "__me";
const NONE = "__none";

export function TasksTab() {
  const me = useMe();
  const dir = useDirectory();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { project, phases, canDo } = useProject();
  const tasks = useProjectTasks(canDo("tasks", "view") ? project.id : null);

  const perms: TaskPerms = {
    editAny: canDo("tasks", "editAny"),
    updateOwn: canDo("tasks", "updateOwn"),
    create: canDo("tasks", "create"),
    delete: canDo("tasks", "delete"),
  };
  const [view, setView] = useState<"board" | "list">("board");
  const [assignee, setAssignee] = useState(ALL);
  const [phase, setPhase] = useState(ALL);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<Record<string, TaskStatus>>({});
  const [creating, setCreating] = useState<{ status?: TaskStatus; phaseId?: string | null } | null>(
    null,
  );
  const [editing, setEditing] = useState<TaskDoc | null>(null);

  const openId = params.get("task");
  const openTask = tasks.data.find((t) => t.id === openId) ?? null;
  const setOpen = (id: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("task", id);
    else sp.delete("task");
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.data
      .map((t) =>
        pending[t.id] && pending[t.id] !== t.status ? { ...t, status: pending[t.id] } : t,
      )
      .filter(
        (t) =>
          assignee === ALL ||
          (assignee === ME
            ? t.assigneeIds.includes(me.id)
            : assignee === NONE
              ? t.assigneeIds.length === 0
              : t.assigneeIds.includes(assignee)),
      )
      .filter((t) => phase === ALL || (phase === NONE ? !t.phaseId : t.phaseId === phase))
      .filter(
        (t) => !q || t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
      )
      .sort((a, b) => a.order - b.order || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  }, [tasks.data, pending, assignee, phase, search, me.id]);

  async function move(t: TaskDoc, to: TaskStatus) {
    if (t.status === to) return;
    if (!canWorkOn(t, perms, me.id)) {
      toast.error("You can only move tasks assigned to you.");
      return;
    }
    setPending((p) => ({ ...p, [t.id]: to })); // optimistic
    try {
      await api(`/api/projects/${project.id}/tasks/${t.id}/status`, { body: { status: to } });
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

  if (!canDo("tasks", "view"))
    return <EmptyState icon={ListChecks} title="You don't have access to tasks" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search tasks…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tasks"
          />
        </div>
        <Select value={assignee} onValueChange={setAssignee}>
          <SelectTrigger size="sm" className="min-w-36" aria-label="Assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Everyone</SelectItem>
            <SelectItem value={ME}>Assigned to me</SelectItem>
            <SelectItem value={NONE}>Unassigned</SelectItem>
            {project.memberIds.map((u) => (
              <SelectItem key={u} value={u}>
                {dir.name(u)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={phase} onValueChange={setPhase}>
          <SelectTrigger size="sm" className="min-w-36" aria-label="Phase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All phases</SelectItem>
            {phases.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
            <SelectItem value={NONE}>No phase</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2 lg:ml-auto">
          <ToggleGroup
            type="single"
            variant="outline"
            value={view}
            onValueChange={(v) => v && setView(v as "board" | "list")}
            aria-label="View"
          >
            <ToggleGroupItem value="board" aria-label="Board view">
              <Kanban />
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view">
              <List />
            </ToggleGroupItem>
          </ToggleGroup>
          {perms.create && (
            <Button onClick={() => setCreating({})}>
              <Plus /> New task
            </Button>
          )}
        </div>
      </div>

      {tasks.error ? (
        <QueryError error={tasks.error} what="Tasks" />
      ) : tasks.loading ? (
        <div className="grid gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : tasks.data.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="No tasks yet"
          description="Break the current phase into tasks and assign them to the team."
          action={
            perms.create && (
              <Button onClick={() => setCreating({})}>
                <Plus /> New task
              </Button>
            )
          }
        />
      ) : view === "board" ? (
        <Board
          tasks={rows}
          onMove={move}
          onOpen={(t) => setOpen(t.id)}
          onAdd={perms.create ? (s) => setCreating({ status: s }) : undefined}
        />
      ) : (
        <ListView
          tasks={rows}
          onOpen={(t) => setOpen(t.id)}
          onAdd={perms.create ? (phaseId) => setCreating({ phaseId }) : undefined}
        />
      )}

      <TaskDrawer
        task={openTask}
        phases={phases}
        perms={perms}
        onOpenChange={(o) => !o && setOpen(null)}
        onEdit={setEditing}
      />
      <TaskDialog
        open={!!creating || !!editing}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(null);
            setEditing(null);
          }
        }}
        project={project}
        phases={phases}
        task={editing}
        defaults={creating ?? undefined}
        onSaved={(id) => !editing && setOpen(id)}
      />
    </div>
  );
}

function TaskCard({
  task: t,
  onOpen,
  dragging,
}: {
  task: TaskDoc;
  onOpen: () => void;
  dragging?: boolean;
}) {
  const today = dateKey();
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "bg-card hover:border-primary/40 focus-visible:ring-ring/50 w-full space-y-2 rounded-lg border p-3 text-left text-sm transition-colors outline-none focus-visible:ring-3",
        dragging && "shadow-lg",
      )}
    >
      <p className="line-clamp-3 font-medium">{t.title}</p>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PriorityLabel priority={t.priority} />
          <DueChip due={t.dueDate} done={t.status === "done"} today={today} />
        </div>
        <div className="flex items-center gap-2">
          {t.updateCount > 0 && (
            <span className="text-muted-foreground flex items-center gap-0.5 text-xs">
              <MessageSquareText className="size-3" /> {t.updateCount}
            </span>
          )}
          <AvatarStack uids={t.assigneeIds} max={3} />
        </div>
      </div>
    </button>
  );
}

function DraggableCard({ task, onOpen }: { task: TaskDoc; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });
  return (
    <div
      ref={setNodeRef}
      style={
        transform
          ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
          : undefined
      }
      className={cn("touch-none", isDragging && "opacity-80")}
      {...attributes}
      {...listeners}
    >
      <TaskCard task={task} onOpen={onOpen} dragging={isDragging} />
    </div>
  );
}

function Column({
  status,
  children,
  count,
  onAdd,
}: {
  status: TaskStatus;
  children: React.ReactNode;
  count: number;
  onAdd?: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const m = TASK_STATUS_META[status];
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "bg-muted/40 flex min-h-48 w-72 shrink-0 flex-col rounded-xl border p-2 md:w-auto md:shrink",
        isOver && "border-primary bg-primary/5",
      )}
      aria-label={m.label}
    >
      <header className="flex items-center justify-between px-1 pb-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className={cn("size-2 rounded-full", m.dot)} />
          {m.label}
          <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
        </span>
        {onAdd && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Add task to ${m.label}`}
            onClick={onAdd}
          >
            <Plus />
          </Button>
        )}
      </header>
      <div className="flex flex-1 flex-col gap-2">{children}</div>
    </section>
  );
}

function Board({
  tasks,
  onMove,
  onOpen,
  onAdd,
}: {
  tasks: TaskDoc[];
  onMove: (t: TaskDoc, to: TaskStatus) => void;
  onOpen: (t: TaskDoc) => void;
  onAdd?: (s: TaskStatus) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const t = e.active.data.current?.task as TaskDoc | undefined;
    const to = e.over?.id as TaskStatus | undefined;
    if (t && to && TASK_STATUS_ORDER.includes(to)) onMove(t, to);
  };
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-5 md:overflow-visible">
        {TASK_STATUS_ORDER.map((s) => {
          const col = tasks.filter((t) => t.status === s);
          return (
            <Column
              key={s}
              status={s}
              count={col.length}
              onAdd={onAdd ? () => onAdd(s) : undefined}
            >
              {col.map((t) => (
                <DraggableCard key={t.id} task={t} onOpen={() => onOpen(t)} />
              ))}
              {col.length === 0 && (
                <p className="text-muted-foreground py-6 text-center text-xs">Drop tasks here</p>
              )}
            </Column>
          );
        })}
      </div>
    </DndContext>
  );
}

function ListView({
  tasks,
  onOpen,
  onAdd,
}: {
  tasks: TaskDoc[];
  onOpen: (t: TaskDoc) => void;
  onAdd?: (phaseId: string | null) => void;
}) {
  const { phases } = useProject();
  const today = dateKey();
  const groups = [
    ...phases.map((p) => ({
      id: p.id as string | null,
      name: p.name,
      items: tasks.filter((t) => t.phaseId === p.id),
    })),
    {
      id: null,
      name: "No phase",
      items: tasks.filter((t) => !t.phaseId || !phases.some((p) => p.id === t.phaseId)),
    },
  ].filter((g) => g.items.length > 0);
  if (groups.length === 0)
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        No tasks match these filters.
      </p>
    );
  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const done = g.items.filter((t) => t.status === "done").length;
        return (
          <section key={g.id ?? "none"} className="overflow-hidden rounded-xl border">
            <header className="bg-muted/40 flex items-center justify-between px-4 py-2">
              <h3 className="text-sm font-medium">
                {g.name}{" "}
                <span className="text-muted-foreground text-xs">
                  · {done}/{g.items.length} done
                </span>
              </h3>
              {onAdd && (
                <Button variant="ghost" size="xs" onClick={() => onAdd(g.id)}>
                  <Plus /> Add
                </Button>
              )}
            </header>
            <ul className="divide-y">
              {g.items.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(t)}
                    className="hover:bg-muted/40 grid w-full grid-cols-[110px_1fr_auto] items-center gap-3 px-4 py-2.5 text-left text-sm sm:grid-cols-[110px_1fr_90px_80px_auto]"
                  >
                    <TaskStatusBadge status={t.status} />
                    <span
                      className={cn(
                        "truncate",
                        t.status === "done" && "text-muted-foreground line-through",
                      )}
                    >
                      {t.title}
                    </span>
                    <span className="hidden sm:block">
                      <PriorityLabel priority={t.priority} />
                    </span>
                    <span className="hidden sm:block">
                      <DueChip due={t.dueDate} done={t.status === "done"} today={today} />
                    </span>
                    <AvatarStack uids={t.assigneeIds} max={3} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
