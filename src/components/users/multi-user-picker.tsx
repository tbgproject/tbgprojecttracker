"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./user-avatar";

export function MultiUserPicker({
  value,
  onChange,
  restrictTo,
  disabled,
  label = "Add assignee",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  restrictTo?: string[];
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const { active, byId } = useDirectory();
  const options = active.filter((u) => !restrictTo || restrictTo.includes(u.id));
  const toggle = (uid: string) =>
    onChange(value.includes(uid) ? value.filter((v) => v !== uid) : [...value, uid]);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((uid) => {
        const u = byId.get(uid);
        return (
          <span
            key={uid}
            className="bg-muted inline-flex items-center gap-1.5 rounded-full py-0.5 pr-1 pl-0.5 text-xs"
          >
            <UserAvatar name={u?.fullName} color={u?.avatarColor} src={u?.photoURL} size="sm" />
            {u?.fullName ?? "Unknown"}
            {!disabled && (
              <button
                type="button"
                onClick={() => toggle(uid)}
                className="hover:bg-background rounded-full p-0.5"
                aria-label={`Remove ${u?.fullName}`}
              >
                <X className="size-3" />
              </button>
            )}
          </span>
        );
      })}
      {!disabled && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" size="xs" className="rounded-full">
              <Plus /> {value.length ? "Add" : label}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-0" align="start">
            <Command>
              <CommandInput placeholder="Search people…" />
              <CommandList>
                <CommandEmpty>No project members found.</CommandEmpty>
                <CommandGroup>
                  {options.map((u) => (
                    <CommandItem
                      key={u.id}
                      value={`${u.fullName} ${u.email}`}
                      onSelect={() => toggle(u.id)}
                    >
                      <UserAvatar
                        name={u.fullName}
                        color={u.avatarColor}
                        src={u.photoURL}
                        size="sm"
                      />
                      <span className="flex-1 truncate">{u.fullName}</span>
                      <Check className={cn(value.includes(u.id) ? "opacity-100" : "opacity-0")} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
