import { describe, expect, it } from "vitest";
import {
  computeRollup,
  currentPhase,
  effectiveWeights,
  equaliseWeights,
  expectedProgress,
  forecastEnd,
  phaseProgress,
  projectHealth,
  projectProgress,
  schedulePhases,
  slipDays,
  type PhaseCalc,
} from "./progress";

// "Web Project (Vendor-based)" weights / days from spec §5.1
const VENDOR = [
  ["vendor_hunting", 5, 7],
  ["vendor_selection", 5, 5],
  ["requirements", 10, 10],
  ["development", 45, 45],
  ["testing", 15, 14],
  ["deployment", 10, 5],
  ["live", 10, 3],
] as const;

function vendorPhases(start = "2026-12-01"): (PhaseCalc & { name: string })[] {
  return schedulePhases(
    start,
    VENDOR.map(([key, weight, days], i) => ({ key, name: key, weight, days, order: i })),
  ).map((p) => ({ ...p, status: "not_started" as const }));
}

describe("phaseProgress (§7.1)", () => {
  const base: PhaseCalc = {
    key: "a",
    order: 0,
    weight: 10,
    status: "in_progress",
    plannedStart: "2026-01-01",
    plannedEnd: "2026-01-10",
  };
  it("completed / skipped = 1, not started = 0", () => {
    expect(phaseProgress({ ...base, status: "completed" })).toBe(1);
    expect(phaseProgress({ ...base, status: "skipped" })).toBe(1);
    expect(phaseProgress({ ...base, status: "not_started", manualProgress: 80 })).toBe(0);
  });
  it("uses tasks when present, else manual %", () => {
    expect(phaseProgress({ ...base, tasksTotal: 4, tasksDone: 1, manualProgress: 90 })).toBe(0.25);
    expect(phaseProgress({ ...base, manualProgress: 40 })).toBe(0.4);
  });
});

describe("projectProgress (§7.2)", () => {
  it("ICCB acceptance: completing Vendor Hunting → 5%", () => {
    const ps = vendorPhases();
    ps[0].status = "completed";
    expect(projectProgress(ps)).toBe(5);
    expect(currentPhase(ps)?.key).toBe("vendor_selection");
  });
  it("redistributes skipped weight proportionally", () => {
    const ps = vendorPhases();
    ps[0].status = "skipped"; // 5% spread over the other 95
    const w = effectiveWeights(ps);
    expect(w.get("vendor_hunting")).toBe(0);
    expect([...w.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    ps[1].status = "completed";
    expect(projectProgress(ps)).toBe(Math.round((5 / 95) * 100));
  });
  it("all done = 100", () => {
    const ps = vendorPhases().map((p) => ({ ...p, status: "completed" as const }));
    expect(projectProgress(ps)).toBe(100);
  });
});

describe("expectedProgress (§7.3)", () => {
  it("is 0 before start and 100 after the end", () => {
    const ps = vendorPhases("2026-12-01");
    expect(expectedProgress(ps, "2026-11-01")).toBe(0);
    expect(expectedProgress(ps, "2027-12-01")).toBe(100);
  });
  it("counts the first phase fully once its last day arrives", () => {
    const ps = vendorPhases("2026-12-01"); // vendor hunting 01–07 Dec
    expect(expectedProgress(ps, "2026-12-07")).toBe(5);
  });
});

describe("health (§7.4)", () => {
  it("follows status for completed / on hold", () => {
    expect(
      projectHealth({ status: "completed", phases: vendorPhases(), today: "2026-12-01" }),
    ).toBe("completed");
    expect(projectHealth({ status: "on_hold", phases: vendorPhases(), today: "2026-12-01" })).toBe(
      "on_hold",
    );
  });
  it("on track at the start", () => {
    expect(projectHealth({ status: "active", phases: vendorPhases(), today: "2026-12-01" })).toBe(
      "on_track",
    );
  });
  it("delayed when a phase is past its planned end", () => {
    expect(projectHealth({ status: "active", phases: vendorPhases(), today: "2026-12-08" })).toBe(
      "delayed",
    );
  });
  it("at risk with critical issues or overdue tasks", () => {
    const ps = vendorPhases();
    expect(
      projectHealth({ status: "active", phases: ps, today: "2026-12-01", openCriticalIssues: 1 }),
    ).toBe("at_risk");
    expect(
      projectHealth({ status: "active", phases: ps, today: "2026-12-01", overdueTasks: 2 }),
    ).toBe("at_risk");
  });
  it("at risk when behind by 5–15 points, delayed above 15", () => {
    const ps = vendorPhases("2026-12-01");
    ps[0].status = "completed";
    ps[1].status = "completed";
    ps[2].status = "completed";
    ps[3].status = "in_progress"; // dev 23 Dec → 05 Feb, 45 days
    ps[3].manualProgress = 0;
    // progress = 20. Expected after ~20 days of dev: 20 + 45*20/45 ≈ 40 → delayed (gap 20)
    expect(projectHealth({ status: "active", phases: ps, today: "2027-01-11" })).toBe("delayed");
    // ~8 days in: expected 20 + 8 = 28 → gap 8 → at risk
    expect(projectHealth({ status: "active", phases: ps, today: "2026-12-30" })).toBe("at_risk");
  });
  it("all phases done → completed", () => {
    const ps = vendorPhases().map((p) => ({ ...p, status: "completed" as const }));
    expect(projectHealth({ status: "active", phases: ps, today: "2030-01-01" })).toBe("completed");
  });
});

describe("timeline (§7.5)", () => {
  it("schedules phases end to end, inclusive", () => {
    const ps = vendorPhases("2026-12-01");
    expect(ps[0]).toMatchObject({ plannedStart: "2026-12-01", plannedEnd: "2026-12-07" });
    expect(ps[1]).toMatchObject({ plannedStart: "2026-12-08", plannedEnd: "2026-12-12" });
    expect(ps.at(-1)?.plannedEnd).toBe("2027-02-27"); // 89 days total
  });
  it("slip days and forecast", () => {
    expect(slipDays("2027-03-15", "2027-03-10")).toBe(5);
    const ps = vendorPhases("2026-12-01");
    ps[0].status = "in_progress";
    expect(forecastEnd(ps, "2026-12-05")).toBe("2027-02-27"); // no overrun yet
    expect(forecastEnd(ps, "2026-12-10")).toBe("2027-03-02"); // 3 days overrun
  });
  it("computeRollup ties it together", () => {
    const ps = vendorPhases("2026-12-01");
    ps[0].status = "completed";
    const r = computeRollup({
      status: "active",
      phases: ps,
      baselineEndDate: "2027-02-27",
      today: "2026-12-05",
    });
    expect(r).toMatchObject({
      progress: 5,
      currentPhaseKey: "vendor_selection",
      slipDays: 0,
      health: "on_track",
    });
  });
});

describe("equaliseWeights", () => {
  it("sums to 100 with integers", () => {
    expect(equaliseWeights(3)).toEqual([34, 33, 33]);
    expect(equaliseWeights(7).reduce((a, b) => a + b, 0)).toBe(100);
  });
});
