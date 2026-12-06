/**
 * Module × action permission model (spec §4.2).
 * Single source of truth for client UI gating, API checks and the admin matrix UI.
 * To add a module: add one entry to PERMISSION_MODULES (and a rules helper if it guards reads).
 */

export type Scope = "all" | "assigned" | "self";

export type ModuleDef = {
  key: string;
  label: string;
  description: string;
  actions: { key: string; label: string }[];
  /** Allowed scope values, most restrictive first. Omitted = module has no scope. */
  scopes?: Scope[];
};

export const PERMISSION_MODULES = [
  {
    key: "dashboard",
    label: "Dashboard",
    description: "Home dashboard and KPIs",
    actions: [{ key: "view", label: "View" }],
  },
  {
    key: "projects",
    label: "Projects",
    description: "Project records",
    actions: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Edit" },
      { key: "archive", label: "Delete / archive" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "lifecycle",
    label: "Lifecycle & timeline",
    description: "Phases, Gantt and timeline changes",
    actions: [
      { key: "view", label: "View" },
      { key: "editPhases", label: "Edit phases" },
      { key: "changeTimeline", label: "Change timeline" },
      { key: "complete", label: "Complete phase" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "team",
    label: "Team",
    description: "Project members",
    actions: [
      { key: "view", label: "View" },
      { key: "manage", label: "Manage members" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "tasks",
    label: "Tasks",
    description: "Tasks and work updates",
    actions: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "editAny", label: "Edit any" },
      { key: "updateOwn", label: "Update own" },
      { key: "delete", label: "Delete" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "issues",
    label: "Issues",
    description: "Issue log",
    actions: [
      { key: "view", label: "View" },
      { key: "log", label: "Log" },
      { key: "assign", label: "Assign" },
      { key: "resolve", label: "Resolve" },
      { key: "close", label: "Close / reopen" },
      { key: "delete", label: "Delete" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "chat",
    label: "Chat",
    description: "Project chat",
    actions: [
      { key: "view", label: "View" },
      { key: "post", label: "Post" },
    ],
    scopes: ["assigned", "all"],
  },
  {
    key: "reportsEmployee",
    label: "Employee reports",
    description: "Per-person activity reports",
    actions: [{ key: "view", label: "View" }],
    scopes: ["self", "all"],
  },
  {
    key: "reportsManagement",
    label: "Management reports",
    description: "Portfolio reporting",
    actions: [
      { key: "view", label: "View" },
      { key: "export", label: "Export" },
    ],
  },
  {
    key: "users",
    label: "Users",
    description: "User accounts",
    actions: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Edit" },
      { key: "disable", label: "Disable" },
      { key: "resetPassword", label: "Reset password" },
    ],
  },
  {
    key: "roles",
    label: "Roles",
    description: "Role templates",
    actions: [
      { key: "view", label: "View" },
      { key: "edit", label: "Edit" },
    ],
  },
  {
    key: "templates",
    label: "Lifecycle templates",
    description: "Reusable phase templates",
    actions: [
      { key: "view", label: "View" },
      { key: "edit", label: "Edit" },
    ],
  },
  {
    key: "codeSettings",
    label: "Project code settings",
    description: "Project types, companies and phase codes",
    actions: [
      { key: "view", label: "View" },
      { key: "edit", label: "Edit" },
    ],
  },
  {
    key: "activity",
    label: "Activity log",
    description: "Audit trail",
    actions: [{ key: "view", label: "View" }],
    scopes: ["assigned", "all"],
  },
] as const satisfies readonly ModuleDef[];

type Modules = (typeof PERMISSION_MODULES)[number];
export type ModuleKey = Modules["key"];
export type ActionOf<M extends ModuleKey> = Extract<Modules, { key: M }>["actions"][number]["key"];

/** Stored shape: { projects: { view: true, create: false, scope: "assigned" }, ... } */
export type ModulePerms = Record<string, boolean | Scope>;
export type PermissionMap = Partial<Record<ModuleKey, ModulePerms>>;

export const SCOPE_LABELS: Record<Scope, string> = {
  all: "All projects",
  assigned: "Assigned only",
  self: "Self only",
};

export const MODULE_MAP = Object.fromEntries(
  (PERMISSION_MODULES as readonly ModuleDef[]).map((m) => [m.key, m]),
) as Record<ModuleKey, ModuleDef>;

/** Minimal user shape needed for checks (works with Firestore doc data on client and server). */
export type PermissionSubject = {
  isSuperAdmin?: boolean;
  status?: string;
  effectivePermissions?: PermissionMap;
};

export function can<M extends ModuleKey>(
  user: PermissionSubject | null | undefined,
  module: M,
  action: ActionOf<M>,
): boolean {
  if (!user || user.status !== "active") return false;
  if (user.isSuperAdmin) return true;
  return user.effectivePermissions?.[module]?.[action] === true;
}

export function scopeOf(user: PermissionSubject | null | undefined, module: ModuleKey): Scope {
  if (user?.isSuperAdmin) return "all";
  const def = MODULE_MAP[module];
  const s = user?.effectivePermissions?.[module]?.scope;
  if (typeof s === "string" && def.scopes?.includes(s)) return s;
  return def.scopes?.[0] ?? "all";
}

/** Fills every module/action with a value so maps are always complete. */
export function normalize(map: PermissionMap | undefined): Required<PermissionMap> {
  const out = {} as Required<PermissionMap>;
  for (const m of PERMISSION_MODULES) {
    const src = map?.[m.key] ?? {};
    const mod: ModulePerms = {};
    for (const a of m.actions) mod[a.key] = src[a.key] === true;
    if ("scopes" in m) {
      const s = src.scope;
      mod.scope =
        typeof s === "string" && (m.scopes as readonly string[]).includes(s) ? s : m.scopes[0];
    }
    out[m.key] = mod;
  }
  return out;
}

/** effective = role permissions with per-user overrides applied on top. */
export function computeEffective(
  rolePerms: PermissionMap | undefined,
  overrides: PermissionMap | undefined,
): Required<PermissionMap> {
  const base = normalize(rolePerms);
  if (!overrides) return base;
  for (const m of PERMISSION_MODULES) {
    const o = overrides[m.key];
    if (!o) continue;
    for (const [k, v] of Object.entries(o)) {
      if (k === "scope" ? "scopes" in m && typeof v === "string" : typeof v === "boolean") {
        base[m.key][k] = v;
      }
    }
  }
  return normalize(base);
}

/** Overrides = only the cells where `value` differs from the role baseline. */
export function diffOverrides(
  rolePerms: PermissionMap | undefined,
  value: PermissionMap,
): PermissionMap {
  const base = normalize(rolePerms);
  const next = normalize(value);
  const out: PermissionMap = {};
  for (const m of PERMISSION_MODULES) {
    const diff: ModulePerms = {};
    for (const [k, v] of Object.entries(next[m.key])) {
      if (base[m.key][k] !== v) diff[k] = v;
    }
    if (Object.keys(diff).length) out[m.key] = diff;
  }
  return out;
}

// ─── Presets (spec §4.2) ────────────────────────────────────────────────────

function build(
  fn: (m: ModuleDef) => { actions: string[]; scope?: Scope },
): Required<PermissionMap> {
  const map: PermissionMap = {};
  for (const m of PERMISSION_MODULES) {
    const { actions, scope } = fn(m);
    const mod: ModulePerms = {};
    for (const a of m.actions) mod[a.key] = actions.includes(a.key);
    if (scope) mod.scope = scope;
    map[m.key] = mod;
  }
  return normalize(map);
}

const ADMIN_ONLY = new Set(["users", "roles", "templates", "codeSettings"]);

export const PRESETS = {
  readOnly: {
    label: "Read only",
    description: "Can view assigned projects. No changes.",
    map: () =>
      build((m) =>
        ADMIN_ONLY.has(m.key) || m.key === "reportsManagement"
          ? { actions: [] }
          : { actions: ["view"], scope: m.scopes?.[0] },
      ),
  },
  contributor: {
    label: "Contributor",
    description: "Works on assigned projects: tasks, updates, issues, chat.",
    map: () =>
      build((m) => {
        const a: Record<string, string[]> = {
          dashboard: ["view"],
          projects: ["view"],
          lifecycle: ["view"],
          team: ["view"],
          tasks: ["view", "create", "updateOwn"],
          issues: ["view", "log", "resolve"],
          chat: ["view", "post"],
          reportsEmployee: ["view"],
          activity: ["view"],
        };
        return { actions: a[m.key] ?? [], scope: m.scopes?.[0] };
      }),
  },
  manager: {
    label: "Manager",
    description: "Runs projects end to end. No user or role admin.",
    map: () =>
      build((m) =>
        m.key === "users" || m.key === "roles" || m.key === "codeSettings"
          ? { actions: ["view"] }
          : { actions: m.actions.map((a) => a.key), scope: "all" },
      ),
  },
  full: {
    label: "Full",
    description: "Everything, across all projects.",
    map: () => build((m) => ({ actions: m.actions.map((a) => a.key), scope: "all" })),
  },
} as const;

export type PresetKey = keyof typeof PRESETS;

/** Roles seeded on first run. */
export const SYSTEM_ROLES = [
  { id: "admin", name: "Admin", description: "Full access to every module.", preset: "full" },
  {
    id: "staff",
    name: "Staff",
    description: "Manages projects across the company.",
    preset: "manager",
  },
  {
    id: "employee",
    name: "Employee",
    description: "Works on assigned projects.",
    preset: "contributor",
  },
] as const satisfies readonly {
  id: string;
  name: string;
  description: string;
  preset: PresetKey;
}[];
