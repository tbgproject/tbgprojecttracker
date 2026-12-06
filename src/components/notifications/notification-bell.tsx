"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AtSign,
  Bell,
  Bug,
  CheckCheck,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListChecks,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDateTime, fmtRelative } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useNotifications, type NotificationDoc } from "./notifications-provider";

function iconFor(type: string) {
  if (type.startsWith("chat.mention")) return AtSign;
  if (type.startsWith("chat")) return MessageSquare;
  if (type.startsWith("issue")) return Bug;
  if (type === "task.overdue" || type === "task.due_soon") return Clock;
  if (type.startsWith("task") || type.startsWith("update")) return ListChecks;
  if (type.startsWith("phase")) return CheckCircle2;
  return FolderKanban;
}

export function NotificationBell() {
  const router = useRouter();
  const { items, unread, loading, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);

  async function go(n: NotificationDoc) {
    setOpen(false);
    if (!n.read) markRead(n.id).catch(() => {});
    if (n.link) router.push(n.link);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          className="relative"
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <p className="text-sm font-medium">Notifications</p>
          <Button
            variant="ghost"
            size="xs"
            disabled={unread === 0}
            onClick={() =>
              markAllRead().catch(() => toast.error("Couldn't mark notifications as read."))
            }
          >
            <CheckCheck /> Mark all read
          </Button>
        </div>
        {/* Plain scroll box: Radix ScrollArea ignores max-height, so the list spilled out. */}
        <div className="max-h-[min(26rem,calc(100svh-9rem))] overflow-y-auto overscroll-contain">
          {loading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : items.length === 0 ? (
            <p className="text-muted-foreground px-4 py-10 text-center text-sm">
              You&apos;re all caught up.
            </p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => {
                const Icon = iconFor(n.type);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(n)}
                      className={cn(
                        "hover:bg-muted/60 flex w-full gap-3 px-4 py-3 text-left",
                        !n.read && "bg-primary/5",
                      )}
                    >
                      <Icon
                        className={cn(
                          "mt-0.5 size-4 shrink-0",
                          n.read ? "text-muted-foreground" : "text-primary",
                        )}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-sm", !n.read && "font-medium")}>{n.title}</p>
                        <p className="text-muted-foreground line-clamp-2 text-xs">{n.body}</p>
                        <p
                          className="text-muted-foreground mt-0.5 text-[11px]"
                          title={fmtDateTime(n.createdAt)}
                        >
                          {n.createdAt ? fmtRelative(n.createdAt) : "just now"}
                        </p>
                      </div>
                      {!n.read && (
                        <span
                          className="bg-primary mt-1.5 size-2 shrink-0 rounded-full"
                          aria-label="Unread"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
