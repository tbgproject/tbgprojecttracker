"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtDate } from "@/lib/dates";
import { useChartColors } from "@/lib/hooks/use-chart-colors";

/** Daily activity bars — single series (accent), no legend, rounded data end, recessive grid. */
export function DailyActivityChart({
  data,
  height = 180,
  animate = true,
}: {
  data: { date: string; count: number }[];
  height?: number;
  animate?: boolean;
}) {
  const c = useChartColors();
  const total = data.reduce((s, d) => s + d.count, 0);
  if (total === 0)
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">No activity in this period.</p>
    );
  const every = Math.ceil(data.length / 8);
  return (
    <div
      style={{ height }}
      role="img"
      aria-label={`Daily activity, ${total} actions over ${data.length} days`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
          barCategoryGap={2}
        >
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            interval={every - 1}
            tick={{ fill: c.tick, fontSize: 10 }}
            tickFormatter={(d: string) => fmtDate(d).slice(0, 6)}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: c.tick, fontSize: 10 }}
          />
          <Tooltip
            cursor={{ fill: c.cursor }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-sm">
                  <p className="font-medium">
                    {fmtDate((payload[0].payload as { date: string }).date)}
                  </p>
                  <p className="text-muted-foreground">{payload[0].value} action(s)</p>
                </div>
              ) : null
            }
          />
          <Bar
            dataKey="count"
            fill={c.primary}
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
            isAnimationActive={animate}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Project share donut. Colours follow the entity in fixed order (slot 1…5, then grey "Other");
 * a legend with values and % is always shown, so identity never relies on colour alone.
 */
export function ShareDonut({
  data,
  animate = true,
}: {
  data: { key: string; name: string; value: number }[];
  animate?: boolean;
}) {
  const c = useChartColors();
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0)
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        No project activity in this period.
      </p>
    );
  const color = (i: number, key: string) =>
    key === "__other" ? c.other : c.series[i % c.series.length];
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="size-40 shrink-0"
        role="img"
        aria-label={`Share by project: ${data.map((d) => `${d.name} ${Math.round((d.value / total) * 100)}%`).join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={data.length > 1 ? 1.5 : 0}
              stroke={c.surface}
              strokeWidth={2}
              isAnimationActive={animate}
            >
              {data.map((d, i) => (
                <Cell key={d.key} fill={color(i, d.key)} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-sm">
                    <p className="font-medium">{payload[0].name}</p>
                    <p className="text-muted-foreground">
                      {payload[0].value} action(s) ·{" "}
                      {Math.round((Number(payload[0].value) / total) * 100)}%
                    </p>
                  </div>
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.key} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: color(i, d.key) }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate" title={d.name}>
              {d.name}
            </span>
            <span className="tabular-nums">{d.value}</span>
            <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">
              {Math.round((d.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
