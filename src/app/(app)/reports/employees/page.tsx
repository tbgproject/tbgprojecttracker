import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { EmployeeReport } from "@/components/reports/employee-report";

export const metadata: Metadata = { title: "Employee reports" };

export default function EmployeeReportsPage() {
  return (
    <RequirePermission module="reportsEmployee" action="view">
      <EmployeeReport />
    </RequirePermission>
  );
}
