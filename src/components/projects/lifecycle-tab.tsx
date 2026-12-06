"use client";

import { useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  History,
  ListOrdered,
  Loader2,
  Play,
  RotateCcw,
  SkipForward,
} from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/components/auth/auth-provider";
import { UserName } from "@/components/users/avatar-stack";
import { UserPicker } from "@/components/users/user-picker";
import { api, errorMessage } from "@/lib/api/client";
import { dateKey, fmtDate, fmtDateTime, fmtRelative } from "@/lib/dates";
import { useTimelineChanges } from "@/lib/hooks/use-firestore";
import { addDaysStr, daysBetween, weightsTotal } from "@/lib/progress";
import { editPhasesSchema, timelineChangeSchema } from "@/lib/schemas/lifecycle";
import type { PhaseDoc, PhaseStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./badges";
import { Gantt } from "./gantt";
import { cleanChecklist, newRid, PhaseEditor, type PhaseRow } from "./phase-editor";
import { useProject } from "./project-context";

const STATUS_META: Record<PhaseStatus, { label: string; className: string }> = {
  not_started: { label: "Not started", className: "text-muted-foreground" },
  in_progress: { label: "In progress", className: "border-primary/40 bg-primary/10 text-primary" },
  completed: {
    label: "Completed",
    className:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
  },
  skipped: { label: "Skipped", className: "text-muted-foreground line-through" },
};

async function phaseAction(pid: string, phaseId: string, action: string, body: unknown = {}) {
  return api<{ ok: boolean; started?: string | null }>(
    `/api/projects/${pid}/phases/${phaseId}/${action}`,
    { body },
  );
}

export function LifecycleTab() {
  const { project, phases, phasesLoading, canDo } = useProject();
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const today = dateKey();

  if (phasesLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Timeline</CardTitle>
            <CardDescription>
              Baseline end {fmtDate(project.baselineEndDate)} · plan{" "}
              {fmtDate(project.plannedEndDate)} · forecast {fmtDate(project.forecastEndDate)}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            {canDo("lifecycle", "editPhases") && (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <ListOrdered /> Edit phases
              </Button>
            )}
            {canDo("lifecycle", "changeTimeline") && (
              <Button variant="outline" size="sm" onClick={() => setTimelineOpen(true)}>
                <CalendarClock /> Change timeline
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          <Gantt phases={phases} today={today} />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Phases</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {phases.map((p, i) => (
            <PhaseCard key={p.id} phase={p} index={i} phases={phases} />
          ))}
        </div>
      </section>

      <TimelineHistory />

      <TimelineDialog open={timelineOpen} onOpenChange={setTimelineOpen} />
      <EditPhasesDialog open={editOpen} onOpenChange={setEditOpen} />
    </div>
  );
}

function PhaseCard({
  phase: p,
  index,
  phases,
}: {
  phase: PhaseDoc;
  index: number;
  phases: PhaseDoc[];
}) {
  const { project, canDo } = useProject();
  const [busy, setBusy] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [manual, setManual] = useState<number | null>(null);
  const me = useMe();
  const isOwner = !!p.ownerId && p.ownerId === me.id;
  const canRun = canDo("lifecycle", "complete");
  const canEdit = canDo("lifecycle", "editPhases");
  const today = dateKey();
  const slip = daysBetween(p.baselineEnd, p.plannedEnd);
  const overdue =
    (p.status === "in_progress" || p.status === "not_started") && today > p.plannedEnd;
  const anotherInProgress = phases.some((x) => x.id !== p.id && x.status === "in_progress");

  async function run(action: string, body?: unknown, ok?: string) {
    setBusy(action);
    try {
      await phaseAction(project.id, p.id, action, body);
      if (ok) toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function setOwner(uid: string | null) {
    setBusy("owner");
    try {
      await api(`/api/projects/${project.id}/phases/${p.id}`, {
        method: "PATCH",
        body: { ownerId: uid },
      });
      toast.success(uid ? "Owner assigned." : "Owner cleared.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function saveManual() {
    if (manual === null) return;
    setBusy("manual");
    try {
      await api(`/api/projects/${project.id}/phases/${p.id}`, {
        method: "PATCH",
        body: { manualProgress: manual },
      });
      toast.success("Progress updated.");
      setManual(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const checkable = canRun || isOwner;

  return (
    <Card
      className={cn(
        p.status === "in_progress" && "border-primary/40",
        p.status === "skipped" && "opacity-70",
      )}
    >
      <CardContent className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs">
              Phase {index + 1} · weight {p.weight}%
            </p>
            <h3 className={cn("font-medium", p.status === "skipped" && "line-through")}>
              {p.name}
            </h3>
            {p.description && (
              <p className="text-muted-foreground mt-0.5 text-xs">{p.description}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Badge variant="outline" className={STATUS_META[p.status].className}>
              {STATUS_META[p.status].label}
            </Badge>
            {overdue && (
              <Badge variant="outline" className="border-red-300 text-red-700 dark:text-red-400">
                Overdue
              </Badge>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <dt className="text-muted-foreground">Planned</dt>
          <dd>
            {fmtDate(p.plannedStart)} – {fmtDate(p.plannedEnd)}
            {slip !== 0 && (
              <span
                className={cn(
                  "ml-1 font-medium",
                  slip > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600",
                )}
              >
                ({slip > 0 ? "+" : ""}
                {slip}d)
              </span>
            )}
          </dd>
          {slip !== 0 && (
            <>
              <dt className="text-muted-foreground">Baseline</dt>
              <dd>
                {fmtDate(p.baselineStart)} – {fmtDate(p.baselineEnd)}
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Actual</dt>
          <dd>
            {p.actualStart
              ? `${fmtDate(p.actualStart)} – ${p.actualEnd ? fmtDate(p.actualEnd) : "ongoing"}`
              : "—"}
          </dd>
          <dt className="text-muted-foreground self-center">Owner</dt>
          <dd>
            {canEdit && p.status !== "completed" ? (
              <UserPicker
                value={p.ownerId}
                onChange={setOwner}
                restrictTo={project.memberIds.filter((m) => project.memberRoles[m] !== "viewer")}
                placeholder="No owner"
                allowClear
                disabled={busy === "owner"}
                className="h-7 text-xs"
              />
            ) : (
              <UserName uid={p.ownerId} />
            )}
          </dd>
        </dl>

        {p.status !== "skipped" && (
          <div className="space-y-1.5">
            <ProgressBar value={p.progress} />
            {p.status === "in_progress" && p.tasksTotal === 0 && (canRun || isOwner) && (
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={manual ?? p.manualProgress}
                  onChange={(e) => setManual(Number(e.target.value))}
                  aria-label={`Manual progress for ${p.name}`}
                  className="accent-primary flex-1"
                />
                <span className="w-9 text-right text-xs tabular-nums">
                  {manual ?? p.manualProgress}%
                </span>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={manual === null || busy === "manual"}
                  onClick={saveManual}
                >
                  Save
                </Button>
              </div>
            )}
            {p.tasksTotal > 0 && (
              <p className="text-muted-foreground text-xs">
                {p.tasksDone} of {p.tasksTotal} tasks done
              </p>
            )}
          </div>
        )}

        {p.checklist.length > 0 && (
          <ul className="space-y-1.5 rounded-lg border p-3">
            {p.checklist.map((item) => (
              <li key={item.id} className="flex items-start gap-2 text-sm">
                <Checkbox
                  id={`${p.id}-${item.id}`}
                  checked={item.done}
                  disabled={!checkable || busy === `c-${item.id}` || p.status === "skipped"}
                  onCheckedChange={(c) => {
                    setBusy(`c-${item.id}`);
                    phaseAction(project.id, p.id, "checklist", {
                      itemId: item.id,
                      done: c === true,
                    })
                      .catch((e) => toast.error(errorMessage(e)))
                      .finally(() => setBusy(null));
                  }}
                  className="mt-0.5"
                />
                <label
                  htmlFor={`${p.id}-${item.id}`}
                  className={cn("flex-1", item.done && "text-muted-foreground line-through")}
                >
                  {item.text}
                  {item.done && item.doneBy && (
                    <span className="text-muted-foreground ml-1 text-xs no-underline">
                      · {fmtDate(item.doneAt)}
                    </span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}

        {p.signOffNote && (
          <p className="bg-muted/50 rounded-lg p-3 text-xs">
            <span className="font-medium">Sign-off:</span> {p.signOffNote}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {p.status === "not_started" && canRun && (
            <Button
              size="sm"
              onClick={() => run("start", {}, `${p.name} started.`)}
              disabled={!!busy}
              title={
                anotherInProgress ? "Another phase is in progress — phases can overlap." : undefined
              }
            >
              {busy === "start" ? <Loader2 className="animate-spin" /> : <Play />} Start
            </Button>
          )}
          {(p.status === "in_progress" || p.status === "not_started") && canRun && (
            <Button
              size="sm"
              variant={p.status === "in_progress" ? "default" : "outline"}
              onClick={() => setCompleting(true)}
              disabled={!!busy}
            >
              <CheckCircle2 /> Complete
            </Button>
          )}
          {(p.status === "not_started" || p.status === "in_progress") && canEdit && (
            <Button size="sm" variant="ghost" onClick={() => setSkipping(true)} disabled={!!busy}>
              <SkipForward /> Skip
            </Button>
          )}
          {(p.status === "completed" || p.status === "skipped") && canRun && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => run("reopen", {}, `${p.name} reopened.`)}
              disabled={!!busy}
            >
              {busy === "reopen" ? <Loader2 className="animate-spin" /> : <RotateCcw />} Reopen
            </Button>
          )}
        </div>
      </CardContent>

      <CompleteDialog open={completing} onOpenChange={setCompleting} phase={p} phases={phases} />
      <AlertDialog open={skipping} onOpenChange={setSkipping}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Skip {p.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its {p.weight}% weight will be spread proportionally over the other phases. You can
              reopen it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setSkipping(false);
                void run("skip", {}, `${p.name} skipped.`);
              }}
            >
              Skip phase
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function CompleteDialog({
  open,
  onOpenChange,
  phase,
  phases,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  phase: PhaseDoc;
  phases: PhaseDoc[];
}) {
  const { project } = useProject();
  const [note, setNote] = useState("");
  const [startNext, setStartNext] = useState(true);
  const [saving, setSaving] = useState(false);
  const idx = phases.findIndex((p) => p.id === phase.id);
  const next = phases.slice(idx + 1).find((p) => p.status === "not_started");
  const open_items = phase.checklist.filter((c) => !c.done).length;

  async function confirm() {
    setSaving(true);
    try {
      const r = await phaseAction(project.id, phase.id, "complete", {
        note,
        startNext: !!next && startNext,
      });
      toast.success(
        r.started ? `${phase.name} completed. ${r.started} started.` : `${phase.name} completed.`,
      );
      setNote("");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Complete {phase.name}</DialogTitle>
          <DialogDescription>
            Sets today as the actual end date and notifies the team.
          </DialogDescription>
        </DialogHeader>
        {open_items > 0 && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            {open_items} deliverable{open_items > 1 ? "s are" : " is"} not ticked yet.
          </p>
        )}
        <Field>
          <FieldLabel htmlFor="signoff">Sign-off note (optional)</FieldLabel>
          <Textarea
            id="signoff"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Vendor shortlist approved by MD"
          />
        </Field>
        {next && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={startNext} onCheckedChange={(c) => setStartNext(c === true)} />
            Start the next phase ({next.name}) now
          </label>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Complete phase
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TimelineDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { phases } = useProject();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TimelineContent
          key={phases.map((p) => p.plannedStart + p.plannedEnd).join()}
          onOpenChange={onOpenChange}
        />
      )}
    </Dialog>
  );
}

function TimelineContent({ onOpenChange }: { onOpenChange: (o: boolean) => void }) {
  const { project, phases } = useProject();
  const [dates, setDates] = useState(() =>
    Object.fromEntries(phases.map((p) => [p.id, { s: p.plannedStart, e: p.plannedEnd }])),
  );
  const [cascade, setCascade] = useState(true);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const changed = phases.filter(
    (p) => dates[p.id].s !== p.plannedStart || dates[p.id].e !== p.plannedEnd,
  );

  function setPhase(id: string, s: string, e: string) {
    setDates((d) => {
      const next = { ...d, [id]: { s, e } };
      if (!cascade) return next;
      // Shift every later phase by how much this phase's end moved.
      const i = phases.findIndex((p) => p.id === id);
      const delta = daysBetween(d[id].e, e);
      if (delta === 0) return next;
      for (const p of phases.slice(i + 1)) {
        if (p.status === "completed" || p.status === "skipped") continue;
        next[p.id] = { s: addDaysStr(d[p.id].s, delta), e: addDaysStr(d[p.id].e, delta) };
      }
      return next;
    });
  }

  async function save() {
    const body = {
      reason,
      changes: changed.map((p) => ({
        phaseId: p.id,
        plannedStart: dates[p.id].s,
        plannedEnd: dates[p.id].e,
      })),
    };
    const r = timelineChangeSchema.safeParse(body);
    if (!r.success) {
      toast.error(r.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      await api(`/api/projects/${project.id}/timeline`, { body: r.data });
      toast.success("Timeline updated.");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>Change timeline</DialogTitle>
        <DialogDescription>
          The baseline is kept, so the Gantt shows the original plan against the new one. A reason
          is required.
        </DialogDescription>
      </DialogHeader>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={cascade} onCheckedChange={(c) => setCascade(c === true)} />
        Move later phases by the same number of days
      </label>
      <div className="divide-y rounded-xl border">
        {phases.map((p) => {
          const d = dates[p.id];
          const moved = d.s !== p.plannedStart || d.e !== p.plannedEnd;
          return (
            <div
              key={p.id}
              className={cn(
                "grid items-center gap-2 p-2 sm:grid-cols-[1fr_auto_auto]",
                moved && "bg-amber-50/60 dark:bg-amber-500/5",
              )}
            >
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-muted-foreground text-xs">
                  was {fmtDate(p.plannedStart)} – {fmtDate(p.plannedEnd)}
                </p>
              </div>
              <Input
                type="date"
                aria-label={`${p.name} start`}
                value={d.s}
                className="h-8 w-38"
                onChange={(e) =>
                  e.target.value &&
                  setPhase(p.id, e.target.value, d.e < e.target.value ? e.target.value : d.e)
                }
              />
              <Input
                type="date"
                aria-label={`${p.name} end`}
                value={d.e}
                min={d.s}
                className="h-8 w-38"
                onChange={(e) =>
                  e.target.value && e.target.value >= d.s && setPhase(p.id, d.s, e.target.value)
                }
              />
            </div>
          );
        })}
      </div>
      <Field>
        <FieldLabel htmlFor="tl-reason">Reason for the change</FieldLabel>
        <Textarea
          id="tl-reason"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Vendor needs two more weeks for the CMS integration"
        />
        <FieldDescription>Saved in the timeline history and the activity log.</FieldDescription>
      </Field>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          onClick={save}
          disabled={saving || changed.length === 0 || reason.trim().length < 5}
        >
          {saving && <Loader2 className="animate-spin" />}
          Save{" "}
          {changed.length > 0
            ? `${changed.length} change${changed.length > 1 ? "s" : ""}`
            : "changes"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function EditPhasesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <EditPhasesContent onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

const STATUS_SHORT: Record<PhaseStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  skipped: "Skipped",
};

function EditPhasesContent({ onOpenChange }: { onOpenChange: (o: boolean) => void }) {
  const { project, phases } = useProject();
  const [rows, setRows] = useState<PhaseRow[]>(() =>
    phases.map((p) => ({
      rid: newRid(),
      id: p.id,
      key: p.key,
      phaseMasterId: p.phaseMasterId ?? undefined,
      phaseCode: p.phaseCode ?? undefined,
      name: p.name,
      description: p.description,
      weight: p.weight,
      days: daysBetween(p.plannedStart, p.plannedEnd) + 1,
      checklist: p.checklist.map((c) => c.text),
      plannedStart: p.plannedStart,
      plannedEnd: p.plannedEnd,
      locked: true,
      statusLabel: STATUS_SHORT[p.status],
    })),
  );
  const [saving, setSaving] = useState(false);

  async function save() {
    const body = {
      phases: rows.map((r) => ({
        id: r.id,
        phaseMasterId: r.phaseMasterId ?? "",
        name: r.name,
        description: r.description,
        weight: r.weight,
        plannedStart: r.plannedStart ?? "",
        plannedEnd: r.plannedEnd ?? "",
        checklist: cleanChecklist(r.checklist),
      })),
    };
    const parsed = editPhasesSchema.safeParse(body);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message);
      return;
    }
    setSaving(true);
    try {
      await api(`/api/projects/${project.id}/phases`, { method: "PUT", body: parsed.data });
      toast.success("Phases updated.");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>Edit phases</DialogTitle>
        <DialogDescription>
          Rename, reorder, reweight, add or remove phases. Existing phases keep their status and
          dates; use “Change timeline” to move dates. New phases get their own dates.
        </DialogDescription>
      </DialogHeader>
      <PhaseEditor rows={rows} onChange={setRows} mode="edit" projectStart={project.startDate} />
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button onClick={save} disabled={saving || weightsTotal(rows) !== 100}>
          {saving && <Loader2 className="animate-spin" />}
          Save phases
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function TimelineHistory() {
  const { project } = useProject();
  const tl = useTimelineChanges(project.id);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4" /> Timeline changes
        </CardTitle>
      </CardHeader>
      <CardContent>
        {tl.loading ? (
          <Skeleton className="h-16" />
        ) : tl.error ? (
          <p className="text-destructive text-sm">
            Couldn&apos;t load the history: {tl.error.message}
          </p>
        ) : tl.data.length === 0 ? (
          <p className="text-muted-foreground text-sm">No changes since the baseline was set.</p>
        ) : (
          <ol className="space-y-4">
            {tl.data.map((c) => (
              <li key={c.id} className="space-y-1.5 border-l-2 pl-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <UserName uid={c.actorId} className="font-medium" />
                  <span className="text-muted-foreground text-xs" title={fmtDateTime(c.createdAt)}>
                    {fmtRelative(c.createdAt)}
                  </span>
                </div>
                <p className="text-sm">“{c.reason}”</p>
                <ul className="text-muted-foreground space-y-0.5 text-xs">
                  {c.changes.map((ch) => {
                    const d = daysBetween(ch.oldEnd, ch.newEnd);
                    return (
                      <li key={ch.phaseId}>
                        <span className="text-foreground">{ch.phaseName}</span>:{" "}
                        {fmtDate(ch.oldStart)} – {fmtDate(ch.oldEnd)} → {fmtDate(ch.newStart)} –{" "}
                        {fmtDate(ch.newEnd)}
                        {d !== 0 && (
                          <span
                            className={cn(
                              "ml-1 font-medium",
                              d > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600",
                            )}
                          >
                            ({d > 0 ? "+" : ""}
                            {d}d)
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
