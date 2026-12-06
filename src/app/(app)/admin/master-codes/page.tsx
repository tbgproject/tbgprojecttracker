import type { Metadata } from "next";
import { CodeSettingsAdmin } from "@/components/admin/code-settings-admin";

export const metadata: Metadata = { title: "Master codes" };

/** Access is checked inside: code lists need codeSettings, lifecycle templates need templates. */
export default function MasterCodesPage() {
  return <CodeSettingsAdmin />;
}
