"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { NAV } from "@/lib/nav";

const EXTRA: Record<string, string> = {
  new: "New project",
  lifecycle: "Lifecycle",
  tasks: "Tasks",
  issues: "Issues",
  chat: "Chat",
  team: "Team",
  activity: "Activity",
  admin: "Admin",
  reports: "Reports",
};

/** Section › page breadcrumbs from the URL (project ids are shown as "Project"). */
export function Breadcrumbs() {
  const pathname = usePathname();
  const items = NAV.flatMap((g) => g.items);
  const top = items.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  const rest = top ? pathname.slice(top.href.length).split("/").filter(Boolean) : [];
  const crumbs: { label: string; href?: string }[] = [];
  if (top) crumbs.push({ label: top.title, href: rest.length ? top.href : undefined });
  rest.forEach((seg, i) => {
    const label =
      EXTRA[seg] ??
      (i === 0 && top?.href === "/projects"
        ? "Project"
        : i === 0 && top?.href === "/reports/management"
          ? "One-pager"
          : seg);
    crumbs.push({
      label,
      href: i < rest.length - 1 ? `${top!.href}/${rest.slice(0, i + 1).join("/")}` : undefined,
    });
  });
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px]">
      {crumbs.map((c, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1">
          {i > 0 && <ChevronRight className="text-muted-foreground/60 size-3.5 shrink-0" />}
          {c.href ? (
            <Link href={c.href} className="text-muted-foreground hover:text-foreground truncate">
              {c.label}
            </Link>
          ) : (
            <span className="text-foreground truncate font-medium">{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
