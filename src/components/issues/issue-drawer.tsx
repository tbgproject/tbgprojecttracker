"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Loader2, Lock, Pencil, Play, RotateCcw, Send, Trash2 } from "lucide-react";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/components/auth/auth-provider";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { LinkChips } from "@/components/common/links";
import { UserAvatar } from "@/components/users/user-avatar";
import { UserPicker } from "@/components/users/user-picker";
import { api, errorMessage } from "@/lib/api/client";
import { fmtDate, fmtDateTime, fmtRelative, toDate } from "@/lib/dates";
import { useIssueComments, useIssueEvents } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { IssueAction } from "@/lib/schemas/issues";
import type { IssueDoc, PhaseDoc, ProjectDoc } from "@/lib/types";
import { ISSUE_STATUS_META, IssueStatusBadge, IssueTypeLabel, SeverityBadge } from "./issue-meta";

export type IssuePerms = {
  log: boolean;
  assign: boolean;
  resolve: boolean;
  close: boolean;
  delete: boolean;
};

export function IssueDrawer({
  issue,
  project,
  phases,
  perms,
  onOpenChange,
  onEdit,
}: {
  issue: IssueDoc | null;
  project: ProjectDoc;
  phases: PhaseDoc[];
  perms: IssuePerms;
  onOpenChange: (o: boolean) => void;
  onEdit: (i: IssueDoc) => void;
}) {
  return (
    <Sheet open={!!issue} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {issue && (
          <Body
            key={issue.id}
            issue={issue}
            project={project}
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

/** One-line history: "Opened by A · Assigned to B · Resolved by B · Closed by C" */
export function historyLine(x: IssueDoc, name: (u: string | null) => string) {
  const parts = [`Opened by ${name(x.reportedBy)}`];
  if (x.assigneeId) parts.push(`Assigned to ${name(x.assigneeId)}`);
  if (x.resolvedBy)
    parts.push(
      `Resolved by ${name(x.resolvedBy)}${x.resolutionNote ? ` — “${x.resolutionNote}”` : ""}`,
    );
  if (x.closedBy) parts.push(`Closed by ${name(x.closedBy)}`);
  if (x.status === "reopened") parts.push("Reopened");
  return parts.join(" · ");
}

function Body({
  issue: x,
  project,
  phases,
  perms,
  onEdit,
  onClose,
}: {
  issue: IssueDoc;
  project: ProjectDoc;
  phases: PhaseDoc[];
  perms: IssuePerms;
  onEdit: (i: IssueDoc) => void;
  onClose: () => void;
}) {
  const me = useMe();
  const dir = useDirectory();
  const events = useIssueEvents(project.id, x.id);
  const comments = useIssueComments(project.id, x.id);
  const [busy, setBusy] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<"resolve" | "close" | "reopen" | null>(null);
  const [note, setNote] = useState("");
  const [comment, setComment] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deletingComment, setDeletingComment] = useState<string | null>(null);
  const phase = phases.find((p) => p.id === x.phaseId);
  const open = ISSUE_STATUS_META[x.status].open;
  const isAssignee = x.assigneeId === me.id;
  const canComment = perms.log || perms.resolve || isAssignee;

  async function act(body: IssueAction, ok: string) {
    setBusy(body.action);
    try {
      await api(`/api/projects/${project.id}/issues/${x.id}/action`, { body });
      toast.success(ok);
      setNoteFor(null);
      setNote("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy("comment");
    try {
      await api(`/api/projects/${project.id}/issues/${x.id}/comments`, { body: { text: comment } });
      setComment("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("delete");
    try {
      await api(`/api/projects/${project.id}/issues/${x.id}`, { method: "DELETE" });
      toast.success(`Issue #${x.number} deleted.`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(null);
    }
  }

  const timeline = useMemo(() => {
    const items: {
      id: string;
      at: number;
      kind: "event" | "comment";
      actorId: string;
      node: React.ReactNode;
    }[] = [];
    for (const e of events.data) {
      const who = dir.name(e.actorId);
      const text =
        e.type === "logged"
          ? "logged this issue"
          : e.type === "assigned"
            ? e.to
              ? `assigned it to ${dir.name(e.to)}`
              : "removed the assignee"
            : e.type === "started"
              ? "started working on it"
              : e.type === "resolved"
                ? "resolved it"
                : e.type === "closed"
                  ? "closed it"
                  : e.type === "reopened"
                    ? "reopened it"
                    : `edited ${e.note ?? "details"}`;
      items.push({
        id: e.id,
        at: toDate(e.createdAt)?.getTime() ?? Number.MAX_SAFE_INTEGER,
        kind: "event",
        actorId: e.actorId,
        node: (
          <>
            <p className="text-xs">
              <span className="font-medium">{who}</span> {text}
            </p>
            {e.note && e.type !== "edited" && (
              <p className="bg-muted/50 mt-1 rounded-md p-2 text-xs whitespace-pre-wrap">
                {e.note}
              </p>
            )}
          </>
        ),
      });
    }
    for (const c of comments.data) {
      items.push({
        id: c.id,
        at: toDate(c.createdAt)?.getTime() ?? Number.MAX_SAFE_INTEGER,
        kind: "comment",
        actorId: c.authorId,
        node: (
          <>
            <p className="text-xs">
              <span className="font-medium">{dir.name(c.authorId)}</span>{" "}
              <span className="text-muted-foreground">commented</span>
              {perms.delete && (
                <button
                  type="button"
                  className="text-muted-foreground ml-2 hover:text-red-600"
                  onClick={() => setDeletingComment(c.id)}
                  aria-label="Delete comment"
                >
                  <Trash2 className="inline size-3" />
                </button>
              )}
            </p>
            <p className="mt-1 text-sm whitespace-pre-wrap">{c.text}</p>
          </>
        ),
      });
    }
    return items.sort((a, b) => a.at - b.at);
  }, [events.data, comments.data, dir, perms.delete]);

  return (
    <>
      <SheetHeader className="space-y-2">
        <SheetDescription>
          #{x.number} · {project.name}
          {phase ? ` · ${phase.name}` : ""}
        </SheetDescription>
        <SheetTitle className="text-lg leading-snug">{x.title}</SheetTitle>
        <div className="flex flex-wrap items-center gap-2">
          <IssueStatusBadge status={x.status} />
          <SeverityBadge severity={x.severity} />
          <IssueTypeLabel type={x.type} />
          <div className="ml-auto flex gap-1">
            {(perms.assign || (perms.log && x.reportedBy === me.id)) && (
              <Button variant="outline" size="sm" onClick={() => onEdit(x)}>
                <Pencil /> Edit
              </Button>
            )}
            {perms.delete && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete issue"
                onClick={() => setDeleting(true)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
        <p className="text-muted-foreground text-xs">{historyLine(x, dir.name)}</p>
      </SheetHeader>

      <div className="space-y-6 px-4 pb-6">
        <dl className="grid grid-cols-[110px_1fr] items-center gap-y-2 text-sm">
          <dt className="text-muted-foreground">Assignee</dt>
          <dd>
            {perms.assign && open ? (
              <UserPicker
                value={x.assigneeId}
                onChange={(uid) =>
                  act(
                    { action: "assign", assigneeId: uid },
                    uid ? `Assigned to ${dir.name(uid)}.` : "Unassigned.",
                  )
                }
                restrictTo={project.memberIds.filter((m) => project.memberRoles[m] !== "viewer")}
                placeholder="Unassigned"
                allowClear
                disabled={busy === "assign"}
                className="h-8"
              />
            ) : (
              <span>{x.assigneeId ? dir.name(x.assigneeId) : "Unassigned"}</span>
            )}
          </dd>
          <dt className="text-muted-foreground">Reported</dt>
          <dd>
            {dir.name(x.reportedBy)} ·{" "}
            <span title={fmtDateTime(x.createdAt)}>{fmtRelative(x.createdAt)}</span>
          </dd>
          {x.dueDate && (
            <>
              <dt className="text-muted-foreground">Due</dt>
              <dd>{fmtDate(x.dueDate)}</dd>
            </>
          )}
          {x.resolvedBy && (
            <>
              <dt className="text-muted-foreground">Resolved</dt>
              <dd>
                {dir.name(x.resolvedBy)} · {fmtDateTime(x.resolvedAt)}
              </dd>
            </>
          )}
          {x.closedBy && (
            <>
              <dt className="text-muted-foreground">Closed</dt>
              <dd>
                {dir.name(x.closedBy)} · {fmtDateTime(x.closedAt)}
              </dd>
            </>
          )}
        </dl>

        {x.description && <p className="text-sm whitespace-pre-wrap">{x.description}</p>}
        <LinkChips links={x.links} />
        {x.resolutionNote && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/5">
            <p className="mb-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              How it was resolved
            </p>
            <p className="whitespace-pre-wrap">{x.resolutionNote}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {open && x.status !== "in_progress" && (isAssignee || perms.resolve) && (
            <Button
              size="sm"
              variant="outline"
              disabled={!!busy}
              onClick={() => act({ action: "start" }, "Marked in progress.")}
            >
              {busy === "start" ? <Loader2 className="animate-spin" /> : <Play />} Start work
            </Button>
          )}
          {open && perms.resolve && (
            <Button size="sm" disabled={!!busy} onClick={() => setNoteFor("resolve")}>
              <CheckCircle2 /> Resolve
            </Button>
          )}
          {x.status !== "closed" && perms.close && (
            <Button
              size="sm"
              variant={x.status === "resolved" ? "default" : "outline"}
              disabled={!!busy}
              onClick={() => setNoteFor("close")}
            >
              <Lock /> Close
            </Button>
          )}
          {!open && perms.close && (
            <Button
              size="sm"
              variant="outline"
              disabled={!!busy}
              onClick={() => setNoteFor("reopen")}
            >
              <RotateCcw /> Reopen
            </Button>
          )}
        </div>

        <section className="space-y-3">
          <h3 className="text-sm font-medium">History & comments</h3>
          {events.loading || comments.loading ? (
            <Skeleton className="h-24" />
          ) : (
            <ol className="space-y-3 border-l pl-4">
              {timeline.map((t) => {
                const u = dir.byId.get(t.actorId);
                return (
                  <li key={`${t.kind}-${t.id}`} className="relative flex gap-2.5">
                    <span className="bg-background absolute top-0.5 -left-[25px]">
                      <UserAvatar
                        name={u?.fullName}
                        color={u?.avatarColor}
                        src={u?.photoURL}
                        size="sm"
                      />
                    </span>
                    <div className="min-w-0 flex-1 pl-2">
                      {t.node}
                      <p
                        className="text-muted-foreground text-[11px]"
                        title={
                          t.at === Number.MAX_SAFE_INTEGER ? undefined : fmtDateTime(new Date(t.at))
                        }
                      >
                        {t.at === Number.MAX_SAFE_INTEGER
                          ? "just now"
                          : fmtRelative(new Date(t.at))}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {canComment && (
            <form onSubmit={postComment} className="flex items-end gap-2">
              <Textarea
                rows={2}
                aria-label="Comment"
                placeholder="Add a comment…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void postComment(e);
                }}
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Post comment"
                disabled={!comment.trim() || busy === "comment"}
              >
                {busy === "comment" ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </form>
          )}
        </section>
      </div>

      <Dialog open={!!noteFor} onOpenChange={(o) => !o && setNoteFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {noteFor === "resolve"
                ? `Resolve #${x.number}`
                : noteFor === "close"
                  ? `Close #${x.number}`
                  : `Reopen #${x.number}`}
            </DialogTitle>
            <DialogDescription>
              {noteFor === "resolve"
                ? "Explain how it was fixed. The reporter is notified."
                : noteFor === "close"
                  ? "Closing confirms the issue is done. Add a note if useful."
                  : "Say why the issue needs more work."}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="issue-note">
              {noteFor === "close"
                ? "Note (optional)"
                : noteFor === "resolve"
                  ? "Resolution"
                  : "Reason"}
            </FieldLabel>
            <Textarea
              id="issue-note"
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                noteFor === "resolve"
                  ? "e.g. Fixed the font fallback, verified on Safari and iOS"
                  : noteFor === "reopen"
                    ? "e.g. Still happening on the contact page"
                    : "Optional"
              }
              autoFocus
            />
            {noteFor !== "close" && (
              <p className="text-muted-foreground text-xs">
                {noteFor === "resolve" ? "Required — the reporter sees this note." : "Required."}
              </p>
            )}
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNoteFor(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                !!busy ||
                (noteFor === "resolve" && note.trim().length < 2) ||
                (noteFor === "reopen" && note.trim().length < 2)
              }
              onClick={() =>
                noteFor === "resolve"
                  ? act({ action: "resolve", note }, `Issue #${x.number} resolved.`)
                  : noteFor === "close"
                    ? act({ action: "close", note }, `Issue #${x.number} closed.`)
                    : act({ action: "reopen", note }, `Issue #${x.number} reopened.`)
              }
            >
              {busy && <Loader2 className="animate-spin" />}
              {noteFor !== "close" && note.trim().length < 2
                ? "Add a note first"
                : noteFor === "resolve"
                  ? "Resolve issue"
                  : noteFor === "close"
                    ? "Close issue"
                    : "Reopen issue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!deletingComment}
        onOpenChange={(o) => !o && setDeletingComment(null)}
        title="Delete this comment?"
        description="The comment is removed from the issue."
        confirmLabel="Delete comment"
        successMessage="Comment deleted."
        onConfirm={() =>
          api(`/api/projects/${project.id}/issues/${x.id}/comments/${deletingComment}`, {
            method: "DELETE",
          })
        }
      />
      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete issue #{x.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its comments and history are removed. Consider closing it instead — closed issues keep
              their full record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={(e) => {
                e.preventDefault();
                void remove();
              }}
            >
              Delete issue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
