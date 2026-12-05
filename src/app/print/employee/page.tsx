"use client";

import { useState } from "react";
import { useCan } from "@/components/auth/auth-provider";
import { QueryError } from "@/components/activity/activity-feed";
import { EmployeeReportDocument } from "@/components/reports/employee-report";
import { PrintToolbar } from "@/components/reports/print-toolbar";
import { useEmployeeReport } from "@/components/reports/use-employee-report";
import { fmtDateTime } from "@/lib/dates";

export default function PrintEmployeeReport() {
  const { can } = useCan();
  const r = useEmployeeReport();
  const [generated] = useState(() => fmtDateTime(new Date()));
  if (!can("reportsEmployee", "view"))
    return <p className="p-10 text-center">You don&apos;t have access to employee reports.</p>;
  return (
    <>
      <PrintToolbar ready={!r.loading && !r.error} />
      {r.error ? (
        <QueryError error={r.error} what="Employee report" />
      ) : r.loading ? (
        <p className="text-muted-foreground py-10 text-center">Loading…</p>
      ) : (
        <EmployeeReportDocument r={r} print generated={generated} />
      )}
    </>
  );
}
