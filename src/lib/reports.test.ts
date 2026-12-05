import { describe, expect, it } from "vitest";
import {
  byPerson,
  byProject,
  dailySeries,
  filterActivity,
  kpisFor,
  presetRange,
  projectShare,
  rangeBounds,
  type ActivityLike,
} from "./reports";

let n = 0;
const a = (
  type: string,
  dateKey: string,
  projectId = "p1",
  meta: Record<string, unknown> = {},
  actorId = "u1",
): ActivityLike => ({
  id: String(n++),
  actorId,
  projectId,
  projectName: projectId === "p1" ? "ICCB Website" : "Event",
  type,
  entityId: "e",
  summary: type,
  meta,
  dateKey,
});

const log = [
  a("task.completed", "2026-11-12", "p1", { onTime: true }),
  a("task.completed", "2026-11-14", "p1", { onTime: false }),
  a("update.posted", "2026-11-12", "p1", { hoursSpent: 3.5 }),
  a("update.posted", "2026-11-13", "p2", { hoursSpent: 1.25 }),
  a("issue.resolved", "2026-11-15", "p1"),
  a("issue.logged", "2026-11-15", "p2"),
  a("phase.completed", "2026-11-16", "p2"),
  a("task.completed", "2026-10-01", "p1", { onTime: true }), // outside range
  a("task.completed", "2026-11-20", "p1", { onTime: true }, "u2"), // other person
];
const range = { from: "2026-11-05", to: "2026-12-04" };

describe("ranges", () => {
  it("presets", () => {
    expect(presetRange("30", "2026-12-04")).toEqual({ from: "2026-11-05", to: "2026-12-04" });
    expect(presetRange("7", "2026-12-04")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(presetRange("this_month", "2026-12-04")).toEqual({
      from: "2026-12-01",
      to: "2026-12-04",
    });
    expect(presetRange("last_month", "2026-12-04")).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });
  it("bounds are Dhaka midnights", () => {
    const b = rangeBounds({ from: "2026-12-01", to: "2026-12-01" });
    expect(b.start.toISOString()).toBe("2026-11-30T18:00:00.000Z");
    expect(b.end.toISOString()).toBe("2026-12-01T18:00:00.000Z");
  });
});

describe("employee report", () => {
  const mine = filterActivity(
    log.filter((x) => x.actorId === "u1"),
    range,
  );
  it("KPIs count exactly what's in the log", () => {
    const k = kpisFor(mine);
    expect(k).toMatchObject({
      tasksCompleted: 2,
      updatesPosted: 2,
      hoursLogged: 4.75,
      issuesLogged: 1,
      issuesResolved: 1,
      phasesCompleted: 1,
      onTimePct: 50,
    });
  });
  it("per-project rows add up to the total", () => {
    const rows = byProject(mine);
    expect(
      rows.map((r) => [
        r.projectName,
        r.tasksCompleted,
        r.updatesPosted,
        r.issuesResolved,
        r.hoursLogged,
      ]),
    ).toEqual([
      ["ICCB Website", 2, 1, 1, 3.5],
      ["Event", 0, 1, 0, 1.25],
    ]);
    expect(rows.reduce((s, r) => s + r.total, 0)).toBe(mine.length);
  });
  it("project filter", () => {
    expect(kpisFor(filterActivity(log, range, "p2")).updatesPosted).toBe(1);
  });
  it("daily series covers every day", () => {
    const s = dailySeries(mine, range);
    expect(s).toHaveLength(30);
    expect(s.find((d) => d.date === "2026-11-12")?.count).toBe(2);
  });
  it("share folds to Other past the top N", () => {
    expect(projectShare(byProject(mine), 1)).toEqual([
      { key: "p1", name: "ICCB Website", value: 4 },
      { key: "__other", name: "Other", value: 3 },
    ]);
  });
  it("team comparison by person", () => {
    const m = byPerson(filterActivity(log, range));
    expect(m.get("u2")?.tasksCompleted).toBe(1);
    expect(m.get("u1")?.tasksCompleted).toBe(2);
  });
});
