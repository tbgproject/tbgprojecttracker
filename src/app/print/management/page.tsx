"use client";

import { useState } from "react";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { ManagementOnePager } from "@/components/reports/management-one-pager";
import { useManagementData } from "@/components/reports/management-report";
import { PrintToolbar } from "@/components/reports/print-toolbar";
import { useReportParams } from "@/components/reports/use-report-params";
import { fmtDateTime } from "@/lib/dates";

export default function PrintManagementReport() {
  const { can } = useCan();
  const me = useMe();
  const p = useReportParams();
  const { projects, attention } = useManagementData();
  const [generated] = useState(() => fmtDateTime(new Date()));
  if (!can("reportsManagement", "view"))
    return <p className="p-10 text-center">You don&apos;t have access to this report.</p>;
  return (
    <>
      <PrintToolbar ready={!projects.loading} />
      {projects.loading ? (
        <p className="text-muted-foreground py-10 text-center">Loading…</p>
      ) : (
        <ManagementOnePager
          projects={projects.data}
          attention={attention}
          range={p.range}
          generated={generated}
          preparedBy={me.fullName}
        />
      )}
    </>
  );
}
