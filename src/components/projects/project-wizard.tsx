"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/components/auth/auth-provider";
import { PageHeader } from "@/components/layout/page-header";
import { FolderPlus as FolderPlusIcon } from "lucide-react";
import { UserAvatar } from "@/components/users/user-avatar";
import { UserPicker } from "@/components/users/user-picker";
import { api, ApiClientError, errorMessage } from "@/lib/api/client";
import { dateKey, fmtDate } from "@/lib/dates";
import { useCodeMasters, useLiveDoc, useProjects, useTemplates } from "@/lib/hooks/use-firestore";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { scopeOf } from "@/lib/permissions";
import { weightsTotal } from "@/lib/progress";
import {
  buildBaseCode,
  buildCode,
  PROJECT_SERIAL_SCOPE,
  serialCounterId,
} from "@/lib/project-code";
import {
  codeIdentitySchema,
  createProjectSchema,
  projectBasicsSchema,
} from "@/lib/schemas/lifecycle";
import type { CodeMasterDoc, ProjectRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PRIORITY_LABEL } from "./badges";
import { Gantt } from "./gantt";
import { ProjectCode } from "./project-code";
import { cleanChecklist, newRid, PhaseEditor, reflow, type PhaseRow } from "./phase-editor";

const STEPS = ["Basics", "Lifecycle & timeline", "Team"] as const;
const BLANK = "__blank";
const ROLE_LABEL: Record<ProjectRole, string> = {
  manager: "Manager",
  member: "Member",
  viewer: "Viewer",
};

export function ProjectWizard() {
  const router = useRouter();
  const me = useMe();
  const dir = useDirectory();
  const templates = useTemplates();
  const projects = useProjects(me.id, scopeOf(me, "projects"));
  const activeTemplates = templates.data.filter((t) => t.isActive);

  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // step 1
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [client, setClient] = useState("");
  const [managerId, setManagerId] = useState<string | null>(me.id);
  const [vendor, setVendor] = useState({ name: "", contactPerson: "", phone: "", email: "" });
  const [projectTypeId, setProjectTypeId] = useState<string | null>(null);
  const [pickedCompanyId, setCompanyId] = useState<string | null>(null);
  const [projectDate, setProjectDate] = useState(dateKey());
  const types = useCodeMasters("types");
  const companies = useCodeMasters("companies");
  const activeTypes = types.data.filter((t) => t.isActive);
  const activeCompanies = companies.data.filter((c) => c.isActive);
  // One company only → preselect it.
  const companyId =
    pickedCompanyId ?? (activeCompanies.length === 1 ? activeCompanies[0].id : null);

  // step 2
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(dateKey());
  const [rows, setRows] = useState<PhaseRow[]>([]);

  // step 3
  const [members, setMembers] = useState<{ uid: string; role: ProjectRole }[]>([]);
  const [owners, setOwners] = useState<Record<string, string | null>>({});

  const categories = useMemo(
    () => Array.from(new Set(projects.data.map((p) => p.category).filter(Boolean))).sort(),
    [projects.data],
  );

  const applyTemplate = (id: string) => {
    if (id === BLANK) {
      setTemplateId(null);
      setRows(
        reflow(
          [
            {
              rid: newRid(),
              name: "",
              description: "",
              weight: 100,
              days: 14,
              checklist: [],
            },
          ],
          0,
          startDate,
        ),
      );
      return;
    }
    const t = templates.data.find((x) => x.id === id);
    if (!t) return;
    setTemplateId(id);
    setRows(
      reflow(
        t.phases.map((p) => ({
          rid: newRid(),
          key: p.key,
          phaseMasterId: p.phaseMasterId,
          phaseCode: p.phaseCode,
          name: p.name,
          description: p.description,
          weight: p.weight,
          days: p.defaultDays,
          checklist: p.checklist,
        })),
        0,
        startDate,
      ),
    );
  };

  // ── live code preview (the server assigns the final serial) ──
  const type = types.data.find((t) => t.id === projectTypeId);
  const company = companies.data.find((c) => c.id === companyId);
  const counter = useLiveDoc<{ value?: number }>(
    company && projectDate
      ? `counters/${serialCounterId(PROJECT_SERIAL_SCOPE, { projectDate, companyId: company.id })}`
      : null,
  );
  const firstPhaseCode =
    rows[0]?.phaseCode ?? (rows.length ? undefined : activeTemplates[0]?.phases[0]?.phaseCode);
  const previewCode =
    type && company && projectDate && !counter.loading
      ? buildCode(
          buildBaseCode({
            projectDate,
            typeCode: type.code,
            companyCode: company.code,
            serial: (counter.data?.value ?? 0) + 1,
          }),
          firstPhaseCode,
        )
      : null;

  // Team always includes the PM as manager.
  const team = useMemo(() => {
    const list = members.filter((m) => m.uid !== managerId);
    return managerId ? [{ uid: managerId, role: "manager" as ProjectRole }, ...list] : list;
  }, [members, managerId]);

  function validateStep(s: number): boolean {
    const e: Record<string, string> = {};
    if (s === 0) {
      const r = projectBasicsSchema.safeParse({
        name,
        description,
        category,
        priority,
        client,
        managerId: managerId ?? "",
        vendor,
      });
      if (!r.success) for (const i of r.error.issues) e[i.path.join(".")] ??= i.message;
      const c = codeIdentitySchema.safeParse({
        projectTypeId: projectTypeId ?? "",
        companyId: companyId ?? "",
        projectDate,
      });
      if (!c.success) for (const i of c.error.issues) e[i.path.join(".")] ??= i.message;
    }
    if (s === 1) {
      if (!startDate) e.startDate = "Pick a start date";
      if (rows.length === 0) e.phases = "Choose a template or add phases";
      else if (weightsTotal(rows) !== 100) e.phases = "Phase weights must total 100";
      else if (rows.some((r) => !r.phaseMasterId))
        e.phases = "Pick every phase from the Phase master";
      else if (rows.some((r) => !r.plannedStart || !r.plannedEnd))
        e.phases = "Every phase needs dates";
    }
    setErrors(e);
    if (Object.keys(e).length) toast.error(Object.values(e)[0]);
    return Object.keys(e).length === 0;
  }

  function next() {
    if (!validateStep(step)) return;
    if (step === 0 && rows.length === 0 && activeTemplates[0]) applyTemplate(activeTemplates[0].id);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function submit() {
    if (!validateStep(0)) return setStep(0);
    if (!validateStep(1)) return setStep(1);
    const payload = {
      name,
      description,
      category,
      priority,
      client,
      managerId: managerId ?? "",
      vendor: Object.values(vendor).some(Boolean) ? vendor : null,
      projectTypeId: projectTypeId ?? "",
      companyId: companyId ?? "",
      projectDate,
      templateId,
      startDate,
      phases: rows.map((r) => ({
        key: r.key ?? (r.name || "phase"),
        phaseMasterId: r.phaseMasterId ?? "",
        name: r.name,
        description: r.description,
        weight: r.weight,
        defaultDays: r.days,
        checklist: cleanChecklist(r.checklist),
        plannedStart: r.plannedStart!,
        plannedEnd: r.plannedEnd!,
        ownerId: owners[r.rid] && team.some((m) => m.uid === owners[r.rid]) ? owners[r.rid] : null,
      })),
      members: team,
    };
    const parsed = createProjectSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await api<{ id: string; code: string }>("/api/projects", { body: parsed.data });
      if (previewCode && r.code !== previewCode) {
        toast.success(`${name} created as ${r.code}`, {
          description: `The preview showed ${previewCode}; another project took that number first.`,
        });
      } else {
        toast.success(`${r.code} · ${name} created.`);
      }
      router.push(`/projects/${r.id}`);
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) setErrors(e.fields);
      toast.error(errorMessage(e));
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        icon={FolderPlusIcon}
        tone="violet"
        title="New project"
        description="Three quick steps. You can change everything later."
        actions={
          <Button variant="ghost" asChild>
            <Link href="/projects">Cancel</Link>
          </Button>
        }
      />
      {/* stepper */}
      <ol className="mb-6 flex items-center gap-2 text-sm" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (i < step ? setStep(i) : undefined)}
              disabled={i > step}
              className={cn(
                "flex items-center gap-2 rounded-full px-3 py-1.5",
                i === step
                  ? "bg-primary text-primary-foreground"
                  : i < step
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground",
              )}
              aria-current={i === step ? "step" : undefined}
            >
              <span className="flex size-5 items-center justify-center rounded-full border border-current text-xs">
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              <span className="hidden sm:inline">{s}</span>
            </button>
            {i < STEPS.length - 1 && <span className="bg-border h-px w-6" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Basics</CardTitle>
            <CardDescription>
              Type, company and project date make up the project code; the serial is assigned when
              you create the project.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="p-name">Project name</FieldLabel>
                <Input
                  id="p-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. ICCB Website"
                  autoFocus
                />
                <FieldError errors={[errors.name ? { message: errors.name } : undefined]} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <MasterSelect
                  id="p-type"
                  label="Project type"
                  value={projectTypeId}
                  onChange={setProjectTypeId}
                  items={activeTypes}
                  loading={types.loading}
                  error={errors.projectTypeId}
                />
                <MasterSelect
                  id="p-company"
                  label="Company"
                  value={companyId}
                  onChange={setCompanyId}
                  items={activeCompanies}
                  loading={companies.loading}
                  error={errors.companyId}
                />
                <Field data-invalid={!!errors.projectDate}>
                  <FieldLabel htmlFor="p-date">Project date</FieldLabel>
                  <Input
                    id="p-date"
                    type="date"
                    value={projectDate}
                    onChange={(e) => setProjectDate(e.target.value)}
                  />
                  <FieldError
                    errors={[errors.projectDate ? { message: errors.projectDate } : undefined]}
                  />
                </Field>
              </div>
              {previewCode && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Project code</span>
                  <ProjectCode
                    code={previewCode}
                    preview
                    names={{ type: type?.name, company: company?.name }}
                  />
                </div>
              )}
              <Field>
                <FieldLabel htmlFor="p-desc">Description</FieldLabel>
                <Textarea
                  id="p-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="p-cat">Category</FieldLabel>
                  <Input
                    id="p-cat"
                    list="p-categories"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Website, Event…"
                  />
                  <datalist id="p-categories">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-priority">Priority</FieldLabel>
                  <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
                    <SelectTrigger id="p-priority" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(PRIORITY_LABEL) as (keyof typeof PRIORITY_LABEL)[]).map((k) => (
                        <SelectItem key={k} value={k}>
                          {PRIORITY_LABEL[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-client">Client / department</FieldLabel>
                  <Input id="p-client" value={client} onChange={(e) => setClient(e.target.value)} />
                </Field>
              </div>
              <Field data-invalid={!!errors.managerId} className="sm:max-w-sm">
                <FieldLabel htmlFor="p-manager">Project manager</FieldLabel>
                <UserPicker
                  id="p-manager"
                  value={managerId}
                  onChange={setManagerId}
                  invalid={!!errors.managerId}
                />
                <FieldError
                  errors={[errors.managerId ? { message: errors.managerId } : undefined]}
                />
              </Field>
              <Collapsible defaultOpen={Object.values(vendor).some(Boolean)}>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="group -ml-2">
                    <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
                    Vendor details (optional)
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="grid gap-4 pt-3 sm:grid-cols-2">
                  {(
                    [
                      ["name", "Vendor name"],
                      ["contactPerson", "Contact person"],
                      ["phone", "Phone"],
                      ["email", "Email"],
                    ] as const
                  ).map(([k, label]) => (
                    <Field key={k} data-invalid={!!errors[`vendor.${k}`]}>
                      <FieldLabel htmlFor={`v-${k}`}>{label}</FieldLabel>
                      <Input
                        id={`v-${k}`}
                        type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
                        value={vendor[k]}
                        onChange={(e) => setVendor((v) => ({ ...v, [k]: e.target.value }))}
                      />
                      <FieldError
                        errors={[
                          errors[`vendor.${k}`] ? { message: errors[`vendor.${k}`] } : undefined,
                        ]}
                      />
                    </Field>
                  ))}
                </CollapsibleContent>
              </Collapsible>
            </FieldGroup>
          </CardContent>
        </Card>
      )}

      {step > 0 && previewCode && (
        <p className="text-muted-foreground mb-4 flex flex-wrap items-center gap-2 text-sm">
          Project code <ProjectCode code={previewCode} preview />
        </p>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Lifecycle & timeline</CardTitle>
              <CardDescription>
                Phases are copied into the project, so later template edits won&apos;t affect it.
                Dates are laid out from each phase&apos;s duration; edit any date and the following
                phases move with it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <Field>
                  <FieldLabel htmlFor="p-template">Start from</FieldLabel>
                  <Select
                    value={templateId ?? (rows.length ? BLANK : undefined)}
                    onValueChange={applyTemplate}
                  >
                    <SelectTrigger id="p-template" className="w-full">
                      <SelectValue
                        placeholder={templates.loading ? "Loading templates…" : "Choose a template"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {activeTemplates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name} · {t.phases.length} phases
                        </SelectItem>
                      ))}
                      <SelectItem value={BLANK}>Blank (start from scratch)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>Switching template replaces the phases below.</FieldDescription>
                </Field>
                <Field data-invalid={!!errors.startDate}>
                  <FieldLabel htmlFor="p-start">Project start date</FieldLabel>
                  <Input
                    id="p-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setStartDate(e.target.value);
                      setRows((rs) => reflow(rs, 0, e.target.value));
                    }}
                  />
                </Field>
              </div>
              <PhaseEditor rows={rows} onChange={setRows} mode="wizard" projectStart={startDate} />
            </CardContent>
          </Card>
          {rows.length > 0 && rows.every((r) => r.plannedStart && r.plannedEnd) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Timeline preview</CardTitle>
                <CardDescription>
                  {fmtDate(rows[0].plannedStart)} → {fmtDate(rows.at(-1)?.plannedEnd)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Gantt
                  compact
                  showBaseline={false}
                  today={dateKey()}
                  phases={rows.map((r) => ({
                    id: r.rid,
                    name: r.name || "Untitled",
                    status: "not_started",
                    plannedStart: r.plannedStart!,
                    plannedEnd: r.plannedEnd!,
                  }))}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Team</CardTitle>
              <CardDescription>
                Managers run the project, members work on it, viewers can only look.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <UserPicker
                value={null}
                placeholder="Add a person…"
                exclude={team.map((m) => m.uid)}
                onChange={(uid) => uid && setMembers((m) => [...m, { uid, role: "member" }])}
              />
              <ul className="divide-y rounded-xl border">
                {team.map((m) => {
                  const u = dir.byId.get(m.uid);
                  const isPm = m.uid === managerId;
                  return (
                    <li key={m.uid} className="flex items-center gap-3 p-3">
                      <UserAvatar name={u?.fullName} color={u?.avatarColor} src={u?.photoURL} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{u?.fullName ?? "Unknown"}</p>
                        <p className="text-muted-foreground truncate text-xs">
                          {isPm ? "Project manager" : u?.designation || u?.email}
                        </p>
                      </div>
                      <Select
                        value={m.role}
                        disabled={isPm}
                        onValueChange={(role) =>
                          setMembers((ms) =>
                            ms.map((x) =>
                              x.uid === m.uid ? { ...x, role: role as ProjectRole } : x,
                            ),
                          )
                        }
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-28"
                          aria-label={`Role for ${u?.fullName}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(ROLE_LABEL) as ProjectRole[]).map((r) => (
                            <SelectItem key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={isPm}
                        aria-label={`Remove ${u?.fullName}`}
                        onClick={() => setMembers((ms) => ms.filter((x) => x.uid !== m.uid))}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {team.length <= 1 && (
                <p className="text-muted-foreground flex items-center gap-2 text-sm">
                  <Plus className="size-4" /> Add the people who&apos;ll work on this project.
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Phase owners</CardTitle>
              <CardDescription>
                Optional. The owner is accountable for a phase and can update its checklist.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {rows.map((r, i) => (
                  <li key={r.rid} className="grid grid-cols-[1fr_200px] items-center gap-3">
                    <span className="truncate text-sm">
                      <span className="text-muted-foreground mr-2 tabular-nums">{i + 1}</span>
                      {r.name}
                    </span>
                    <UserPicker
                      value={
                        owners[r.rid] && team.some((m) => m.uid === owners[r.rid])
                          ? owners[r.rid]
                          : null
                      }
                      onChange={(uid) => setOwners((o) => ({ ...o, [r.rid]: uid }))}
                      restrictTo={team.filter((m) => m.role !== "viewer").map((m) => m.uid)}
                      placeholder="No owner"
                      allowClear
                      className="h-8"
                    />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="mt-6 flex justify-between">
        <Button
          variant="outline"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || submitting}
        >
          <ArrowLeft /> Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={next}>
            Next <ArrowRight />
          </Button>
        ) : (
          <Button onClick={submit} disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <Check />}
            Create project
          </Button>
        )}
      </div>
    </>
  );
}

function MasterSelect({
  id,
  label,
  value,
  onChange,
  items,
  loading,
  error,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (v: string) => void;
  items: CodeMasterDoc[];
  loading: boolean;
  error?: string;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value ?? ""} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
          <SelectValue placeholder={loading ? "Loading…" : `Choose ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.id} value={i.id}>
              <span className="text-muted-foreground font-mono text-xs">{i.code}</span>
              {i.name}
            </SelectItem>
          ))}
          {!loading && items.length === 0 && (
            <p className="text-muted-foreground px-2 py-1.5 text-sm">
              None yet — add them under Admin → Project codes.
            </p>
          )}
        </SelectContent>
      </Select>
      <FieldError errors={[error ? { message: error } : undefined]} />
    </Field>
  );
}
