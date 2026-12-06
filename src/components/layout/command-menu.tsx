"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bug, FolderKanban, ListChecks, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { defaultFilter } from "cmdk";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { useMyIssues, useMyTasks, useProjects } from "@/lib/hooks/use-firestore";
import { NAV } from "@/lib/nav";
import { scopeOf } from "@/lib/permissions";

/**
 * Code-like queries ("0001", "2612.01") match as plain substrings so they don't fuzzy-match other
 * codes; everything else uses cmdk's fuzzy scoring.
 */
function searchFilter(value: string, search: string, keywords?: string[]) {
  const q = search.trim().toLowerCase();
  if (/^[\d.]{2,}$/.test(q)) return value.toLowerCase().includes(q) ? 1 : 0;
  return defaultFilter(value, search, keywords);
}

/** ⌘K: pages, projects you can see, and tasks / issues assigned to you. Subscribes only while open. */
export function CommandMenu({ variant = "topbar" }: { variant?: "topbar" | "sidebar" }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const me = useMe();
  const { can, scope } = useCan();
  const projects = useProjects(me.id, scopeOf(me, "projects"), open && can("projects", "view"));
  const tasks = useMyTasks(open ? me.id : null);
  const issues = useMyIssues(open ? me.id : null);

  const groups = NAV.map((g) => ({
    ...g,
    items: g.items.filter(
      (i) =>
        !i.requires ||
        (can(i.requires.module, i.requires.action) &&
          (!i.requires.allScope || scope(i.requires.module) === "all")) ||
        (!!i.requires.orModule && can(i.requires.orModule, "view")),
    ),
  })).filter((g) => g.items.length > 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Autofill fires keydown events without a key.
      if (e.key?.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const liveProjects = projects.data.filter((p) => p.status !== "archived");
  const openTasks = tasks.data.filter((t) => t.status !== "done").slice(0, 30);
  const openIssues = issues.data.filter((x) => x.status !== "closed").slice(0, 30);

  return (
    <>
      <Button
        variant="outline"
        className={
          variant === "sidebar"
            ? "text-muted-foreground bg-card h-8 w-full justify-start gap-2 rounded-lg px-2.5 text-[13px] font-normal shadow-none group-data-[collapsible=icon]:hidden"
            : "text-muted-foreground h-9 w-full max-w-sm justify-start gap-2 font-normal"
        }
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">
          {variant === "sidebar" ? "Quick actions" : "Search…"}
        </span>
        <kbd className="bg-muted pointer-events-none hidden rounded border px-1.5 font-mono text-[10px] sm:inline-block">
          ⌘K
        </kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        description="Search projects, tasks, issues and pages"
      >
        <Command filter={searchFilter}>
          <CommandInput placeholder="Search projects, tasks, issues, pages or a project code…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            {liveProjects.length > 0 && (
              <CommandGroup heading="Projects">
                {liveProjects.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={`project ${p.code} ${(p.codeSearch ?? []).join(" ")} ${p.legacyCode ?? ""} ${p.name} ${p.client} ${p.id}`}
                    onSelect={() => go(`/projects/${p.id}`)}
                  >
                    <FolderKanban className="size-4" />
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-muted-foreground font-mono text-xs">{p.code}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {openTasks.length > 0 && (
              <CommandGroup heading="My tasks">
                {openTasks.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={`task ${t.title} ${t.projectName}`}
                    onSelect={() => go(`/projects/${t.projectId}/tasks?task=${t.id}`)}
                  >
                    <ListChecks className="size-4" />
                    <span className="flex-1 truncate">{t.title}</span>
                    <span className="text-muted-foreground truncate text-xs">{t.projectName}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {openIssues.length > 0 && (
              <CommandGroup heading="My issues">
                {openIssues.map((x) => (
                  <CommandItem
                    key={x.id}
                    value={`issue #${x.number} ${x.title} ${x.projectName}`}
                    onSelect={() => go(`/projects/${x.projectId}/issues?issue=${x.id}`)}
                  >
                    <Bug className="size-4" />
                    <span className="flex-1 truncate">
                      #{x.number} {x.title}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">{x.projectName}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {groups.map((group) => (
              <CommandGroup key={group.label} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem key={item.href} value={item.title} onSelect={() => go(item.href)}>
                    <item.icon className="size-4" />
                    {item.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
