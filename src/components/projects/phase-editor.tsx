"use client";

import { useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, GripVertical, Lock, Plus, Scale, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { UserPicker } from "@/components/users/user-picker";
import { useCodeMasters } from "@/lib/hooks/use-firestore";
import { addDaysStr, daysBetween, equaliseWeights, weightsTotal } from "@/lib/progress";
import type { CodeMasterDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PhaseRow = {
  /** local key for React/dnd */
  rid: string;
  /** Firestore id for existing project phases */
  id?: string;
  key?: string;
  /** Phase master link — required before saving. */
  phaseMasterId?: string;
  phaseCode?: string;
  name: string;
  description: string;
  weight: number;
  days: number;
  checklist: string[];
  plannedStart?: string;
  plannedEnd?: string;
  ownerId?: string | null;
  /** existing phase whose dates are locked (use Change timeline) */
  locked?: boolean;
  statusLabel?: string;
};

let ridSeq = 0;
export const newRid = () => `r${Date.now().toString(36)}${(ridSeq++).toString(36)}`;

/** Re-lays phases after `from` end-to-end using their durations (unlocked rows only). */
export function reflow(rows: PhaseRow[], from = 0, start?: string): PhaseRow[] {
  const out = rows.map((r) => ({ ...r }));
  for (let i = Math.max(0, from); i < out.length; i++) {
    const r = out[i];
    if (r.locked) continue;
    const prevEnd = i > 0 ? out[i - 1].plannedEnd : undefined;
    const s =
      i === 0 ? (start ?? r.plannedStart) : prevEnd ? addDaysStr(prevEnd, 1) : r.plannedStart;
    if (!s) continue;
    r.plannedStart = s;
    r.plannedEnd = addDaysStr(s, Math.max(1, r.days) - 1);
  }
  return out;
}

type Mode = "template" | "wizard" | "edit";

export function PhaseEditor({
  rows,
  onChange,
  mode,
  memberIds,
  projectStart,
  showOwner = false,
}: {
  showOwner?: boolean;
  rows: PhaseRow[];
  onChange: (rows: PhaseRow[]) => void;
  mode: Mode;
  /** wizard: phase owners must be team members */
  memberIds?: string[];
  projectStart?: string;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const total = weightsTotal(rows);
  const showDates = mode !== "template";
  const masters = useCodeMasters("phases");

  const update = (rid: string, patch: Partial<PhaseRow>, reflowFrom?: boolean) => {
    const i = rows.findIndex((r) => r.rid === rid);
    let next = rows.map((r) => (r.rid === rid ? { ...r, ...patch } : r));
    if (reflowFrom && mode === "wizard")
      next = reflow(next, i + (patch.plannedStart ? 1 : 0), projectStart);
    onChange(next);
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = rows.findIndex((r) => r.rid === e.active.id);
    const to = rows.findIndex((r) => r.rid === e.over!.id);
    const moved = arrayMove(rows, from, to);
    onChange(mode === "wizard" ? reflow(moved, 0, projectStart) : moved);
  };

  const add = () => {
    const last = rows.at(-1);
    const start = last?.plannedEnd ? addDaysStr(last.plannedEnd, 1) : projectStart;
    onChange([
      ...rows,
      {
        rid: newRid(),
        name: "",
        description: "",
        weight: 0,
        days: 7,
        checklist: [],
        plannedStart: showDates ? start : undefined,
        plannedEnd: showDates && start ? addDaysStr(start, 6) : undefined,
        ownerId: null,
      },
    ]);
  };

  const [confirmRid, setConfirmRid] = useState<string | null>(null);
  const doRemove = (rid: string) => {
    const next = rows.filter((r) => r.rid !== rid);
    onChange(mode === "wizard" ? reflow(next, 0, projectStart) : next);
  };
  // Phases that were picked ask first; an empty new row goes straight away.
  const remove = (rid: string) =>
    rows.find((r) => r.rid === rid)?.phaseMasterId ? setConfirmRid(rid) : doRemove(rid);
  const confirmRow = rows.find((r) => r.rid === confirmRid);

  const equalise = () => {
    const ws = equaliseWeights(rows.length);
    onChange(rows.map((r, i) => ({ ...r, weight: ws[i] })));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Total weight</span>
          <Badge
            variant="outline"
            className={cn(
              "tabular-nums",
              total === 100
                ? "border-emerald-300 text-emerald-700 dark:text-emerald-400"
                : "border-red-300 text-red-700 dark:text-red-400",
            )}
            aria-live="polite"
          >
            {total}% {total === 100 ? "✓" : "— must be 100"}
          </Badge>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={equalise}
            disabled={rows.length === 0}
          >
            <Scale /> Equalise weights
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={add}>
            <Plus /> Add phase
          </Button>
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.map((r) => r.rid)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2">
            {rows.map((r, i) => (
              <SortableRow
                key={r.rid}
                row={r}
                index={i}
                mode={mode}
                memberIds={memberIds}
                canRemove={rows.length > 1}
                showOwner={showOwner}
                masters={masters.data}
                mastersLoading={masters.loading}
                usedMasters={rows.filter((x) => x.rid !== r.rid).map((x) => x.phaseMasterId)}
                onUpdate={update}
                onRemove={remove}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {rows.length === 0 && (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          No phases yet. Add the first one.
        </p>
      )}
      {!masters.loading && masters.data.length === 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          No phases in the Phase master yet. Add them under Admin → Master codes.
        </p>
      )}
      {confirmRow && (
        <ConfirmDelete
          open
          onOpenChange={(o) => !o && setConfirmRid(null)}
          title={`Remove phase “${confirmRow.name}”?`}
          description="Are you sure? The phase is taken out of this list. Nothing is saved until you press Save."
          confirmLabel="Remove phase"
          onConfirm={async () => doRemove(confirmRow.rid)}
        />
      )}
    </div>
  );
}

function SortableRow({
  row,
  index,
  mode,
  memberIds,
  canRemove,
  onUpdate,
  onRemove,
  showOwner,
  masters,
  mastersLoading,
  usedMasters,
}: {
  showOwner?: boolean;
  masters: CodeMasterDoc[];
  mastersLoading: boolean;
  usedMasters: (string | undefined)[];
  row: PhaseRow;
  index: number;
  mode: Mode;
  memberIds?: string[];
  canRemove: boolean;
  onUpdate: (rid: string, patch: Partial<PhaseRow>, reflow?: boolean) => void;
  onRemove: (rid: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.rid,
  });
  const [open, setOpen] = useState(false);
  const showDates = mode !== "template";
  const showDays = mode !== "edit";
  const datesLocked = mode === "edit" && row.locked;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("bg-card rounded-xl border", isDragging && "relative z-10 shadow-lg")}
    >
      <div className="flex flex-wrap items-center gap-2 p-2 md:flex-nowrap">
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground cursor-grab touch-none rounded p-1 active:cursor-grabbing"
          aria-label={`Reorder ${row.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <span className="text-muted-foreground w-5 text-xs tabular-nums">{index + 1}</span>
        <PhaseMasterPicker
          row={row}
          masters={masters}
          loading={mastersLoading}
          used={usedMasters}
          onPick={(m) =>
            onUpdate(row.rid, {
              phaseMasterId: m.id,
              phaseCode: m.code,
              name: m.name,
            })
          }
        />
        {row.statusLabel && (
          <Badge variant="secondary" className="shrink-0 font-normal">
            {row.statusLabel}
          </Badge>
        )}
        <div className="flex items-center gap-1">
          <Input
            aria-label="Weight %"
            type="number"
            min={0}
            max={100}
            value={Number.isFinite(row.weight) ? row.weight : 0}
            onChange={(e) => onUpdate(row.rid, { weight: Number(e.target.value) })}
            className="h-8 w-16 text-right tabular-nums"
          />
          <span className="text-muted-foreground text-xs">%</span>
        </div>
        {showDays && (
          <div className="flex items-center gap-1">
            <Input
              aria-label="Duration in days"
              type="number"
              min={1}
              value={row.days}
              onChange={(e) =>
                onUpdate(row.rid, { days: Math.max(1, Number(e.target.value) || 1) }, true)
              }
              className="h-8 w-16 text-right tabular-nums"
            />
            <span className="text-muted-foreground text-xs">days</span>
          </div>
        )}
        {showDates && (
          <div className="flex items-center gap-1">
            {datesLocked && (
              <Tooltip>
                <TooltipTrigger>
                  <Lock className="text-muted-foreground size-3.5" aria-label="Dates locked" />
                </TooltipTrigger>
                <TooltipContent>
                  Use “Change timeline” to move dates (a reason is required).
                </TooltipContent>
              </Tooltip>
            )}
            <Input
              aria-label="Planned start"
              type="date"
              value={row.plannedStart ?? ""}
              disabled={datesLocked}
              onChange={(e) => {
                const s = e.target.value;
                if (!s) return;
                const end =
                  row.plannedEnd && row.plannedEnd >= s
                    ? row.plannedEnd
                    : addDaysStr(s, Math.max(1, row.days) - 1);
                onUpdate(
                  row.rid,
                  { plannedStart: s, plannedEnd: end, days: daysBetween(s, end) + 1 },
                  true,
                );
              }}
              className="h-8 w-36"
            />
            <span className="text-muted-foreground text-xs">→</span>
            <Input
              aria-label="Planned end"
              type="date"
              value={row.plannedEnd ?? ""}
              min={row.plannedStart}
              disabled={datesLocked}
              onChange={(e) => {
                const end = e.target.value;
                if (!end || !row.plannedStart || end < row.plannedStart) return;
                onUpdate(
                  row.rid,
                  { plannedEnd: end, days: daysBetween(row.plannedStart, end) + 1 },
                  true,
                );
              }}
              className="h-8 w-36"
            />
          </div>
        )}
        {showOwner && (
          <UserPicker
            value={row.ownerId ?? null}
            onChange={(uid) => onUpdate(row.rid, { ownerId: uid })}
            restrictTo={memberIds}
            placeholder="Owner"
            allowClear
            className="h-8 w-40"
          />
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={open ? "Hide details" : "Show details"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${row.name}`}
          disabled={!canRemove}
          onClick={() => onRemove(row.rid)}
        >
          <Trash2 />
        </Button>
      </div>
      {open && (
        <div className="grid gap-3 border-t p-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">Description</span>
            <Textarea
              rows={3}
              value={row.description}
              onChange={(e) => onUpdate(row.rid, { description: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted-foreground text-xs">
              Deliverables checklist (one per line)
            </span>
            <Textarea
              rows={3}
              value={row.checklist.join("\n")}
              onChange={(e) =>
                onUpdate(row.rid, {
                  checklist: e.target.value
                    .split("\n")
                    .map((s) => s.trimStart())
                    .slice(0, 50),
                })
              }
            />
          </label>
        </div>
      )}
    </li>
  );
}

/** Phases are picked from the Phase master (Admin → Master codes); the code shows beside the name. */
function PhaseMasterPicker({
  row,
  masters,
  loading,
  used,
  onPick,
}: {
  row: PhaseRow;
  masters: CodeMasterDoc[];
  loading: boolean;
  used: (string | undefined)[];
  onPick: (m: CodeMasterDoc) => void;
}) {
  const options = masters.filter((m) => m.isActive || m.id === row.phaseMasterId);
  const current = masters.find((m) => m.id === row.phaseMasterId);
  return (
    <Select
      value={row.phaseMasterId ?? ""}
      onValueChange={(id) => {
        const m = masters.find((x) => x.id === id);
        if (m) onPick(m);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Phase"
        aria-invalid={!row.phaseMasterId}
        className="h-8 min-w-44 flex-1"
      >
        <SelectValue
          placeholder={
            loading ? "Loading phases…" : `Pick a phase${row.name ? ` (was “${row.name}”)` : ""}`
          }
        >
          {current ? (
            <span className="flex items-center gap-2">
              <span className="text-muted-foreground font-mono text-xs">{current.code}</span>
              {current.name}
            </span>
          ) : undefined}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((m) => (
          <SelectItem key={m.id} value={m.id} disabled={used.includes(m.id)}>
            <span className="text-muted-foreground font-mono text-xs">{m.code}</span>
            {m.name}
            {!m.isActive && <span className="text-muted-foreground text-xs">(inactive)</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Strips blank checklist lines before sending to the API. */
export const cleanChecklist = (c: string[]) => c.map((s) => s.trim()).filter(Boolean);
