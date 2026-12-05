"use client";

import { useEffect } from "react";
import { initAnalytics } from "@/lib/firebase/client";

/** Initialises Firebase Analytics in the browser only (never during SSR). */
export function AnalyticsInit() {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) return;
    initAnalytics().catch(() => {
      /* analytics is best-effort */
    });
  }, []);
  return null;
}
