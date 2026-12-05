"use client";

import { Activity, ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/layout/empty-state";
import { UserAvatar } from "@/components/users/user-avatar";
import { fmtDate, fmtDateTime, fmtRelative, toDate } from "@/lib/dates";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import type { ActivityDoc } from "@/lib/types";

/** Firestore returns a console link when a composite index is missing; surface it instead of failing silently. */
export function QueryError({ error, what }: { error: Error; what: string }) {
  const link = error.message.match(/https:\/\/console\.firebase\.google\.com\S+/)?.[0];
  const missingIndex = /index/i.test(error.message);
  return (
    <EmptyState
      icon={Activity}
      title={
        missingIndex ? `${what} needs a database index` : `Couldn't load ${what.toLowerCase()}`
      }
      description={
        missingIndex
          ? "An admin needs to create the index once (it takes a few minutes to build)."
          : error.message
      }
      action={
        link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
          >
            Create the index in Firebase <ExternalLink className="size-3.5" />
          </a>
        )
      }
    />
  );
}

export function ActivityFeed({
  items,
  loading,
  error,
  showProject = false,
  groupByDay = false,
  emptyText = "No activity yet.",
}: {
  items: ActivityDoc[];
  loading: boolean;
  error: Error | null;
  showProject?: boolean;
  groupByDay?: boolean;
  emptyText?: string;
}) {
  const dir = useDirectory();
  if (error) return <QueryError error={error} what="Activity" />;
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-6 rounded-full" />
            <Skeleton className="h-10 flex-1" />
          </div>
        ))}
      </div>
    );
  }
  if (items.length === 0)
    return <p className="text-muted-foreground py-6 text-center text-sm">{emptyText}</p>;

  return (
    <ol className="space-y-3">
      {items.map((a, idx) => {
        const u = dir.byId.get(a.actorId);
        const day = a.dateKey;
        const header = groupByDay && (idx === 0 || items[idx - 1].dateKey !== day);
        return (
          <li key={a.id}>
            {header && (
              <p className="text-muted-foreground mt-4 mb-2 text-xs font-medium tracking-wide uppercase first:mt-0">
                {fmtDate(day)}
              </p>
            )}
            <div className="flex gap-3">
              <UserAvatar
                name={u?.fullName}
                color={u?.avatarColor}
                src={u?.photoURL}
                size="sm"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 text-sm">
                <p>
                  <span className="font-medium">{u?.fullName ?? "Someone"}</span>{" "}
                  <span className="text-foreground/90">{a.summary}</span>
                </p>
                <p
                  className="text-muted-foreground text-xs"
                  title={fmtDateTime(toDate(a.createdAt))}
                >
                  {showProject && a.projectName && <span>{a.projectName} · </span>}
                  {a.createdAt ? fmtRelative(a.createdAt) : "just now"}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
