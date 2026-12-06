"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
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
import { api, ApiClientError, errorMessage } from "@/lib/api/client";
import { useCodeMasters } from "@/lib/hooks/use-firestore";
import { buildBaseCode, buildCode } from "@/lib/project-code";
import { changeCodeIdentitySchema } from "@/lib/schemas/lifecycle";
import type { CodeMasterDoc, ProjectDoc } from "@/lib/types";
import { ProjectCode } from "./project-code";

/** Super Admin only: change type / company / project date. Keeps the serial; needs a reason. */
export function CodeIdentityDialog({
  project,
  open,
  onOpenChange,
}: {
  project: ProjectDoc;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {open && <Content project={project} onDone={() => onOpenChange(false)} />}
    </AlertDialog>
  );
}

function Content({ project: p, onDone }: { project: ProjectDoc; onDone: () => void }) {
  const types = useCodeMasters("types");
  const companies = useCodeMasters("companies");
  const [v, setV] = useState({
    projectTypeId: p.projectTypeId ?? "",
    companyId: p.companyId ?? "",
    projectDate: p.projectDate ?? "",
    reason: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const type = types.data.find((t) => t.id === v.projectTypeId);
  const company = companies.data.find((c) => c.id === v.companyId);
  const nextCode =
    type && company && v.projectDate && p.serial
      ? buildCode(
          buildBaseCode({
            projectDate: v.projectDate,
            typeCode: type.code,
            companyCode: company.code,
            serial: p.serial,
          }),
          p.currentPhaseCode,
        )
      : null;

  async function save() {
    const parsed = changeCodeIdentitySchema.safeParse(v);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[i.path.join(".")] ??= i.message;
      setErrors(e);
      return;
    }
    setSaving(true);
    try {
      const r = await api<{ code: string }>(`/api/projects/${p.id}/code`, { body: parsed.data });
      toast.success(`Project code is now ${r.code}.`);
      onDone();
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const select = (id: "projectTypeId" | "companyId", label: string, items: CodeMasterDoc[]) => (
    <Field data-invalid={!!errors[id]}>
      <FieldLabel htmlFor={`ci-${id}`}>{label}</FieldLabel>
      <Select value={v[id]} onValueChange={(x) => setV({ ...v, [id]: x })}>
        <SelectTrigger id={`ci-${id}`} className="w-full">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {items
            .filter((i) => i.isActive || i.id === v[id])
            .map((i) => (
              <SelectItem key={i.id} value={i.id}>
                <span className="text-muted-foreground font-mono text-xs">{i.code}</span>
                {i.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
      <FieldError errors={[errors[id] ? { message: errors[id] } : undefined]} />
    </Field>
  );

  return (
    <AlertDialogContent className="sm:max-w-lg">
      <AlertDialogHeader>
        <AlertDialogTitle>Change project code</AlertDialogTitle>
        <AlertDialogDescription>
          The serial stays the same; the rest of the code is rebuilt. The old code is kept in the
          code history and still finds this project in search.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          {select("projectTypeId", "Project type", types.data)}
          {select("companyId", "Company", companies.data)}
        </div>
        <Field data-invalid={!!errors.projectDate} className="sm:max-w-56">
          <FieldLabel htmlFor="ci-date">Project date</FieldLabel>
          <Input
            id="ci-date"
            type="date"
            value={v.projectDate}
            onChange={(e) => setV({ ...v, projectDate: e.target.value })}
          />
          <FieldError errors={[errors.projectDate ? { message: errors.projectDate } : undefined]} />
        </Field>
        <Field data-invalid={!!errors.reason}>
          <FieldLabel htmlFor="ci-reason">Reason (required)</FieldLabel>
          <Textarea
            id="ci-reason"
            rows={2}
            value={v.reason}
            onChange={(e) => setV({ ...v, reason: e.target.value })}
            placeholder="e.g. Registered under the wrong company"
          />
          <FieldError errors={[errors.reason ? { message: errors.reason } : undefined]} />
        </Field>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <ProjectCode code={p.code} size="xs" />
          <span className="text-muted-foreground">→</span>
          {nextCode ? <ProjectCode code={nextCode} size="xs" highlightPhase /> : "—"}
        </div>
      </FieldGroup>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
        <Button
          onClick={save}
          disabled={saving || !nextCode || (nextCode === p.code && v.projectDate === p.projectDate)}
        >
          {saving && <Loader2 className="animate-spin" />}
          Change code
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
