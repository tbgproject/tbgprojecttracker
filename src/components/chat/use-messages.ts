"use client";

import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { LinkRef, TS } from "@/lib/types";

export type MessageDoc = {
  id: string;
  authorId: string;
  text: string;
  mentions: string[];
  replyTo: { id: string; authorId: string; text: string } | null;
  links: LinkRef[];
  deleted: boolean;
  editedAt: TS | null;
  createdAt: TS | null;
  pending: boolean;
};

/** Latest `max` messages, oldest first. Pending writes use estimated server timestamps. */
export function useMessages(pid: string | null, max: number) {
  const [state, setState] = useState<{
    data: MessageDoc[];
    loading: boolean;
    error: Error | null;
    key: string;
  }>({
    data: [],
    loading: true,
    error: null,
    key: "",
  });
  const key = `${pid}:${max}`;
  useEffect(() => {
    if (!pid) return;
    const q = query(
      collection(db, "projects", pid, "messages"),
      orderBy("createdAt", "desc"),
      limit(max),
    );
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) =>
        setState({
          key,
          loading: false,
          error: null,
          data: snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data({ serverTimestamps: "estimate" }) as Omit<MessageDoc, "id" | "pending">),
              pending: d.metadata.hasPendingWrites,
            }))
            .reverse(),
        }),
      (error) => setState({ key, data: [], loading: false, error }),
    );
  }, [pid, max, key]);
  if (!pid) return { data: [], loading: false, error: null };
  return state.key === key || state.data.length ? state : { ...state, loading: true };
}
