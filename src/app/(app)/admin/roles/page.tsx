import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { RolesAdmin } from "@/components/admin/roles-admin";

export const metadata: Metadata = { title: "Roles" };

export default function RolesPage() {
  return (
    <RequirePermission module="roles" action="view">
      <RolesAdmin />
    </RequirePermission>
  );
}
