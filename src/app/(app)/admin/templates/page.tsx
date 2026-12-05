import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { TemplatesAdmin } from "@/components/admin/templates-admin";

export const metadata: Metadata = { title: "Lifecycle templates" };

export default function TemplatesPage() {
  return (
    <RequirePermission module="templates" action="view">
      <TemplatesAdmin />
    </RequirePermission>
  );
}
