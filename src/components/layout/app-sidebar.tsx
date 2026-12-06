"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsUpDown, Settings } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { useAppSettings } from "@/components/settings/company-settings-card";
import { UserAvatar } from "@/components/users/user-avatar";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { CommandMenu } from "./command-menu";

export function AppSidebar() {
  const pathname = usePathname();
  const me = useMe();
  const { can, scope } = useCan();
  const settings = useAppSettings();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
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

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="gap-3 pt-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="h-10">
              <Link href="/dashboard">
                {settings.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.logoUrl}
                    alt=""
                    className="size-7 rounded-lg bg-white object-contain"
                  />
                ) : (
                  <div className="flex aspect-square size-7 items-center justify-center rounded-lg bg-gradient-to-br from-orange-400 to-rose-500 text-[10px] font-bold text-white shadow-sm shadow-orange-500/30">
                    {settings.companyName.slice(0, 3).toUpperCase()}
                  </div>
                )}
                <div className="grid flex-1 text-left leading-tight">
                  <span className="text-foreground truncate text-sm font-semibold">
                    {settings.companyName}
                  </span>
                  <span className="text-muted-foreground truncate text-[11px]">
                    Project Tracker
                  </span>
                </div>
                <ChevronsUpDown className="text-muted-foreground size-3.5" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <CommandMenu variant="sidebar" />
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="text-muted-foreground/80 h-7 text-[11px] font-medium">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-px">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className={cn(
                          "h-8 rounded-lg text-[13px]",
                          active
                            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold shadow-[inset_3px_0_0_var(--sidebar-primary)]"
                            : "text-sidebar-foreground hover:bg-white/70 dark:hover:bg-white/5",
                        )}
                      >
                        <Link href={item.href}>
                          <item.icon
                            className={cn(
                              item.color ?? "text-muted-foreground",
                              !active && "opacity-85",
                            )}
                          />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="pb-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="h-10 rounded-lg">
              <Link href="/settings">
                <UserAvatar
                  name={me.fullName}
                  color={me.avatarColor}
                  src={me.photoURL}
                  size="sm"
                  className="size-7"
                />
                <div className="grid flex-1 text-left leading-tight">
                  <span className="text-foreground truncate text-[13px] font-medium">
                    {me.fullName}
                  </span>
                  <span className="text-muted-foreground truncate text-[11px]">
                    {me.isSuperAdmin ? "Super Admin" : me.designation || me.email}
                  </span>
                </div>
                <Settings className="text-muted-foreground size-3.5" />
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
