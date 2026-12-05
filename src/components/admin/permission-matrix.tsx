"use client";

import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  PERMISSION_MODULES,
  PRESETS,
  SCOPE_LABELS,
  normalize,
  type ModuleDef,
  type PermissionMap,
  type PresetKey,
  type Scope,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

/**
 * Module × action matrix, generated from PERMISSION_MODULES.
 * With `baseline` (the role's permissions) it marks overridden cells and offers reset.
 */
export function PermissionMatrix({
  value,
  onChange,
  baseline,
  disabled,
}: {
  value: PermissionMap;
  onChange: (next: PermissionMap) => void;
  baseline?: PermissionMap;
  disabled?: boolean;
}) {
  const v = normalize(value);
  const base = baseline ? normalize(baseline) : null;
  const overrideCount = base
    ? PERMISSION_MODULES.reduce(
        (n, m) => n + Object.keys(v[m.key]).filter((k) => v[m.key][k] !== base[m.key][k]).length,
        0,
      )
    : 0;

  const set = (module: string, key: string, val: boolean | Scope) => {
    const next = normalize(value) as Record<string, Record<string, boolean | Scope>>;
    next[module] = { ...next[module], [key]: val };
    onChange(next as PermissionMap);
  };
  const setRow = (m: ModuleDef, on: boolean) => {
    const next = normalize(value) as Record<string, Record<string, boolean | Scope>>;
    const row = { ...next[m.key] };
    for (const a of m.actions) row[a.key] = on;
    next[m.key] = row;
    onChange(next as PermissionMap);
  };
  const resetRow = (m: ModuleDef) => {
    if (!base) return;
    const next = normalize(value) as Record<string, Record<string, boolean | Scope>>;
    next[m.key] = { ...base[m.key as keyof typeof base] };
    onChange(next as PermissionMap);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground mr-1 text-xs font-medium">Presets</span>
        {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
          <Tooltip key={k}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => onChange(PRESETS[k].map())}
              >
                {PRESETS[k].label}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{PRESETS[k].description}</TooltipContent>
          </Tooltip>
        ))}
        {base && (
          <div className="ml-auto flex items-center gap-2">
            {overrideCount > 0 && (
              <Badge
                variant="secondary"
                className="bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300"
              >
                {overrideCount} override{overrideCount === 1 ? "" : "s"}
              </Badge>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || overrideCount === 0}
              onClick={() => onChange(base)}
            >
              <RotateCcw /> Reset to role default
            </Button>
          </div>
        )}
      </div>

      <div className="divide-y rounded-xl border">
        {(PERMISSION_MODULES as readonly ModuleDef[]).map((m) => {
          const row = v[m.key as keyof typeof v];
          const baseRow = base?.[m.key as keyof typeof base];
          const rowOverridden = !!baseRow && Object.keys(row).some((k) => row[k] !== baseRow[k]);
          const allOn = m.actions.every((a) => row[a.key] === true);
          return (
            <div
              key={m.key}
              className={cn(
                "grid gap-3 p-3 md:grid-cols-[200px_1fr_170px] md:items-center",
                rowOverridden && "bg-amber-50/60 dark:bg-amber-500/5",
              )}
            >
              <div className="flex items-start gap-2">
                <Checkbox
                  className="mt-0.5"
                  aria-label={`All ${m.label} actions`}
                  checked={
                    allOn ? true : m.actions.some((a) => row[a.key]) ? "indeterminate" : false
                  }
                  disabled={disabled}
                  onCheckedChange={(c) => setRow(m, c === true)}
                />
                <div className="min-w-0">
                  <p className="text-sm leading-tight font-medium">{m.label}</p>
                  <p className="text-muted-foreground text-xs">{m.description}</p>
                  {rowOverridden && (
                    <button
                      type="button"
                      className="mt-1 text-xs text-amber-700 hover:underline dark:text-amber-400"
                      onClick={() => resetRow(m)}
                      disabled={disabled}
                    >
                      Overridden · reset
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {m.actions.map((a) => {
                  const id = `perm-${m.key}-${a.key}`;
                  const changed = !!baseRow && baseRow[a.key] !== row[a.key];
                  return (
                    <label
                      key={a.key}
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id={id}
                        checked={row[a.key] === true}
                        disabled={disabled}
                        onCheckedChange={(c) => set(m.key, a.key, c === true)}
                      />
                      <span
                        className={cn(changed && "font-medium text-amber-700 dark:text-amber-400")}
                      >
                        {a.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div>
                {m.scopes ? (
                  <Select
                    value={row.scope as string}
                    disabled={disabled}
                    onValueChange={(s) => set(m.key, "scope", s as Scope)}
                  >
                    <SelectTrigger
                      size="sm"
                      className={cn(
                        "w-full",
                        baseRow && baseRow.scope !== row.scope && "border-amber-400",
                      )}
                      aria-label={`${m.label} scope`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {m.scopes.map((s) => (
                        <SelectItem key={s} value={s}>
                          {SCOPE_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="text-muted-foreground text-xs">—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
