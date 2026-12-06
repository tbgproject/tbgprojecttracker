import {
  BarChart3,
  Briefcase,
  CheckSquare,
  FolderKanban,
  Hash,
  LayoutDashboard,
  Layers,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ModuleKey } from "./permissions";

/**
 * Sidebar navigation. `requires` is checked against the user's effective
 * permissions once auth lands (Phase 1); `null` = any signed-in user.
 */
export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Tailwind text colour for the icon */
  color?: string;
  requires: { module: ModuleKey; action: "view"; allScope?: boolean } | null;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        color: "text-orange-500",
        icon: LayoutDashboard,
        requires: { module: "dashboard", action: "view" },
      },
      {
        title: "My Work",
        href: "/my-work",
        color: "text-sky-500",
        icon: CheckSquare,
        requires: null,
      },
      {
        title: "Projects",
        href: "/projects",
        color: "text-violet-500",
        icon: FolderKanban,
        requires: { module: "projects", action: "view" },
      },
    ],
  },
  {
    label: "Reports",
    items: [
      {
        title: "Employee reports",
        href: "/reports/employees",
        color: "text-emerald-500",
        icon: Briefcase,
        requires: { module: "reportsEmployee", action: "view" },
      },
      {
        title: "Management",
        href: "/reports/management",
        color: "text-amber-500",
        icon: BarChart3,
        requires: { module: "reportsManagement", action: "view" },
      },
    ],
  },
  {
    label: "Admin",
    items: [
      {
        title: "Users",
        href: "/admin/users",
        color: "text-orange-500",
        icon: Users,
        requires: { module: "users", action: "view" },
      },
      {
        title: "Roles",
        href: "/admin/roles",
        color: "text-violet-500",
        icon: ShieldCheck,
        requires: { module: "roles", action: "view" },
      },
      {
        title: "Audit log",
        href: "/audit",
        color: "text-rose-500",
        icon: ScrollText,
        requires: { module: "activity", action: "view", allScope: true },
      },
      {
        title: "Lifecycle templates",
        href: "/admin/templates",
        color: "text-amber-500",
        icon: Layers,
        requires: { module: "templates", action: "view" },
      },
      {
        title: "Project codes",
        href: "/admin/project-codes",
        color: "text-sky-500",
        icon: Hash,
        requires: { module: "codeSettings", action: "view" },
      },
      {
        title: "Settings",
        href: "/settings",
        color: "text-slate-500",
        icon: Settings,
        requires: null,
      },
    ],
  },
];
