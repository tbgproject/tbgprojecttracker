"use client";

import { useState } from "react";
import { Layers, Loader2, Plus, Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCan } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Layers as LayersIcon } from "lucide-react";
import {
  cleanChecklist,
  newRid,
  PhaseEditor,
  type PhaseRow,
} from "@/components/projects/phase-editor";
import { api, errorMessage } from "@/lib/api/client";
import { useTemplates } from "@/lib/hooks/use-firestore";
import { weightsTotal } from "@/lib/progress";
import { templateSchema } from "@/lib/schemas/lifecycle";
import type { LifecycleTemplateDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

const NEW = "__new";

export function TemplatesAdmin() {
  const templates = useTemplates();
  const { can } = useCan();
  const canEdit = can("templates", "edit");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected =
    selectedId === NEW
      ? null
      : (templates.data.find((t) => t.id === selectedId) ?? templates.data[0] ?? null);
  const editingNew = selectedId === NEW;

  return (
    <>
      <PageHeader
        icon={LayersIcon}
        tone="amber"
        title="Lifecycle templates"
        description="Reusable phase lists. Editing a template only affects projects created afterwards."
        actions={
          canEdit && (
            <Button onClick={() => setSelectedId(NEW)}>
              <Plus /> New template
            </Button>
          )
        }
      />
      {templates.error ? (
        <EmptyState
          icon={Layers}
          title="Couldn't load templates"
          description={templates.error.message}
        />
      ) : templates.loading ? (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      ) : templates.data.length === 0 && !editingNew ? (
        <EmptyState
          icon={Layers}
          title="No templates yet"
          description="Create a template, or run npm run seed:superadmin to add the standard ones."
          action={
            canEdit && (
              <Button onClick={() => setSelectedId(NEW)}>
                <Plus /> New template
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <Card className="h-fit py-2">
            <CardContent className="px-2">
              <nav className="flex flex-col gap-1" aria-label="Templates">
                {templates.data.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "hover:bg-muted flex flex-col items-start rounded-lg px-3 py-2 text-left text-sm",
                      !editingNew && selected?.id === t.id && "bg-muted",
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="truncate font-medium">{t.name}</span>
                      {!t.isActive && (
                        <Badge variant="outline" className="shrink-0 font-normal">
                          Inactive
                        </Badge>
                      )}
                    </span>
                    <span className="text-muted-foreground text-xs">{t.phases.length} phases</span>
                  </button>
                ))}
                {editingNew && (
                  <div className="bg-muted rounded-lg px-3 py-2 text-sm font-medium">
                    New template
                  </div>
                )}
              </nav>
            </CardContent>
          </Card>
          {editingNew ? (
            <TemplateEditor key={NEW} template={null} canEdit={canEdit} onSaved={setSelectedId} />
          ) : (
            selected && (
              <TemplateEditor
                key={selected.id + String(selected.updatedAt?.toMillis?.())}
                template={selected}
                canEdit={canEdit}
                onSaved={setSelectedId}
              />
            )
          )}
        </div>
      )}
    </>
  );
}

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

function TemplateEditor({
  template,
  canEdit,
  onSaved,
}: {
  template: LifecycleTemplateDoc | null;
  canEdit: boolean;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [isActive, setIsActive] = useState(template?.isActive ?? true);
  const [rows, setRows] = useState<PhaseRow[]>(() => toRows(template));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { isSuperAdmin } = useCan();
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
            {isSuperAdmin && template && (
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
            onConfirm={() => api(`/api/templates/${template.id}`, { method: "DELETE" })}
          />
        )}
      </CardContent>
    </Card>
  );
}
