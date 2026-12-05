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
import { UserPicker } from "@/components/users/user-picker";
import { api, ApiClientError, errorMessage } from "@/lib/api/client";
import { projectBasicsSchema } from "@/lib/schemas/lifecycle";
import type { Priority, ProjectDoc, ProjectStatus } from "@/lib/types";
import { PRIORITY_LABEL, STATUS_LABEL } from "./badges";

export function EditProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: ProjectDoc;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <EditProjectContent project={project} onOpenChange={onOpenChange} />}
    </Dialog>
  );
}

function EditProjectContent({
  project,
  onOpenChange,
}: {
  project: ProjectDoc;
  onOpenChange: (o: boolean) => void;
}) {
  const [v, setV] = useState({
    name: project.name,
    description: project.description,
    category: project.category,
    priority: project.priority,
    client: project.client,
    managerId: project.managerId,
    vendor: project.vendor ?? { name: "", contactPerson: "", phone: "", email: "" },
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((s) => ({ ...s, [k]: val }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...v, vendor: Object.values(v.vendor).some(Boolean) ? v.vendor : null };
    const r = projectBasicsSchema.safeParse(body);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const i of r.error.issues) errs[i.path.join(".")] ??= i.message;
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      await api(`/api/projects/${project.id}`, { method: "PATCH", body: r.data });
      toast.success("Project updated.");
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Edit project</DialogTitle>
        <DialogDescription>{project.code}</DialogDescription>
      </DialogHeader>
      <form id="edit-project" onSubmit={save}>
        <FieldGroup>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="ep-name">Name</FieldLabel>
            <Input id="ep-name" value={v.name} onChange={(e) => set("name", e.target.value)} />
            <FieldError errors={[errors.name ? { message: errors.name } : undefined]} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ep-desc">Description</FieldLabel>
            <Textarea
              id="ep-desc"
              rows={3}
              value={v.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="ep-cat">Category</FieldLabel>
              <Input
                id="ep-cat"
                value={v.category}
                onChange={(e) => set("category", e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ep-pri">Priority</FieldLabel>
              <Select value={v.priority} onValueChange={(x) => set("priority", x as Priority)}>
                <SelectTrigger id="ep-pri" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PRIORITY_LABEL) as Priority[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {PRIORITY_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="ep-client">Client / department</FieldLabel>
              <Input
                id="ep-client"
                value={v.client}
                onChange={(e) => set("client", e.target.value)}
              />
            </Field>
          </div>
          <Field data-invalid={!!errors.managerId} className="sm:max-w-sm">
            <FieldLabel htmlFor="ep-mgr">Project manager</FieldLabel>
            <UserPicker
              id="ep-mgr"
              value={v.managerId}
              onChange={(u) => u && set("managerId", u)}
            />
          </Field>
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-medium">Vendor</legend>
            {(
              [
                ["name", "Vendor name"],
                ["contactPerson", "Contact person"],
                ["phone", "Phone"],
                ["email", "Email"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} data-invalid={!!errors[`vendor.${k}`]}>
                <FieldLabel htmlFor={`ev-${k}`}>{label}</FieldLabel>
                <Input
                  id={`ev-${k}`}
                  value={v.vendor[k]}
                  onChange={(e) => set("vendor", { ...v.vendor, [k]: e.target.value })}
                />
                <FieldError
                  errors={[errors[`vendor.${k}`] ? { message: errors[`vendor.${k}`] } : undefined]}
                />
              </Field>
            ))}
          </fieldset>
        </FieldGroup>
      </form>
      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" form="edit-project" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          Save changes
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

const STATUS_COPY: Partial<
  Record<ProjectStatus, { title: string; desc: string; destructive?: boolean }>
> = {
  active: { title: "Resume project", desc: "The project becomes active again." },
  on_hold: {
    title: "Put project on hold",
    desc: "Health shows On hold until the project is resumed.",
  },
  completed: {
    title: "Mark project completed",
    desc: "Use this when the work is done, even if some phases are open.",
  },
  cancelled: {
    title: "Cancel project",
    desc: "Cancelled projects are hidden from the default list. History is kept.",
    destructive: true,
  },
  archived: {
    title: "Archive project",
    desc: "Archived projects are hidden from lists and reports. Nothing is deleted.",
    destructive: true,
  },
};

export function StatusDialog({
  project,
  target,
  onOpenChange,
}: {
  project: ProjectDoc;
  target: ProjectStatus | null;
  onOpenChange: (o: boolean) => void;
}) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const copy = target ? STATUS_COPY[target] : null;

  async function confirm() {
    if (!target) return;
    setSaving(true);
    try {
      await api(`/api/projects/${project.id}/status`, { body: { status: target, note } });
      toast.success(`Project is now ${STATUS_LABEL[target]}.`);
      setNote("");
      onOpenChange(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy?.title}</DialogTitle>
          <DialogDescription>{copy?.desc}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="status-note">Note (optional)</FieldLabel>
          <Textarea
            id="status-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={copy?.destructive ? "destructive" : "default"}
            onClick={confirm}
            disabled={saving}
          >
            {saving && <Loader2 className="animate-spin" />}
            {copy?.title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
