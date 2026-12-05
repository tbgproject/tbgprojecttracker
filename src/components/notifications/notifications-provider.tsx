"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { collection, doc, limit, orderBy, query, updateDoc, writeBatch } from "firebase/firestore";
import { useMe } from "@/components/auth/auth-provider";
import { api } from "@/lib/api/client";
import { db } from "@/lib/firebase/client";
import { useLiveQuery } from "@/lib/hooks/use-firestore";
import type { TS } from "@/lib/types";

export type NotificationDoc = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt?: TS;
};

type Ctx = {
  items: NotificationDoc[];
  unread: number;
  loading: boolean;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationsCtx = createContext<Ctx | null>(null);
let remindersAsked = false;

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const q = useLiveQuery<NotificationDoc>(
    query(collection(db, "users", me.id, "notifications"), orderBy("createdAt", "desc"), limit(40)),
    `notifs:${me.id}`,
  );

  // Due-soon / overdue reminders: computed server-side once per day when the app opens.
  useEffect(() => {
    if (remindersAsked) return;
    remindersAsked = true;
    api("/api/notifications/reminders", { body: {} }).catch(() => {
      remindersAsked = false;
    });
  }, []);

  const markRead = useCallback(
    async (id: string) => {
      await updateDoc(doc(db, "users", me.id, "notifications", id), { read: true });
    },
    [me.id],
  );
  const markAllRead = useCallback(async () => {
    const unread = q.data.filter((n) => !n.read);
    if (!unread.length) return;
    const b = writeBatch(db);
    for (const n of unread)
      b.update(doc(db, "users", me.id, "notifications", n.id), { read: true });
    await b.commit();
  }, [q.data, me.id]);

  const value = useMemo<Ctx>(
    () => ({
      items: q.data,
      unread: q.data.filter((n) => !n.read).length,
      loading: q.loading,
      markRead,
      markAllRead,
    }),
    [q.data, q.loading, markRead, markAllRead],
  );
  return <NotificationsCtx.Provider value={value}>{children}</NotificationsCtx.Provider>;
}

export function useNotifications() {
  const v = useContext(NotificationsCtx);
  if (!v) throw new Error("useNotifications must be used inside NotificationsProvider");
  return v;
}
