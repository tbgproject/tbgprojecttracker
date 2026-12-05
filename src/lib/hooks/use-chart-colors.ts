"use client";

import { useTheme } from "next-themes";

/**
 * SVG presentation attributes (Recharts fill/stroke) can't resolve CSS variables,
 * so charts get concrete colours for the current theme. Light/dark steps are chosen
 * separately (dark is not an automatic flip).
 */
export function useChartColors() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return {
    primary: dark ? "#f08a6c" : "#e8603f",
    primarySoft: dark ? "#a1a1aa" : "#71717a",
    grid: dark ? "rgba(255,255,255,0.08)" : "#ececef",
    tick: dark ? "#a1a1aa" : "#71717a",
    text: dark ? "#e4e4e7" : "#27272a",
    cursor: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)",
    surface: dark ? "#24201d" : "#ffffff",
    // categorical (dataviz reference palette, validated light + dark)
    series: dark
      ? ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"]
      : ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"],
    other: dark ? "#6b6b6b" : "#a3a3a3",
  };
}
