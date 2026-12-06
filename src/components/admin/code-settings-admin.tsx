"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CircleSlash,
  Hash,
  Layers,
  ListOrdered,
  Loader2,
  Pencil,
  Plus,
  ShieldOff,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCan } from "@/components/auth/auth-provider";
import { ConfirmDelete } from "@/components/common/confirm-delete";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { api, errorMessage } from "@/lib/api/client";
import { useCodeMasters, useTemplates } from "@/lib/hooks/use-firestore";
import { CODE_MASTERS, nextFreeCode, type CodeMasterKind } from "@/lib/project-code";
import { codeMasterListSchema } from "@/lib/schemas/code-masters";
import type { CodeMasterDoc, LifecycleTemplateDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TemplateEditor } from "./templates-admin";

type Selection = CodeMasterKind | "templates";

const LISTS: { kind: CodeMasterKind; icon: typeof Tag; hint: string }[] = [
  { kind: "types", icon: Tag, hint: "What kind of project" },
  { kind: "companies", icon: Building2, hint: "Who it is for" },
  { kind: "phases", icon: ListOrdered, hint: "Where it is now" },
];

/** Admin → Master codes: the three code lists and the lifecycle templates, in one place. */
export function CodeSettingsAdmin() {
  const params = useSearchParams();
  const { can } = useCan();
  const canCodes = can("codeSettings", "view");
  const canTemplates = can("templates", "view");
  const [sel, setSel] = useState<Selection>(() =>
    (params.get("tab") === "templates" && canTemplates) || !canCodes ? "templates" : "types",
  );
  const lists = {
    types: useCodeMasters("types", canCodes),
    companies: useCodeMasters("companies", canCodes),
    phases: useCodeMasters("phases", canCodes),
  };
  const templates = useTemplates();

  if (!canCodes && !canTemplates) {
    return (
      <EmptyState
        icon={ShieldOff}
        title="You don't have access to this page"
        description="Ask your administrator if you need access."
      />
    );
  }

  return (
    <>
      <PageHeader
        icon={Hash}
        tone="sky"
        title="Master codes"
        description="Create the project types, companies, phases and lifecycle templates once — pick them when you create a project. Code = YYMM . Type . Company . Serial . Phase"
      />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit py-3">
          <CardContent className="px-2">
            <NavGroup label="Masters">
              {canCodes &&
                LISTS.map(({ kind, icon: Icon, hint }) => (
                  <NavButton
                    key={kind}
                    active={sel === kind}
                    onClick={() => setSel(kind)}
                    icon={<Icon className="size-4" />}
                    title={CODE_MASTERS[kind].plural}
                    sub={hint}
                    count={lists[kind].loading ? undefined : lists[kind].data.length}
                  />
                ))}
              {canTemplates && (
                <NavButton
                  active={sel === "templates"}
                  onClick={() => setSel("templates")}
                  icon={<Layers className="size-4" />}
                  title="Lifecycle templates"
                  sub="Phases a project starts with"
                  count={templates.loading ? undefined : templates.data.length}
                />
              )}
            </NavGroup>
          </CardContent>
        </Card>

        {sel === "templates" ? (
          <TemplatesPanel templates={templates} />
        ) : (
          <ListPanel kind={sel} list={lists[sel]} />
        )}
      </div>
    </>
  );
}

// ─── Lifecycle templates: list → edit ────────────────────────────────────────

function TemplatesPanel({
  templates,
}: {
  templates: { data: LifecycleTemplateDoc[]; loading: boolean; error: Error | null };
}) {
  const canEdit = useCan().can("templates", "edit");
  const [editing, setEditing] = useState<string | null>(null); // template id | "new"
  const [deleting, setDeleting] = useState<LifecycleTemplateDoc | null>(null);

  if (templates.error)
    return (
      <EmptyState
        icon={Layers}
        title="Couldn't load templates"
        description={templates.error.message}
      />
    );
  if (templates.loading) return <Skeleton className="h-96 rounded-xl" />;

  const current =
    editing && editing !== "new" ? templates.data.find((t) => t.id === editing) : null;
  if (editing === "new" || current) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setEditing(null)}>
          <ArrowLeft /> All templates
        </Button>
        <TemplateEditor
          key={current ? current.id + String(current.updatedAt?.toMillis?.()) : "new"}
          template={current ?? null}
          canEdit={canEdit}
          onSaved={(id) => setEditing(id)}
          onDeleted={() => setEditing(null)}
        />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Lifecycle templates</CardTitle>
          <CardDescription>
            The list of phases a new project starts with. Editing a template only affects projects
            created afterwards.
          </CardDescription>
        </div>
        {canEdit && (
          <Button onClick={() => setEditing("new")}>
            <Plus /> New template
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {templates.data.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No lifecycle templates yet"
            description="Create one with the phases your projects usually go through."
            action={
              canEdit && (
                <Button onClick={() => setEditing("new")}>
                  <Plus /> New template
                </Button>
              )
            }
          />
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl ring-1 ring-black/10 dark:ring-white/10">
            {templates.data.map((t) => (
              <li
                key={t.id}
                className={cn(
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-start",
                  !t.isActive && "bg-muted/30",
                )}
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{t.name}</p>
                    {t.isActive ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-emerald-300 font-normal text-emerald-700 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="size-3" /> Active
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground gap-1 font-normal">
                        <CircleSlash className="size-3" /> Inactive
                      </Badge>
                    )}
                    <span className="text-muted-foreground text-xs">{t.phases.length} phases</span>
                  </div>
                  {t.description && (
                    <p className="text-muted-foreground line-clamp-1 text-sm">{t.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {t.phases.map((p) => (
                      <span
                        key={p.key}
                        className="bg-muted inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs"
                      >
                        <span className="text-muted-foreground font-mono">
                          {p.phaseCode ?? "—"}
                        </span>
                        {p.name}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="outline" size="sm" onClick={() => setEditing(t.id)}>
                    <Pencil /> {canEdit ? "Edit" : "View"}
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${t.name}`}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-500/10"
                      onClick={() => setDeleting(t)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {deleting && (
        <ConfirmDelete
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title={`Delete “${deleting.name}”?`}
          description="Are you sure? Existing projects keep their phases, but new projects can no longer use this template. This can't be undone."
          confirmLabel="Delete template"
          successMessage={`${deleting.name} deleted.`}
          onConfirm={() => api(`/api/templates/${deleting.id}`, { method: "DELETE" })}
        />
      )}
    </Card>
  );
}

function NavGroup({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex h-7 items-center justify-between px-3">
        <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
          {label}
        </p>
        {action}
      </div>
      <nav className="mt-1 flex flex-col gap-0.5">{children}</nav>
    </div>
  );
}

function NavButton({
  active,
  onClick,
  icon,
  title,
  sub,
  count,
  muted,
}: {
  active: boolean;
  onClick?: () => void;
  icon: React.ReactNode;
  title: string;
  sub?: string;
  count?: number;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "hover:bg-muted flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
        active && "bg-primary/10 text-primary hover:bg-primary/10",
        muted && !active && "opacity-60",
      )}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md",
          active ? "bg-primary/15" : "bg-muted text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub && <span className="text-muted-foreground block truncate text-xs">{sub}</span>}
      </span>
      {count !== undefined && (
        <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
      )}
    </button>
  );
}

// ─── One code list (code + name rows, saved together) ────────────────────────

function ListPanel({
  kind,
  list,
}: {
  kind: CodeMasterKind;
  list: { data: CodeMasterDoc[]; loading: boolean; error: Error | null };
}) {
  const canEdit = useCan().can("codeSettings", "edit");
  if (list.error)
    return (
      <EmptyState icon={Hash} title="Couldn't load the codes" description={list.error.message} />
    );
  if (list.loading) return <Skeleton className="h-80 rounded-xl" />;
  return (
    <ListEditor
      key={kind + list.data.map((m) => m.id + m.code + m.name + m.isActive + m.usageCount).join()}
      kind={kind}
      items={list.data}
      canEdit={canEdit}
    />
  );
}

type Row = {
  rid: string;
  id?: string;
  code: string;
  name: string;
  isActive: boolean;
  savedCode?: string;
  used: number;
};
let seq = 0;
const rid = () => `r${seq++}`;

function ListEditor({
  kind,
  items,
  canEdit,
}: {
  kind: CodeMasterKind;
  items: CodeMasterDoc[];
  canEdit: boolean;
}) {
  const meta = CODE_MASTERS[kind];
  const [rows, setRows] = useState<Row[]>(() =>
    items.map((m) => ({
      rid: rid(),
      id: m.id,
      code: m.code,
      name: m.name,
      isActive: m.isActive,
      savedCode: m.code,
      used: m.usageCount ?? 0,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [confirmRow, setConfirmRow] = useState<Row | null>(null);
  const set = (r: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((x) => (x.rid === r ? { ...x, ...patch } : x)));
  const usedWord = kind === "phases" ? "project phase" : "project";

  const add = () =>
    setRows((rs) => [
      ...rs,
      {
        rid: rid(),
        code: nextFreeCode(rs.map((r) => r.code.padStart(2, "0"))) ?? "",
        name: "",
        isActive: true,
        used: 0,
      },
    ]);

  async function save() {
    const parsed = codeMasterListSchema.safeParse({
      items: rows.map(({ id, code, name, isActive }) => ({ id, code, name, isActive })),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the codes.");
      return;
    }
    setSaving(true);
    try {
      const r = await api<{ projectsUpdated: number }>(`/api/code-masters/${kind}`, {
        method: "PUT",
        body: parsed.data,
      });
      toast.success(
        `${meta.plural} saved.`,
        r.projectsUpdated
          ? {
              description: `${r.projectsUpdated} project code${r.projectsUpdated === 1 ? "" : "s"} updated.`,
            }
          : undefined,
      );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{meta.plural}</CardTitle>
        <CardDescription>
          A 2-digit code and a name. Change anything any time — projects using a changed code get
          the new code, and their old code stays in history. Switch a row off to hide it from new
          projects.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <fieldset disabled={!canEdit || saving} className="min-w-0">
          {rows.length > 0 ? (
            <div className="overflow-hidden rounded-xl ring-1 ring-black/10 dark:ring-white/10">
              <div className="bg-muted/50 text-muted-foreground grid grid-cols-[88px_1fr_120px_64px_36px] items-center gap-3 px-3 py-2 text-[11px] font-medium tracking-wide uppercase">
                <span>Code</span>
                <span>Name</span>
                <span>In use</span>
                <span>Active</span>
                <span />
              </div>
              <ul className="divide-y">
                {rows.map((r) => {
                  const recoding = !!r.savedCode && r.used > 0 && r.code !== r.savedCode;
                  return (
                    <li key={r.rid} className={cn("px-3 py-2", !r.isActive && "bg-muted/30")}>
                      <div className="grid grid-cols-[88px_1fr_120px_64px_36px] items-center gap-3">
                        <Input
                          aria-label="Code"
                          inputMode="numeric"
                          maxLength={2}
                          value={r.code}
                          className="h-9 text-center font-mono text-base font-semibold tabular-nums"
                          onChange={(e) => set(r.rid, { code: e.target.value.replace(/\D/g, "") })}
                          onBlur={() =>
                            r.code.length === 1 && set(r.rid, { code: r.code.padStart(2, "0") })
                          }
                        />
                        <Input
                          aria-label="Name"
                          value={r.name}
                          placeholder={`${meta.label} name`}
                          className={cn("h-9", !r.isActive && "text-muted-foreground")}
                          onChange={(e) => set(r.rid, { name: e.target.value })}
                        />
                        <span className="text-muted-foreground text-xs">
                          {r.used > 0 ? (
                            <Badge variant="secondary" className="font-normal tabular-nums">
                              {r.used} {usedWord}
                              {r.used === 1 ? "" : "s"}
                            </Badge>
                          ) : r.id ? (
                            "Not used yet"
                          ) : (
                            "New"
                          )}
                        </span>
                        <Switch
                          aria-label={`${r.name || "Row"} active`}
                          checked={r.isActive}
                          onCheckedChange={(v) => set(r.rid, { isActive: v })}
                        />
                        {r.used > 0 ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span tabIndex={0}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled
                                  aria-label="Remove row"
                                >
                                  <Trash2 />
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              Used by a project — switch it off instead of removing it.
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${r.name || "row"}`}
                            onClick={() =>
                              // Saved rows are deleted for real, after an "are you sure?".
                              r.id
                                ? setConfirmRow(r)
                                : setRows((rs) => rs.filter((x) => x.rid !== r.rid))
                            }
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                      {recoding && (
                        <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400">
                          {r.savedCode} → {r.code.padStart(2, "0")}: the {r.used} {usedWord}
                          {r.used === 1 ? "" : "s"} using it will get the new code when you save.
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
              No {meta.plural.toLowerCase()} yet. Add the first one.
            </p>
          )}
        </fieldset>
        {canEdit && (
          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={add} disabled={saving}>
              <Plus /> Add {meta.label.toLowerCase()}
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save {meta.plural.toLowerCase()}
            </Button>
          </div>
        )}
      </CardContent>
      {confirmRow && (
        <ConfirmDelete
          open
          onOpenChange={(o) => !o && setConfirmRow(null)}
          title={`Delete ${meta.label.toLowerCase()} ${confirmRow.savedCode} · ${confirmRow.name}?`}
          description="Are you sure? It is removed from the list right away and can't be undone. Unsaved changes in other rows are discarded."
          confirmLabel={`Delete ${meta.label.toLowerCase()}`}
          successMessage={`${confirmRow.name} deleted.`}
          onConfirm={() => api(`/api/code-masters/${kind}/${confirmRow.id}`, { method: "DELETE" })}
        />
      )}
    </Card>
  );
}
