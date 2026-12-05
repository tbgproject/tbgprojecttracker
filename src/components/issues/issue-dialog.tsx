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
import { UserPicker } from "@/components/users/user-picker";
import { api, errorMessage } from "@/lib/api/client";
import {
  createIssueSchema,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  updateIssueSchema,
} from "@/lib/schemas/issues";
import type {
  IssueDoc,
  IssueSeverity,
  IssueType,
  LinkRef,
  PhaseDoc,
  ProjectDoc,
} from "@/lib/types";
import { ISSUE_TYPE_META, SEVERITY_META } from "./issue-meta";

const NONE = "__none";

export function IssueDialog({
  open,
  onOpenChange,
  project,
  phases,
  issue,
  canAssign,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: ProjectDoc;
  phases: PhaseDoc[];
  issue?: IssueDoc | null;
  canAssign: boolean;
  onSaved?: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <Content {...{ project, phases, issue: issue ?? null, canAssign, onOpenChange, onSaved }} />
      )}
    </Dialog>
  );
}

function Content({
  project,
  phases,
  issue,
  canAssign,
  onOpenChange,
  onSaved,
}: {
  project: ProjectDoc;
  phases: PhaseDoc[];
  issue: IssueDoc | null;
  canAssign: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved?: (id: string) => void;
}) {
  const current = phases.find((p) => p.key === project.currentPhaseKey);
  const [title, setTitle] = useState(issue?.title ?? "");
  const [description, setDescription] = useState(issue?.description ?? "");
  const [type, setType] = useState<IssueType>(issue?.type ?? "bug");
  const [severity, setSeverity] = useState<IssueSeverity>(issue?.severity ?? "medium");
  const [phaseId, setPhaseId] = useState<string | null>(
    issue ? issue.phaseId : (current?.id ?? null),
  );
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState(issue?.dueDate ?? "");
  const [links, setLinks] = useState<LinkRef[]>(issue?.links ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const base = { title, description, type, severity, phaseId, dueDate: dueDate || null, links };
    const parsed = issue
      ? updateIssueSchema.safeParse(base)
      : createIssueSchema.safeParse({ ...base, assigneeId });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[i.path.join(".")] ??= i.message;
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      if (issue) {
        await api(`/api/projects/${project.id}/issues/${issue.id}`, {
          method: "PATCH",
          body: parsed.data,
        });
        toast.success(`Issue #${issue.number} updated.`);
        onSaved?.(issue.id);
      } else {
        const r = await api<{ id: string; number: number }>(`/api/projects/${project.id}/issues`, {
          body: parsed.data,
        });
        toast.success(`Issue #${r.number} logged.`);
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
        <DialogTitle>{issue ? `Edit issue #${issue.number}` : "Log an issue"}</DialogTitle>
        <DialogDescription>{project.name}</DialogDescription>
      </DialogHeader>
      <form id="issue-form" onSubmit={save} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errors.title}>
            <FieldLabel htmlFor="i-title">Title</FieldLabel>
            <Input
              id="i-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              placeholder="e.g. Login page breaks on Safari"
            />
            <FieldError errors={[errors.title ? { message: errors.title } : undefined]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="i-desc">Description</FieldLabel>
            <Textarea
              id="i-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What happened, where, and how to reproduce it."
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="i-type">Type</FieldLabel>
              <Select value={type} onValueChange={(v) => setType(v as IssueType)}>
                <SelectTrigger id="i-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ISSUE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {ISSUE_TYPE_META[t].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="i-sev">Severity</FieldLabel>
              <Select value={severity} onValueChange={(v) => setSeverity(v as IssueSeverity)}>
                <SelectTrigger id="i-sev" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ISSUE_SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SEVERITY_META[s].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="i-phase">Phase</FieldLabel>
              <Select
                value={phaseId ?? NONE}
                onValueChange={(v) => setPhaseId(v === NONE ? null : v)}
              >
                <SelectTrigger id="i-phase" className="w-full">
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
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {!issue && canAssign && (
              <Field>
                <FieldLabel htmlFor="i-assignee">Assignee (optional)</FieldLabel>
                <UserPicker
                  id="i-assignee"
                  value={assigneeId}
                  onChange={setAssigneeId}
                  restrictTo={project.memberIds.filter((m) => project.memberRoles[m] !== "viewer")}
                  placeholder="Unassigned"
                  allowClear
                />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="i-due">Due date (optional)</FieldLabel>
              <Input
                id="i-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel>Links (screenshots, recordings, documents)</FieldLabel>
            <LinksEditor value={links} onChange={setLinks} />
          </Field>
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="issue-form" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {issue ? "Save issue" : "Log issue"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
