"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LinksEditor } from "@/components/common/links";
import { MultiUserPicker } from "@/components/users/multi-user-picker";
import { api, errorMessage } from "@/lib/api/client";
import { createTaskSchema, updateTaskSchema } from "@/lib/schemas/tasks";
import type { LinkRef, PhaseDoc, Priority, ProjectDoc, TaskDoc, TaskStatus } from "@/lib/types";
import { PRIORITY_META, TASK_STATUS_META, TASK_STATUS_ORDER } from "./task-meta";

const NONE = "__none";

export function TaskDialog({
  open,
  onOpenChange,
  project,
  phases,
  task,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: ProjectDoc;
  phases: PhaseDoc[];
  task?: TaskDoc | null;
  defaults?: { status?: TaskStatus; phaseId?: string | null };
  onSaved?: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <TaskDialogContent
          project={project}
          phases={phases}
          task={task ?? null}
          defaults={defaults}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  );
}

function TaskDialogContent({
  project,
  phases,
  task,
  defaults,
  onOpenChange,
  onSaved,
}: {
  project: ProjectDoc;
  phases: PhaseDoc[];
  task: TaskDoc | null;
  defaults?: { status?: TaskStatus; phaseId?: string | null };
  onOpenChange: (o: boolean) => void;
  onSaved?: (id: string) => void;
}) {
  const current = phases.find((p) => p.key === project.currentPhaseKey);
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [phaseId, setPhaseId] = useState<string | null>(
    task ? task.phaseId : (defaults?.phaseId ?? current?.id ?? null),
  );
  const [assigneeIds, setAssigneeIds] = useState<string[]>(task?.assigneeIds ?? []);
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? defaults?.status ?? "todo");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [startDate, setStartDate] = useState(task?.startDate ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [estimate, setEstimate] = useState(task?.estimateHours?.toString() ?? "");
  const [links, setLinks] = useState<LinkRef[]>(task?.links ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const members = project.memberIds.filter((m) => project.memberRoles[m] !== "viewer");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      title,
      description,
      phaseId,
      assigneeIds,
      priority,
      startDate: startDate || null,
      dueDate: dueDate || null,
      estimateHours: estimate === "" ? null : Number(estimate),
      links,
      ...(task ? {} : { status }),
    };
    const parsed = (task ? updateTaskSchema : createTaskSchema).safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[i.path.join(".")] ??= i.message;
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      if (task) {
        await api(`/api/projects/${project.id}/tasks/${task.id}`, {
          method: "PATCH",
          body: parsed.data,
        });
        toast.success("Task updated.");
        onSaved?.(task.id);
      } else {
        const r = await api<{ id: string }>(`/api/projects/${project.id}/tasks`, {
          body: parsed.data,
        });
        toast.success("Task created.");
        onSaved?.(r.id);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{task ? "Edit task" : "New task"}</DialogTitle>
        <DialogDescription>{project.name}</DialogDescription>
      </DialogHeader>
      <form id="task-form" onSubmit={save} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.title}>
            <FieldLabel htmlFor="t-title">Title</FieldLabel>
            <Input
              id="t-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
            <FieldError errors={[errors.title ? { message: errors.title } : undefined]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="t-desc">Description</FieldLabel>
            <Textarea
              id="t-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="t-phase">Phase</FieldLabel>
              <Select
                value={phaseId ?? NONE}
                onValueChange={(v) => setPhaseId(v === NONE ? null : v)}
              >
                <SelectTrigger id="t-phase" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No phase</SelectItem>
                  {phases.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {!task && (
              <Field>
                <FieldLabel htmlFor="t-status">Status</FieldLabel>
                <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
                  <SelectTrigger id="t-status" className="w-full">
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
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="t-priority">Priority</FieldLabel>
              <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                <SelectTrigger id="t-priority" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PRIORITY_META) as Priority[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {PRIORITY_META[p].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <FieldLabel>Assignees</FieldLabel>
            <MultiUserPicker value={assigneeIds} onChange={setAssigneeIds} restrictTo={members} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="t-start">Start date</FieldLabel>
              <Input
                id="t-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Field>
            <Field data-invalid={!!errors.dueDate}>
              <FieldLabel htmlFor="t-due">Due date</FieldLabel>
              <Input
                id="t-due"
                type="date"
                value={dueDate}
                min={startDate || undefined}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <FieldError errors={[errors.dueDate ? { message: errors.dueDate } : undefined]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="t-est">Estimate (hours)</FieldLabel>
              <Input
                id="t-est"
                type="number"
                min={0}
                step={0.5}
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel>Links</FieldLabel>
            <LinksEditor value={links} onChange={setLinks} max={20} />
          </Field>
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="task-form" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {task ? "Save task" : "Create task"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
