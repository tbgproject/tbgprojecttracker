"use client";

import { auth } from "@/lib/firebase/client";
import type { ApiErrorBody } from "./errors";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const MUTATED = "tbg:mutated";
/** Subscribe to "something changed on the server" (fired after every successful write call). */
export function onMutated(fn: () => void) {
  window.addEventListener(MUTATED, fn);
  return () => window.removeEventListener(MUTATED, fn);
}

/** Calls our API with the current user's ID token. Throws ApiClientError on failure. */
export async function api<T = unknown>(
  path: string,
  init: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiClientError(401, "unauthenticated", "Please sign in again.");
  const token = await user.getIdToken();
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!res.ok) {
    const err = json?.error;
    throw new ApiClientError(
      res.status,
      err?.code ?? "network",
      err?.message ??
        `Request failed (HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}). Check your connection and try again.`,
      err?.fields,
    );
  }
  const method = init.method ?? (init.body ? "POST" : "GET");
  if (method !== "GET") setTimeout(() => window.dispatchEvent(new Event(MUTATED)), 300);
  return json as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiClientError) return e.message;
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}
