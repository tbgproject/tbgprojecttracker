"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  cleanChecklist,
  newRid,
  PhaseEditor,
  type PhaseRow,
} from "@/components/projects/phase-editor";
import { api, errorMessage } from "@/lib/api/client";
import { weightsTotal } from "@/lib/progress";
import { templateSchema } from "@/lib/schemas/lifecycle";
import type { LifecycleTemplateDoc } from "@/lib/types";

const toRows = (t: LifecycleTemplateDoc | null): PhaseRow[] =>
  t
    ? t.phases.map((p) => ({
        rid: newRid(),
        key: p.key,
        phaseMasterId: p.phaseMasterId,
        phaseCode: p.phaseCode,
        name: p.name,
        description: p.description,
        weight: p.weight,
        days: p.defaultDays,
        checklist: p.checklist,
      }))
    : [{ rid: newRid(), name: "", description: "", weight: 100, days: 7, checklist: [] }];

/** Edit or create one lifecycle template (shown inside Admin → Master codes). */
export function TemplateEditor({
  template,
  canEdit,
  onSaved,
  onDeleted,
}: {
  template: LifecycleTemplateDoc | null;
  canEdit: boolean;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [isActive, setIsActive] = useState(template?.isActive ?? true);
  const [rows, setRows] = useState<PhaseRow[]>(() => toRows(template));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const total = weightsTotal(rows);

  async function save() {
    const parsed = templateSchema.safeParse({
      name,
      description,
      isActive,
      phases: rows.map((r) => ({
        key: r.key ?? (r.name || "phase"),
        phaseMasterId: r.phaseMasterId ?? "",
        name: r.name,
        description: r.description,
        weight: r.weight,
        defaultDays: r.days,
        checklist: cleanChecklist(r.checklist),
      })),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the template.");
      return;
    }
    setSaving(true);
    try {
      if (template) {
        await api(`/api/templates/${template.id}`, { method: "PATCH", body: parsed.data });
        toast.success("Template saved.");
      } else {
        const r = await api<{ id: string }>("/api/templates", { body: parsed.data });
        toast.success("Template created.");
        onSaved(r.id);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {template ? template.name : "New lifecycle template"}
        </CardTitle>
        <CardDescription>
          The phases a new project starts with, picked from the Phases code list. Editing a template
          only affects projects created afterwards.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <FieldGroup className="gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <Field>
              <FieldLabel htmlFor="t-name">Name</FieldLabel>
              <Input
                id="t-name"
                value={name}
                disabled={!canEdit}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field className="sm:items-end">
              <FieldLabel htmlFor="t-active">Available for new projects</FieldLabel>
              <Switch
                id="t-active"
                checked={isActive}
                disabled={!canEdit}
                onCheckedChange={setIsActive}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="t-desc">Description</FieldLabel>
            <Input
              id="t-desc"
              value={description}
              disabled={!canEdit}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </FieldGroup>
        <fieldset disabled={!canEdit || saving} className="min-w-0">
          <legend className="mb-2 text-sm font-medium">Phases</legend>
          <PhaseEditor rows={rows} onChange={setRows} mode="template" />
        </fieldset>
        {canEdit && (
          <div className="flex items-center justify-end gap-3">
            {template && (
              <Button
                variant="ghost"
                className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10"
                onClick={() => setDeleting(true)}
              >
                <Trash2 /> Delete template
              </Button>
            )}
            {total !== 100 && (
              <p className="text-sm text-red-600 dark:text-red-400">
                Weights must total 100 to save.
              </p>
            )}
            <Button onClick={save} disabled={saving || total !== 100}>
              {saving && <Loader2 className="animate-spin" />}
              {template ? "Save template" : "Create template"}
            </Button>
          </div>
        )}
        {template && (
          <ConfirmDelete
            open={deleting}
            onOpenChange={setDeleting}
            title={`Delete “${template.name}”?`}
            description="Existing projects keep their phases. New projects can no longer use this template."
            confirmLabel="Delete template"
            successMessage="Template deleted."
            onConfirm={async () => {
              await api(`/api/templates/${template.id}`, { method: "DELETE" });
              onDeleted?.();
            }}
          />
        )}
      </CardContent>
    </Card>
  );
}
