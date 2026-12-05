import { describe, expect, it } from "vitest";
import {
  PERMISSION_MODULES,
  PRESETS,
  can,
  computeEffective,
  diffOverrides,
  normalize,
  scopeOf,
} from "./permissions";

const employee = PRESETS.contributor.map();

describe("normalize", () => {
  it("fills every module and action, defaulting to false and the narrowest scope", () => {
    const n = normalize({});
    for (const m of PERMISSION_MODULES) {
      for (const a of m.actions) expect(n[m.key][a.key]).toBe(false);
      if ("scopes" in m) expect(n[m.key].scope).toBe(m.scopes[0]);
    }
  });
  it("drops invalid scope values", () => {
    expect(normalize({ projects: { scope: "self" } }).projects.scope).toBe("assigned");
  });
});

describe("can / scopeOf", () => {
  it("super admin can do everything with scope all", () => {
    const u = { isSuperAdmin: true, status: "active" };
    expect(can(u, "users", "create")).toBe(true);
    expect(scopeOf(u, "projects")).toBe("all");
  });
  it("disabled users can do nothing, even super admins", () => {
    expect(can({ isSuperAdmin: true, status: "disabled" }, "dashboard", "view")).toBe(false);
  });
  it("reads effective permissions", () => {
    const u = { status: "active", effectivePermissions: employee };
    expect(can(u, "tasks", "updateOwn")).toBe(true);
    expect(can(u, "users", "view")).toBe(false);
    expect(scopeOf(u, "projects")).toBe("assigned");
  });
});

describe("overrides", () => {
  it("computeEffective applies overrides on top of the role", () => {
    const eff = computeEffective(employee, { users: { view: true }, projects: { scope: "all" } });
    expect(eff.users.view).toBe(true);
    expect(eff.projects.scope).toBe("all");
    expect(eff.tasks.updateOwn).toBe(true);
  });
  it("diffOverrides stores only real differences and round-trips", () => {
    const edited = computeEffective(employee, { issues: { delete: true } });
    const diff = diffOverrides(employee, edited);
    expect(diff).toEqual({ issues: { delete: true } });
    expect(computeEffective(employee, diff)).toEqual(edited);
  });
  it("no changes → empty overrides (reset to role default)", () => {
    expect(diffOverrides(employee, employee)).toEqual({});
  });
});

describe("presets", () => {
  it("full grants every action", () => {
    const f = PRESETS.full.map();
    for (const m of PERMISSION_MODULES)
      for (const a of m.actions) expect(f[m.key][a.key]).toBe(true);
  });
  it("read only never grants a non-view action", () => {
    const r = PRESETS.readOnly.map();
    for (const m of PERMISSION_MODULES)
      for (const a of m.actions) if (a.key !== "view") expect(r[m.key][a.key]).toBe(false);
  });
  it("manager cannot administer users or roles", () => {
    const m = PRESETS.manager.map();
    expect(m.users.create).toBe(false);
    expect(m.roles.edit).toBe(false);
  });
});
