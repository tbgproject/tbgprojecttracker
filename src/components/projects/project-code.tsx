"use client";

import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UserName } from "@/components/users/avatar-stack";
import { fmtDateTime } from "@/lib/dates";
import { parseCode, SEGMENTS, type SegmentKey } from "@/lib/project-code";
import type { CodeHistoryEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Project code chip. Each segment explains itself on hover (with the master names when given).
 * Legacy codes (TBG-0001) render as plain monospace text.
 */
export function ProjectCode({
  code,
  highlightPhase = false,
  preview = false,
  names,
  size = "sm",
  className,
}: {
  code: string | null | undefined;
  /** Emphasise the phase segment (project header). */
  highlightPhase?: boolean;
  /** Marks the serial as the next expected number. */
  preview?: boolean;
  /** Optional per-segment names, e.g. { type: "Website", phase: "Testing" }. */
  names?: Partial<Record<SegmentKey, string | null | undefined>>;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const parsed = parseCode(code);
  const text = size === "xs" ? "text-xs" : size === "md" ? "text-base" : "text-sm";
  if (!parsed) {
    return (
      <span className={cn("text-muted-foreground font-mono", text, className)}>{code || "—"}</span>
    );
  }
  const segs = SEGMENTS.filter((s) => parsed[s.key]);
  return (
    <span
      className={cn(
        "bg-muted/60 inline-flex items-center rounded-md px-1.5 py-0.5 font-mono whitespace-nowrap tabular-nums ring-1 ring-black/5 dark:ring-white/10",
        text,
        className,
      )}
      aria-label={`Project code ${code}${preview ? " (preview)" : ""}`}
    >
      {segs.map((s, i) => (
        <span key={s.key} className="inline-flex items-center">
          {i > 0 && <span className="text-muted-foreground/60">.</span>}
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className={cn(
                  "cursor-default rounded-sm px-px outline-none focus-visible:ring-2",
                  s.key === "phase" && highlightPhase && "bg-primary/15 text-primary font-semibold",
                  s.key === "serial" && preview && "text-muted-foreground italic",
                )}
              >
                {parsed[s.key]}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {s.label}
              {names?.[s.key] ? `: ${names[s.key]}` : ""}
              {s.key === "serial" && preview ? " (preview — final number is set on save)" : ""}
            </TooltipContent>
          </Tooltip>
        </span>
      ))}
      {preview && (
        <span className="text-muted-foreground ml-1.5 font-sans text-[11px]">(preview)</span>
      )}
    </span>
  );
}

/** Every code the project has had, newest first. */
export function CodeHistoryButton({ history }: { history: CodeHistoryEntry[] | undefined }) {
  if (!history?.length) return null;
  const items = [...history].reverse();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Code history">
          <History />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96">
        <p className="mb-2 text-sm font-medium">Code history</p>
        <ol className="max-h-72 space-y-2 overflow-y-auto">
          {items.map((h, i) => (
            <li key={`${h.code}-${i}`} className="border-l-2 pl-3 text-xs">
              <div className="flex items-center gap-2">
                <ProjectCode code={h.code} size="xs" />
                {i === 0 && <span className="text-primary">current</span>}
              </div>
              <p className="text-muted-foreground mt-0.5">
                {h.phaseName ?? "—"} · {fmtDateTime(h.changedAt)} ·{" "}
                {h.changedBy === "migration" ? "migration" : <UserName uid={h.changedBy} />}
              </p>
              {h.reason && <p className="mt-0.5">“{h.reason}”</p>}
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
