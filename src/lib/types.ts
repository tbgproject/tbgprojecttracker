import type { PermissionMap } from "./permissions";

/** Firestore Timestamp-like (client or admin SDK). */
export type TS = { toDate(): Date; toMillis(): number };

export type UserStatus = "active" | "disabled" | "deleted";

export type UserDoc = {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  designation?: string;
  department?: string;
  avatarColor: string;
  /** Profile picture link (https). Empty = initials. */
  photoURL?: string;
  roleId: string;
  isSuperAdmin: boolean;
  permissionOverrides?: PermissionMap;
  effectivePermissions?: PermissionMap;
  status: UserStatus;
  mustChangePassword: boolean;
  lastLoginAt?: TS | null;
  createdAt?: TS;
  updatedAt?: TS;
};

export type RoleDoc = {
  id: string;
  name: string;
  description?: string;
  permissions: PermissionMap;
  isSystem: boolean;
  createdAt?: TS;
  updatedAt?: TS;
};

export const AVATAR_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#64748b",
] as const;

// ─── Lifecycle / projects (spec §6.3–6.5) ────────────────────────────────────
import type { Health, PhaseStatus, ProjectStatus } from "./progress";
export type { Health, PhaseStatus, ProjectStatus };

export type TemplatePhase = {
  key: string;
  name: string;
  description: string;
  weight: number;
  defaultDays: number;
  checklist: string[];
  /** Phase master link (Admin → Project Code Settings → Phases). Missing only before migration. */
  phaseMasterId?: string;
  phaseCode?: string;
};

export type LifecycleTemplateDoc = {
  id: string;
  name: string;
  description: string;
  phases: TemplatePhase[];
  isActive: boolean;
  createdAt?: TS;
  updatedAt?: TS;
};

export type ProjectRole = "manager" | "member" | "viewer";
export type Priority = "low" | "medium" | "high" | "critical";

export type CodeHistoryEntry = {
  code: string;
  phaseCode: string | null;
  phaseName: string | null;
  changedAt: TS | null;
  changedBy: string;
  /** Super Admin identity changes (type / company / date) carry a reason. */
  reason?: string | null;
};

export type ProjectDoc = {
  id: string;
  /** Full code, e.g. 2612.01.01.0001.05 (legacy "TBG-0001" until the migration runs). */
  code: string;
  /** YYMM.TT.CC.SSSS — never changes on its own. */
  baseCode?: string;
  serial?: number;
  projectTypeId?: string;
  typeCode?: string;
  companyId?: string;
  companyCode?: string;
  /** yyyy-MM-dd — drives the YYMM segment. */
  projectDate?: string;
  currentPhaseCode?: string | null;
  codeHistory?: CodeHistoryEntry[];
  /** Current + old codes and their prefixes (array-contains search). */
  codeSearch?: string[];
  /** Pre-migration code (TBG-0001), still searchable. */
  legacyCode?: string | null;
  name: string;
  description: string;
  category: string;
  priority: Priority;
  status: ProjectStatus;
  client: string;
  managerId: string;
  vendor: { name: string; contactPerson: string; phone: string; email: string } | null;
  startDate: string;
  plannedEndDate: string | null;
  baselineEndDate: string | null;
  forecastEndDate: string | null;
  memberIds: string[];
  memberRoles: Record<string, ProjectRole>;
  templateId: string | null;
  // roll-ups (server only)
  progress: number;
  expectedProgress: number;
  health: Health;
  currentPhaseKey: string | null;
  currentPhaseName: string | null;
  slipDays: number;
  overduePhases: number;
  phaseCount: number;
  currentPhaseEnd?: string | null;
  rollupDate?: string;
  completedAt?: string | null;
  taskCounts: { total: number; done: number; overdue: number };
  issueCounts: { open: number; critical: number; resolved: number };
  lastActivityAt: TS | null;
  lastActivitySummary: string | null;
  createdAt?: TS;
  updatedAt?: TS;
  createdBy?: string;
};

export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
  doneBy: string | null;
  doneAt: string | null;
};

export type PhaseDoc = {
  id: string;
  key: string;
  name: string;
  phaseMasterId?: string | null;
  phaseCode?: string | null;
  description: string;
  order: number;
  weight: number;
  status: PhaseStatus;
  plannedStart: string;
  plannedEnd: string;
  baselineStart: string;
  baselineEnd: string;
  actualStart: string | null;
  actualEnd: string | null;
  ownerId: string | null;
  checklist: ChecklistItem[];
  manualProgress: number;
  progress: number;
  tasksTotal: number;
  tasksDone: number;
  signOffNote: string | null;
  completedBy: string | null;
};

export type TimelineChangeDoc = {
  id: string;
  actorId: string;
  reason: string;
  changes: {
    phaseId: string;
    phaseName: string;
    oldStart: string;
    oldEnd: string;
    newStart: string;
    newEnd: string;
  }[];
  createdAt?: TS;
};

export type ActivityDoc = {
  id: string;
  actorId: string;
  projectId: string | null;
  projectName: string | null;
  type: string;
  entityType: string;
  entityId: string;
  summary: string;
  meta: Record<string, unknown>;
  createdAt?: TS;
  dateKey: string;
};

// ─── Tasks & work updates (spec §6.6–6.7) ────────────────────────────────────
export type TaskStatus = "todo" | "in_progress" | "blocked" | "in_review" | "done";
export type LinkRef = { url: string; label: string };

export type TaskDoc = {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  phaseId: string | null;
  assigneeIds: string[];
  status: TaskStatus;
  priority: Priority;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  completedBy: string | null;
  estimateHours: number | null;
  hoursLogged: number;
  updateCount: number;
  lastUpdateAt: TS | null;
  order: number;
  links: LinkRef[];
  createdBy: string;
  createdAt?: TS;
  updatedAt?: TS;
};

export type WorkUpdateDoc = {
  id: string;
  projectId: string;
  taskId: string;
  taskTitle: string;
  authorId: string;
  text: string;
  hoursSpent: number | null;
  statusChange: { from: TaskStatus; to: TaskStatus } | null;
  progressNote: string;
  links: LinkRef[];
  createdAt?: TS;
};

// ─── Issues (spec §6.8) ──────────────────────────────────────────────────────
export type IssueType = "bug" | "blocker" | "risk" | "change_request" | "question";
export type IssueSeverity = "low" | "medium" | "high" | "critical";
export type IssueStatus = "open" | "in_progress" | "resolved" | "closed" | "reopened";

export type IssueDoc = {
  id: string;
  projectId: string;
  projectName: string;
  number: number;
  title: string;
  description: string;
  type: IssueType;
  severity: IssueSeverity;
  status: IssueStatus;
  phaseId: string | null;
  reportedBy: string;
  assigneeId: string | null;
  resolvedBy: string | null;
  resolvedAt: TS | null;
  resolutionNote: string | null;
  closedBy: string | null;
  closedAt: TS | null;
  dueDate: string | null;
  links: LinkRef[];
  commentCount: number;
  createdAt?: TS;
  updatedAt?: TS;
};

export type IssueEventDoc = {
  id: string;
  actorId: string;
  type: "logged" | "assigned" | "started" | "resolved" | "closed" | "reopened" | "edited";
  from?: string | null;
  to?: string | null;
  note?: string | null;
  createdAt?: TS;
};

export type CommentDoc = { id: string; authorId: string; text: string; createdAt?: TS };

export type DeletionDoc = {
  id: string;
  actorId: string;
  entityType: string;
  entityId: string;
  label: string;
  projectId: string | null;
  projectName: string | null;
  details: Record<string, unknown>;
  reason: string;
  createdAt?: TS;
  dateKey: string;
};

// ─── Project code masters ────────────────────────────────────────────────────
export type CodeMasterDoc = {
  id: string;
  /** 2-digit, zero-padded, unique within its master. Locked once usageCount > 0. */
  code: string;
  name: string;
  isActive: boolean;
  /** Server-maintained: projects (types / companies) or project phases (phases) using it. */
  usageCount: number;
  createdAt?: TS;
  updatedAt?: TS;
};
