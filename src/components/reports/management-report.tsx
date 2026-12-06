"use client";

import { useState } from "react";
import Link from "next/link";
import { FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/components/auth/auth-provider";
import { QueryError } from "@/components/activity/activity-feed";
import { PageHeader } from "@/components/layout/page-header";
import { BarChart3 as BarChart3Icon } from "lucide-react";
import { HEALTH_META, STATUS_LABEL } from "@/components/projects/badges";
import { fmtDate, fmtDateTime, toDate } from "@/lib/dates";
import { downloadXlsx } from "@/lib/export-xlsx";
import { useProjects } from "@/lib/hooks/use-firestore";
import { useRefreshRollups } from "@/lib/hooks/use-refresh-rollups";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { can, scopeOf } from "@/lib/permissions";
import {
  AttentionList,
  ExecSummary,
  isLive,
  PortfolioTable,
  useAttention,
} from "./management-report-body";
import { RangeFilter } from "./report-filters";
import { ReportDocument, ReportSection } from "./report-document";
import type { DateRange } from "@/lib/reports";
import type { ProjectDoc } from "@/lib/types";
import { useReportParams } from "./use-report-params";

export function useManagementData() {
  const me = useMe();
  const projects = useProjects(
    me.id,
    scopeOf(me, "projects"),
    can(me, "projects", "view") || can(me, "reportsManagement", "view"),
  );
  useRefreshRollups(projects.data);
  const live = projects.data.filter(isLive);
  const attention = useAttention(projects.data);
  return { projects, live, attention };
}

export function ManagementReport() {
  const me = useMe();
  const dir = useDirectory();
  const p = useReportParams();
  const { projects, live, attention } = useManagementData();
  const [exporting, setExporting] = useState(false);
  const canExport = me.isSuperAdmin || can(me, "reportsManagement", "export");

  async function exportXlsx() {
    setExporting(true);
    try {
      await downloadXlsx(`TBG-portfolio-${p.range.to}`, [
        {
          name: "Portfolio",
          title: [
            "TBG — Management / portfolio report",
            `${fmtDate(p.range.from)} – ${fmtDate(p.range.to)}`,
            `Generated ${fmtDateTime(new Date())}`,
          ],
          columns: [
            { header: "Code", key: "code", width: 22 },
            { header: "Project", key: "name", width: 30 },
            { header: "Manager", key: "manager", width: 22 },
            { header: "Status", key: "status" },
            { header: "Current phase", key: "phase", width: 22 },
            { header: "Progress %", key: "progress" },
            { header: "Expected %", key: "expected" },
            { header: "Health", key: "health" },
            { header: "Baseline end", key: "baseline", width: 14 },
            { header: "Forecast end", key: "forecast", width: 14 },
            { header: "Slip (days)", key: "slip" },
            { header: "Open issues", key: "open" },
            { header: "Critical", key: "critical" },
            { header: "Last update", key: "last", width: 50 },
          ],
          rows: live.map((x) => ({
            code: x.code,
            name: x.name,
            manager: dir.name(x.managerId),
            status: STATUS_LABEL[x.status],
            phase: x.currentPhaseName ?? "",
            progress: x.progress,
            expected: x.expectedProgress,
            health: HEALTH_META[x.health].label,
            baseline: fmtDate(x.baselineEndDate),
            forecast: fmtDate(x.forecastEndDate),
            slip: x.slipDays,
            open: x.issueCounts?.open ?? 0,
            critical: x.issueCounts?.critical ?? 0,
            last: `${x.lastActivitySummary ?? ""} (${fmtDateTime(toDate(x.lastActivityAt))})`,
          })),
        },
        {
          name: "Attention needed",
          columns: [
            { header: "Code", key: "code", width: 22 },
            { header: "Project", key: "project", width: 30 },
            { header: "What", key: "text", width: 80 },
          ],
          rows: attention.map((a) => ({
            code: a.project.code,
            project: a.project.name,
            text: a.text,
          })),
        },
      ]);
    } catch {
      toast.error("Couldn't build the Excel file.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        icon={BarChart3Icon}
        tone="violet"
        title="Management report"
        description="Where every project stands, and what needs attention."
        actions={
          canExport && (
            <>
              <Button
                variant="outline"
                onClick={exportXlsx}
                disabled={exporting || projects.loading}
              >
                {exporting ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Excel
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/print/management?${p.query}`} target="_blank">
                  <Printer /> Print / PDF
                </Link>
              </Button>
            </>
          )
        }
      />
      <div className="mb-6">
        <RangeFilter preset={p.preset} range={p.range} onChange={p.set} />
      </div>
      {projects.error ? (
        <QueryError error={projects.error} what="Projects" />
      ) : projects.loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : (
        <div className="animate-rise">
          <ManagementReportDocument
            projects={projects.data}
            live={live}
            attention={attention}
            range={p.range}
          />
        </div>
      )}
    </>
  );
}

/** Portfolio report as a document — identical on screen and on the print route. */
export function ManagementReportDocument({
  projects,
  live,
  attention,
  range,
  generated,
  print = false,
}: {
  projects: ProjectDoc[];
  live: ProjectDoc[];
  attention: ReturnType<typeof useAttention>;
  range: DateRange;
  generated?: string;
  print?: boolean;
}) {
  const me = useMe();
  return (
    <ReportDocument
      variant="screen"
      title="Management & portfolio report"
      subtitle={`${live.length} live project${live.length === 1 ? "" : "s"} · ${fmtDate(range.from)} – ${fmtDate(range.to)}`}
      meta={[
        { label: "Period", value: `${fmtDate(range.from)} – ${fmtDate(range.to)}` },
        { label: "Generated", value: generated ?? fmtDateTime(new Date()) },
        { label: "Prepared by", value: me.fullName },
      ]}
    >
      <ReportSection
        n={1}
        title="Executive summary"
        description="Health, status and lifecycle position of the portfolio."
        accent="indigo"
      >
        <ExecSummary projects={projects} range={range} />
      </ReportSection>
      <ReportSection
        n={2}
        title="Attention needed"
        description="Delayed projects, overdue phases and critical issues open for more than 3 days."
        accent="rose"
      >
        <div className="rounded-xl border p-4">
          <AttentionList items={attention} />
        </div>
      </ReportSection>
      <ReportSection
        n={3}
        title="Portfolio"
        description={print ? undefined : "Click a project for its one-pager."}
        accent="emerald"
      >
        <PortfolioTable projects={live} linkTo={print ? "none" : "report"} />
      </ReportSection>
    </ReportDocument>
  );
}
