"use client";

import { CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmtDate } from "@/lib/dates";
import { PRESET_LABEL, type DateRange, type RangePreset } from "@/lib/reports";

export function RangeFilter({
  preset,
  range,
  onChange,
}: {
  preset: RangePreset;
  range: DateRange;
  onChange: (patch: Record<string, string | null>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={preset}
        onValueChange={(v) =>
          onChange(
            v === "custom"
              ? { preset: v, from: range.from, to: range.to }
              : { preset: v, from: null, to: null },
          )
        }
      >
        <SelectTrigger size="sm" className="min-w-36" aria-label="Date range">
          <CalendarRange className="text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(PRESET_LABEL) as RangePreset[]).map((p) => (
            <SelectItem key={p} value={p}>
              {PRESET_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {preset === "custom" ? (
        <>
          <Input
            type="date"
            aria-label="From"
            className="h-7 w-36"
            value={range.from}
            max={range.to}
            onChange={(e) => e.target.value && onChange({ from: e.target.value })}
          />
          <span className="text-muted-foreground text-xs">→</span>
          <Input
            type="date"
            aria-label="To"
            className="h-7 w-36"
            value={range.to}
            min={range.from}
            onChange={(e) => e.target.value && onChange({ to: e.target.value })}
          />
        </>
      ) : (
        <span className="text-muted-foreground text-xs">
          {fmtDate(range.from)} – {fmtDate(range.to)}
        </span>
      )}
    </div>
  );
}
