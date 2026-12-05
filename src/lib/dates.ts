import { formatDistanceToNowStrict } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import type { TS } from "./types";

export const APP_TZ = "Asia/Dhaka";

export type DateInput = Date | TS | string | number | null | undefined;

export function toDate(d: DateInput): Date | null {
  if (d == null) return null;
  if (d instanceof Date) return d;
  if (typeof d === "string" || typeof d === "number") return new Date(d);
  if (typeof (d as TS).toDate === "function") return (d as TS).toDate();
  return null;
}

/** 04 Dec 2026 */
export function fmtDate(d: DateInput, fallback = "—"): string {
  const date = toDate(d);
  return date ? formatInTimeZone(date, APP_TZ, "dd MMM yyyy") : fallback;
}

/** 04 Dec 2026, 3:45 PM */
export function fmtDateTime(d: DateInput, fallback = "—"): string {
  const date = toDate(d);
  return date ? formatInTimeZone(date, APP_TZ, "dd MMM yyyy, h:mm a") : fallback;
}

/** "2 days ago" */
export function fmtRelative(d: DateInput, fallback = "—"): string {
  const date = toDate(d);
  return date ? formatDistanceToNowStrict(date, { addSuffix: true }) : fallback;
}

/** '2026-12-04' in Asia/Dhaka — used as activity.dateKey */
export function dateKey(d: Date = new Date()): string {
  return formatInTimeZone(d, APP_TZ, "yyyy-MM-dd");
}
