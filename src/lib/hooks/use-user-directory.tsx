"use client";

import { createContext, useContext, useMemo } from "react";
import type { UserDoc } from "@/lib/types";
import { useUsers } from "./use-firestore";

type Directory = {
  users: UserDoc[];
  active: UserDoc[];
  byId: Map<string, UserDoc>;
  name: (uid: string | null | undefined) => string;
  loading: boolean;
};

const Ctx = createContext<Directory | null>(null);

/** One live subscription to users for the whole app shell (avatars, pickers, names). */
export function UserDirectoryProvider({ children }: { children: React.ReactNode }) {
  const { data, loading } = useUsers();
  const value = useMemo<Directory>(() => {
    const byId = new Map(data.map((u) => [u.id, u]));
    return {
      users: data,
      active: data.filter((u) => u.status === "active"),
      byId,
      name: (uid) => (uid ? (byId.get(uid)?.fullName ?? "Unknown user") : "—"),
      loading,
    };
  }, [data, loading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDirectory(): Directory {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDirectory must be used inside UserDirectoryProvider");
  return v;
}
