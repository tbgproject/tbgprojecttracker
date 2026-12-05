"use client";

import { useState } from "react";
import { LayoutGrid, List } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { ReportKpi, type KpiTone } from "./report-document";

export type KpiItem = {
  label: string;
  value: string | number;
  /** plain-language meaning */
  desc: string;
  hint?: string;
  tone: KpiTone;
};

const DOT: Record<KpiTone, string> = {
  indigo: "bg-indigo-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  slate: "bg-slate-400",
};

/**
 * KPIs as cards (default) or as a plain list with what each number means.
 * Print always uses cards with their explanation.
 */
export function KpiBoard({
  items,
  print = false,
  columns = 4,
}: {
  items: KpiItem[];
  print?: boolean;
  columns?: 3 | 4;
}) {
  const [view, setView] = useState<"cards" | "list">("cards");
  const grid = columns === 3 ? "md:grid-cols-3" : "md:grid-cols-4";
  return (
    <div className="space-y-3">
      {!print && (
        <div className="flex justify-end">
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={view}
            onValueChange={(v) => v && setView(v as "cards" | "list")}
            aria-label="KPI view"
          >
            <ToggleGroupItem
              value="cards"
              aria-label="Card view"
              className="gap-1.5 px-2.5 text-xs"
            >
              <LayoutGrid className="size-3.5" /> Cards
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view" className="gap-1.5 px-2.5 text-xs">
              <List className="size-3.5" /> List
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}
      {print || view === "cards" ? (
        <div className={cn("stagger grid grid-cols-2 gap-3", grid)}>
          {items.map((k) => (
            <ReportKpi
              key={k.label}
              label={k.label}
              value={k.value}
              hint={k.hint}
              desc={k.desc}
              tone={k.tone}
            />
          ))}
        </div>
      ) : (
        <div className="animate-rise overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground bg-indigo-50/60 text-[11px] uppercase dark:bg-white/[0.03]">
              <tr>
                <th className="px-4 py-2.5 text-left font-medium">Measure</th>
                <th className="px-4 py-2.5 text-right font-medium">Value</th>
                <th className="px-4 py-2.5 text-left font-medium">What it means</th>
              </tr>
            </thead>
            <tbody>
              {items.map((k) => (
                <tr key={k.label} className="border-t">
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    <span className={cn("mr-2 inline-block size-2 rounded-full", DOT[k.tone])} />
                    {k.label}
                  </td>
                  <td className="px-4 py-3 text-right text-base font-semibold whitespace-nowrap tabular-nums">
                    {k.value}
                    {k.hint && (
                      <span className="text-muted-foreground block text-[11px] font-normal">
                        {k.hint}
                      </span>
                    )}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 text-[13px]">{k.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
