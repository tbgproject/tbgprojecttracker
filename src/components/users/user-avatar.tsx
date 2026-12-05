"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export function initials(name?: string) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

/** Profile picture from a URL; falls back to initials on a soft neutral chip if missing or broken. */
export function UserAvatar({
  name,
  color,
  src,
  size = "md",
  className,
}: {
  name?: string;
  color?: string;
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImg = !!src && failed !== src;
  const sz = cn(
    size === "sm" && "size-6 text-[10px]",
    size === "md" && "size-8 text-xs",
    size === "lg" && "size-12 text-base",
    size === "xl" && "size-20 text-2xl",
  );
  if (showImg) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name ?? ""}
        title={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        className={cn(
          "inline-block shrink-0 rounded-full bg-neutral-100 object-cover",
          sz,
          className,
        )}
      />
    );
  }
  return (
    <span
      title={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        sz,
        className,
      )}
      style={{
        backgroundColor: `${color ?? "#6366f1"}22`,
        color: color ?? "#4f46e5",
        boxShadow: `inset 0 0 0 1px ${color ?? "#6366f1"}33`,
      }}
    >
      {initials(name)}
    </span>
  );
}
