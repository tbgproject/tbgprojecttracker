import "server-only";
import { adminDb } from "@/lib/firebase/admin";
import { DEFAULT_SETTINGS, type AppSettings } from "@/lib/schemas/settings";

let cache: { at: number; value: AppSettings } | null = null;

/** App settings (cached for 60s per server instance). */
export async function getSettings(): Promise<AppSettings> {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;
  const snap = await adminDb().doc("settings/app").get();
  const d = (snap.data() ?? {}) as Partial<AppSettings>;
  const value: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...d,
    healthThresholds: { ...DEFAULT_SETTINGS.healthThresholds, ...(d.healthThresholds ?? {}) },
  };
  cache = { at: Date.now(), value };
  return value;
}

export function clearSettingsCache() {
  cache = null;
}
