import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { UsersAdmin } from "@/components/admin/users-admin";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <RequirePermission module="users" action="view">
      <UsersAdmin />
    </RequirePermission>
  );
}
