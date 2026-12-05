"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useCan, useMe } from "@/components/auth/auth-provider";
import { PrintToolbar } from "@/components/reports/print-toolbar";
import { ProjectOnePager } from "@/components/reports/project-one-pager";
import { ReportDocument } from "@/components/reports/report-document";
import { fmtDateTime } from "@/lib/dates";
import { useLiveDoc } from "@/lib/hooks/use-firestore";
import type { ProjectDoc } from "@/lib/types";

export default function PrintProjectOnePager() {
  const { id } = useParams<{ id: string }>();
  const { can } = useCan();
  const me = useMe();
  const p = useLiveDoc<ProjectDoc>(`projects/${id}`);
  const [generated] = useState(() => fmtDateTime(new Date()));
  if (!can("reportsManagement", "view"))
    return <p className="p-10 text-center">You don&apos;t have access to this report.</p>;
  return (
    <>
      <PrintToolbar ready={!p.loading && !!p.data} />
      {p.loading ? (
        <p className="text-muted-foreground py-10 text-center">Loading…</p>
      ) : p.data ? (
        <ReportDocument
          title={`Project one-pager — ${p.data.name}`}
          subtitle={p.data.code}
          meta={[
            { label: "Project", value: p.data.code },
            { label: "Generated", value: generated },
            { label: "Prepared by", value: me.fullName },
          ]}
        >
          <ProjectOnePager project={p.data} />
        </ReportDocument>
      ) : (
        <p>Project not found.</p>
      )}
    </>
  );
}
