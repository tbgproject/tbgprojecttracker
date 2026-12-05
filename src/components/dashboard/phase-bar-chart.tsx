"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChartColors } from "@/lib/hooks/use-chart-colors";

type Row = { phase: string; count: number };

/**
 * "How many projects are in each phase" — single series, so one accent colour and no legend
 * (the card title names it). Thin bars, rounded data end, recessive grid, hover tooltip.
 */
export function PhaseBarChart({ data }: { data: Row[] }) {
  const c = useChartColors();
  if (data.length === 0) {
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">No active projects yet.</p>
    );
  }
  const height = Math.max(160, data.length * 36 + 40);
  return (
    <div
      style={{ height }}
      role="img"
      aria-label={`Projects by phase: ${data.map((d) => `${d.phase} ${d.count}`).join(", ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
          barCategoryGap={10}
        >
          <CartesianGrid horizontal={false} stroke={c.grid} strokeDasharray="0" />
          <XAxis
            type="number"
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: c.tick, fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="phase"
            width={150}
            tickLine={false}
            axisLine={false}
            tick={{ fill: c.text, fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: c.cursor }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-sm">
                  <p className="font-medium">{(payload[0].payload as Row).phase}</p>
                  <p className="text-muted-foreground">
                    {(payload[0].payload as Row).count} project
                    {(payload[0].payload as Row).count === 1 ? "" : "s"}
                  </p>
                </div>
              ) : null
            }
          />
          <Bar
            dataKey="count"
            fill={c.primary}
            radius={[0, 4, 4, 0]}
            maxBarSize={18}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
