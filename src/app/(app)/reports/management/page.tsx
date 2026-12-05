import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { ManagementReport } from "@/components/reports/management-report";

export const metadata: Metadata = { title: "Management report" };

export default function ManagementReportPage() {
  return (
    <RequirePermission module="reportsManagement" action="view">
      <ManagementReport />
    </RequirePermission>
  );
}
