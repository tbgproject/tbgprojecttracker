import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <RequirePermission module="dashboard" action="view">
      <Dashboard />
    </RequirePermission>
  );
}
