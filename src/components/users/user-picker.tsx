"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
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

/** Searchable picker over active users (disabled users never appear). */
export function UserPicker({
  value,
  onChange,
  placeholder = "Choose a person",
  restrictTo,
  exclude,
  allowClear,
  id,
  invalid,
  disabled,
  className,
}: {
  value: string | null;
  onChange: (uid: string | null) => void;
  placeholder?: string;
  restrictTo?: string[];
  exclude?: string[];
  allowClear?: boolean;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { active, byId } = useDirectory();
  const options = active.filter(
    (u) => (!restrictTo || restrictTo.includes(u.id)) && !exclude?.includes(u.id),
  );
  const selected = value ? byId.get(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          disabled={disabled}
          className={cn("w-full justify-between font-normal", className)}
        >
          {selected ? (
            <span className="flex items-center gap-2 truncate">
              <UserAvatar
                name={selected.fullName}
                color={selected.avatarColor}
                src={selected.photoURL}
                size="sm"
              />
              {selected.fullName}
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search people…" />
          <CommandList>
            <CommandEmpty>No one found.</CommandEmpty>
            <CommandGroup>
              {allowClear && value && (
                <CommandItem
                  value="__clear"
                  onSelect={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                >
                  <span className="text-muted-foreground">Clear</span>
                </CommandItem>
              )}
              {options.map((u) => (
                <CommandItem
                  key={u.id}
                  value={`${u.fullName} ${u.email} ${u.id}`}
                  onSelect={() => {
                    onChange(u.id);
                    setOpen(false);
                  }}
                >
                  <UserAvatar name={u.fullName} color={u.avatarColor} src={u.photoURL} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{u.fullName}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {u.designation || u.email}
                    </p>
                  </div>
                  <Check className={cn("ml-auto", value === u.id ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
