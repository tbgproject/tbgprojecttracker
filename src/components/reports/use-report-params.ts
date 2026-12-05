"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { dateKey } from "@/lib/dates";
import { presetRange, rangeBounds, type DateRange, type RangePreset } from "@/lib/reports";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Report filters live in the URL so reports are shareable and the print route sees the same view. */
export function useReportParams(defaults: { person?: string | null } = {}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const today = dateKey();

  const preset = (params.get("preset") as RangePreset) || "30";
  const range: DateRange = useMemo(() => {
    if (preset === "custom") {
      const from = params.get("from") ?? "";
      const to = params.get("to") ?? "";
      if (DATE.test(from) && DATE.test(to) && from <= to) return { from, to };
      return presetRange("30", today);
    }
    return presetRange(
      preset in { "7": 1, "30": 1, "90": 1, this_month: 1, last_month: 1 }
        ? (preset as Exclude<RangePreset, "custom">)
        : "30",
      today,
    );
  }, [preset, params, today]);
  const bounds = useMemo(() => rangeBounds(range), [range]);

  const set = (patch: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    router.replace(`${pathname}?${sp}`, { scroll: false });
  };

  return {
    preset,
    range,
    bounds,
    person: params.get("person") ?? defaults.person ?? null,
    project: params.get("project"),
    query: params.toString(),
    set,
  };
}
