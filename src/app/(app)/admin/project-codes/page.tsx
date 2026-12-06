import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { CodeSettingsAdmin } from "@/components/admin/code-settings-admin";

export const metadata: Metadata = { title: "Project code settings" };

export default function ProjectCodesPage() {
  return (
    <RequirePermission module="codeSettings" action="view">
      <CodeSettingsAdmin />
    </RequirePermission>
  );
}
