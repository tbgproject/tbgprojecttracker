"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { UserAvatar } from "./user-avatar";

export function AvatarStack({ uids, max = 4 }: { uids: string[]; max?: number }) {
  const { byId } = useDirectory();
  const shown = uids.slice(0, max);
  const rest = uids.length - shown.length;
  return (
    <div className="flex -space-x-1.5">
      {shown.map((uid) => {
        const u = byId.get(uid);
        return (
          <Tooltip key={uid}>
            <TooltipTrigger asChild>
              <span className="ring-background rounded-full ring-2">
                <UserAvatar
                  name={u?.fullName ?? "?"}
                  color={u?.avatarColor}
                  src={u?.photoURL}
                  size="sm"
                />
              </span>
            </TooltipTrigger>
            <TooltipContent>{u?.fullName ?? "Unknown user"}</TooltipContent>
          </Tooltip>
        );
      })}
      {rest > 0 && (
        <span className="bg-muted ring-background text-muted-foreground inline-flex size-6 items-center justify-center rounded-full text-[10px] font-medium ring-2">
          +{rest}
        </span>
      )}
    </div>
  );
}

export function UserName({
  uid,
  className,
}: {
  uid: string | null | undefined;
  className?: string;
}) {
  const { byId } = useDirectory();
  const u = uid ? byId.get(uid) : undefined;
  if (!uid) return <span className={className}>—</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      <UserAvatar name={u?.fullName ?? "?"} color={u?.avatarColor} src={u?.photoURL} size="sm" />
      <span className="truncate">{u?.fullName ?? "Unknown user"}</span>
    </span>
  );
}
