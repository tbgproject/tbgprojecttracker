"use client";

import { useState } from "react";
import { Hash, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCan } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { api, errorMessage } from "@/lib/api/client";
import { useCodeMasters } from "@/lib/hooks/use-firestore";
import { CODE_MASTERS, nextFreeCode, type CodeMasterKind } from "@/lib/project-code";
import { codeMasterListSchema } from "@/lib/schemas/code-masters";
import type { CodeMasterDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

const KINDS: CodeMasterKind[] = ["types", "companies", "phases"];
const LOCK_HINT = "Already used by a project, so the code can't change. You can still rename it.";

/** Like Lifecycle templates: pick a list on the left, edit its code + name rows on the right. */
export function CodeSettingsAdmin() {
  const [kind, setKind] = useState<CodeMasterKind>("types");
  const lists = {
    types: useCodeMasters("types"),
    companies: useCodeMasters("companies"),
    phases: useCodeMasters("phases"),
  };
  const canEdit = useCan().can("codeSettings", "edit");
  const list = lists[kind];

  return (
    <>
      <PageHeader
        icon={Hash}
        tone="sky"
        title="Project codes"
        description="Define the codes once; pick them when creating a project. Code = YYMM . Type . Company . Serial . Phase — e.g. 2712.06.99.0001.10."
      />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit py-2">
          <CardContent className="px-2">
            <nav className="flex flex-col gap-1" aria-label="Code lists">
              {KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "hover:bg-muted flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm",
                    kind === k && "bg-muted font-medium",
                  )}
                >
                  <span>{CODE_MASTERS[k].plural}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {lists[k].data.length}
                  </span>
                </button>
              ))}
            </nav>
          </CardContent>
        </Card>
        {list.error ? (
          <EmptyState
            icon={Hash}
            title="Couldn't load the codes"
            description={list.error.message}
          />
        ) : list.loading ? (
          <Skeleton className="h-80 rounded-xl" />
        ) : (
          <ListEditor
            key={kind + list.data.map((m) => m.id + m.code + m.name + m.isActive).join()}
            kind={kind}
            items={list.data}
            canEdit={canEdit}
          />
        )}
      </div>
    </>
  );
}

type Row = {
  rid: string;
  id?: string;
  code: string;
  name: string;
  isActive: boolean;
  used: boolean;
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
      used: (m.usageCount ?? 0) > 0,
    })),
  );
  const [saving, setSaving] = useState(false);
  const set = (r: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((x) => (x.rid === r ? { ...x, ...patch } : x)));

  const add = () =>
    setRows((rs) => [
      ...rs,
      {
        rid: rid(),
        code: nextFreeCode(rs.map((r) => r.code.padStart(2, "0"))) ?? "",
        name: "",
        isActive: true,
        used: false,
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
      await api(`/api/code-masters/${kind}`, { method: "PUT", body: parsed.data });
      toast.success(`${meta.plural} saved.`);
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
          Code (2 digits) and name. Switch a row off to hide it from new projects; used codes are
          locked.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <fieldset disabled={!canEdit || saving} className="min-w-0 space-y-2">
          {rows.length > 0 && (
            <div className="text-muted-foreground grid grid-cols-[80px_1fr_70px_32px] gap-2 px-1 text-xs">
              <span>Code</span>
              <span>Name</span>
              <span>Active</span>
              <span />
            </div>
          )}
          {rows.map((r) => (
            <div key={r.rid} className="grid grid-cols-[80px_1fr_70px_32px] items-center gap-2">
              {r.used ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="relative">
                      <Input value={r.code} disabled className="h-8 pr-6 font-mono" />
                      <Lock className="text-muted-foreground absolute top-1/2 right-2 size-3 -translate-y-1/2" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{LOCK_HINT}</TooltipContent>
                </Tooltip>
              ) : (
                <Input
                  aria-label="Code"
                  inputMode="numeric"
                  maxLength={2}
                  value={r.code}
                  className="h-8 font-mono"
                  onChange={(e) => set(r.rid, { code: e.target.value.replace(/\D/g, "") })}
                  onBlur={() =>
                    r.code.length === 1 && set(r.rid, { code: r.code.padStart(2, "0") })
                  }
                />
              )}
              <Input
                aria-label="Name"
                value={r.name}
                placeholder={`${meta.label} name`}
                className="h-8"
                onChange={(e) => set(r.rid, { name: e.target.value })}
              />
              <Switch
                aria-label="Active"
                checked={r.isActive}
                onCheckedChange={(v) => set(r.rid, { isActive: v })}
              />
              {!r.id ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove row"
                  onClick={() => setRows((rs) => rs.filter((x) => x.rid !== r.rid))}
                >
                  <Trash2 />
                </Button>
              ) : (
                <span />
              )}
            </div>
          ))}
          {rows.length === 0 && (
            <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
              No {meta.plural.toLowerCase()} yet. Add the first one.
            </p>
          )}
        </fieldset>
        {canEdit && (
          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="outline" size="sm" onClick={add} disabled={saving}>
              <Plus /> Add {meta.label.toLowerCase()}
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
