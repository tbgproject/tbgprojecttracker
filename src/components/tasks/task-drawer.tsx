"use client";

import { useState } from "react";
import { CalendarDays, Clock, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/components/auth/auth-provider";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { LinkChips } from "@/components/common/links";
import { UserName } from "@/components/users/avatar-stack";
import { UserAvatar } from "@/components/users/user-avatar";
import { api, errorMessage } from "@/lib/api/client";
import { dateKey, fmtDate, fmtDateTime, fmtRelative } from "@/lib/dates";
import { useTaskUpdates } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { PhaseDoc, TaskDoc, TaskStatus } from "@/lib/types";
import { PostUpdateForm } from "./post-update-form";
import {
  DueChip,
  PriorityLabel,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  TaskStatusBadge,
} from "./task-meta";

export type TaskPerms = { editAny: boolean; updateOwn: boolean; create: boolean; delete: boolean };

export function canWorkOn(task: TaskDoc, perms: TaskPerms, uid: string) {
  return perms.editAny || (perms.updateOwn && task.assigneeIds.includes(uid));
}
export function canEditDetails(task: TaskDoc, perms: TaskPerms, uid: string) {
  return perms.editAny || (perms.create && task.createdBy === uid);
}

export function TaskDrawer({
  task,
  phases,
  perms,
  onOpenChange,
  onEdit,
}: {
  task: TaskDoc | null;
  phases: PhaseDoc[];
  perms: TaskPerms;
  onOpenChange: (o: boolean) => void;
  onEdit: (t: TaskDoc) => void;
}) {
  return (
    <Sheet open={!!task} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {task && (
          <DrawerBody
            key={task.id}
            task={task}
            phases={phases}
            perms={perms}
            onEdit={onEdit}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({
  task: t,
  phases,
  perms,
  onEdit,
  onClose,
}: {
  task: TaskDoc;
  phases: PhaseDoc[];
  perms: TaskPerms;
  onEdit: (t: TaskDoc) => void;
  onClose: () => void;
}) {
  const me = useMe();
  const dir = useDirectory();
  const updates = useTaskUpdates(t.projectId, t.id);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingUpdate, setDeletingUpdate] = useState<string | null>(null);
  const phase = phases.find((p) => p.id === t.phaseId);
  const work = canWorkOn(t, perms, me.id);
  const today = dateKey();

  async function setStatus(s: TaskStatus) {
    setBusy(true);
    try {
      await api(`/api/projects/${t.projectId}/tasks/${t.id}/status`, { body: { status: s } });
      toast.success(`Moved to ${TASK_STATUS_META[s].label}.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/projects/${t.projectId}/tasks/${t.id}`, { method: "DELETE" });
      toast.success("Task deleted.");
      setDeleting(false);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <>
      <SheetHeader className="space-y-2">
        <SheetDescription>
          {t.projectName}
          {phase ? ` · ${phase.name}` : ""}
        </SheetDescription>
        <SheetTitle className="text-lg leading-snug">{t.title}</SheetTitle>
        <div className="flex flex-wrap items-center gap-2">
          {work ? (
            <Select
              value={t.status}
              onValueChange={(v) => setStatus(v as TaskStatus)}
              disabled={busy}
            >
              <SelectTrigger size="sm" className="w-36" aria-label="Status">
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
          ) : (
            <TaskStatusBadge status={t.status} />
          )}
          <PriorityLabel priority={t.priority} />
          <div className="ml-auto flex gap-1">
            {canEditDetails(t, perms, me.id) && (
              <Button variant="outline" size="sm" onClick={() => onEdit(t)}>
                <Pencil /> Edit
              </Button>
            )}
            {perms.delete && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete task"
                onClick={() => setDeleting(true)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
      </SheetHeader>

      <div className="space-y-6 px-4 pb-6">
        <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">Assignees</dt>
          <dd className="flex flex-wrap gap-2">
            {t.assigneeIds.length ? (
              t.assigneeIds.map((u) => <UserName key={u} uid={u} />)
            ) : (
              <span className="text-muted-foreground">Unassigned</span>
            )}
          </dd>
          <dt className="text-muted-foreground flex items-center gap-1.5">
            <CalendarDays className="size-3.5" /> Dates
          </dt>
          <dd>
            {t.startDate ? fmtDate(t.startDate) : "—"} →{" "}
            {t.dueDate ? fmtDate(t.dueDate) : "no due date"}{" "}
            <DueChip due={t.dueDate} done={t.status === "done"} today={today} />
          </dd>
          <dt className="text-muted-foreground flex items-center gap-1.5">
            <Clock className="size-3.5" /> Hours
          </dt>
          <dd>
            {t.hoursLogged ?? 0}h logged{t.estimateHours ? ` of ${t.estimateHours}h estimate` : ""}
          </dd>
          {t.completedAt && (
            <>
              <dt className="text-muted-foreground">Completed</dt>
              <dd>
                {fmtDate(t.completedAt)} by {dir.name(t.completedBy)}
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Created by</dt>
          <dd>
            {dir.name(t.createdBy)} · {fmtRelative(t.createdAt)}
          </dd>
        </dl>

        {t.description && <p className="text-sm whitespace-pre-wrap">{t.description}</p>}
        <LinkChips links={t.links} />

        <section className="space-y-3">
          <h3 className="text-sm font-medium">
            Work updates {t.updateCount ? `· ${t.updateCount}` : ""}
          </h3>
          {work && <PostUpdateForm task={t} />}
          {updates.loading ? (
            <Skeleton className="h-20" />
          ) : updates.error ? (
            <p className="text-destructive text-sm">Couldn&apos;t load updates.</p>
          ) : updates.data.length === 0 ? (
            <p className="text-muted-foreground text-sm">No updates yet.</p>
          ) : (
            <ol className="space-y-4">
              {updates.data.map((u) => {
                const a = dir.byId.get(u.authorId);
                return (
                  <li key={u.id} className="flex gap-3">
                    <UserAvatar
                      name={a?.fullName}
                      color={a?.avatarColor}
                      src={a?.photoURL}
                      size="sm"
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs">
                        <span className="font-medium">{a?.fullName ?? "Someone"}</span>{" "}
                        <span className="text-muted-foreground" title={fmtDateTime(u.createdAt)}>
                          {u.createdAt ? fmtRelative(u.createdAt) : "just now"}
                        </span>
                        {u.hoursSpent ? (
                          <span className="text-muted-foreground"> · {u.hoursSpent}h</span>
                        ) : null}
                        {perms.delete && (
                          <button
                            type="button"
                            className="text-muted-foreground ml-2 hover:text-red-600"
                            onClick={() => setDeletingUpdate(u.id)}
                            aria-label="Delete this update"
                          >
                            <Trash2 className="inline size-3" />
                          </button>
                        )}
                      </p>
                      <p className="text-sm whitespace-pre-wrap">{u.text}</p>
                      {u.statusChange && (
                        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                          Status <TaskStatusBadge status={u.statusChange.from} /> →{" "}
                          <TaskStatusBadge status={u.statusChange.to} />
                        </p>
                      )}
                      <LinkChips links={u.links} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <ConfirmDelete
        open={!!deletingUpdate}
        onOpenChange={(o) => !o && setDeletingUpdate(null)}
        title="Delete this work update?"
        description="Its hours are removed from the task total."
        confirmLabel="Delete update"
        successMessage="Update deleted."
        onConfirm={() =>
          api(`/api/projects/${t.projectId}/tasks/${t.id}/updates/${deletingUpdate}`, {
            method: "DELETE",
          })
        }
      />
      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              “{t.title}” and its {t.updateCount ?? 0} work update(s) will be removed. The activity
              log keeps a record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void remove();
              }}
            >
              {busy && <Loader2 className="animate-spin" />} Delete task
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
