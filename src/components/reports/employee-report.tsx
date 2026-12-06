"use client";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/components/auth/auth-provider";
import { QueryError } from "@/components/activity/activity-feed";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Briefcase as BriefcaseIcon } from "lucide-react";
import { fmtDate, fmtDateTime, toDate } from "@/lib/dates";
import { downloadXlsx } from "@/lib/export-xlsx";
import { useProjectCodes } from "@/lib/hooks/use-project-codes";
import { useDirectory } from "@/lib/hooks/use-user-directory";
import { byPerson, byProject, kpisFor, type ActivityLike } from "@/lib/reports";
import { SinglePersonReport, TeamComparison } from "./employee-report-body";
import { ReportDocument } from "./report-document";
import { RangeFilter } from "./report-filters";
import { ALL_PEOPLE, useEmployeeReport } from "./use-employee-report";

const ALL_PROJECTS = "__all";

export function EmployeeReport() {
  const r = useEmployeeReport();
  const dir = useDirectory();
  const codes = useProjectCodes();
  const [exporting, setExporting] = useState(false);
  const label = r.team ? "All people" : (r.personDoc?.fullName ?? "Person");

  async function exportXlsx() {
    setExporting(true);
    try {
      const items = r.activity as unknown as ActivityLike[];
      const title = [
        `TBG — Employee report: ${label}`,
        `${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}`,
        `Generated ${fmtDateTime(new Date())}`,
      ];
      const summary = r.team
        ? {
            name: "Summary",
            title,
            columns: [
              { header: "Person", key: "name", width: 28 },
              { header: "Tasks completed", key: "tasksCompleted" },
              { header: "Updates", key: "updatesPosted" },
              { header: "Hours", key: "hoursLogged" },
              { header: "Issues logged", key: "issuesLogged" },
              { header: "Issues resolved", key: "issuesResolved" },
              { header: "Phases completed", key: "phasesCompleted" },
              { header: "On-time %", key: "onTimePct" },
            ],
            rows: [...byPerson(items).entries()].map(([uid, k]) => ({
              name: dir.name(uid),
              ...k,
              onTimePct: k.onTimePct ?? "",
            })),
          }
        : {
            name: "Summary",
            title: [
              ...title,
              ...(() => {
                const k = kpisFor(items);
                return [
                  `Tasks completed ${k.tasksCompleted} · Updates ${k.updatesPosted} · Hours ${k.hoursLogged} · Issues logged ${k.issuesLogged} · Issues resolved ${k.issuesResolved} · Phases completed ${k.phasesCompleted} · On-time ${k.onTimePct ?? "—"}%`,
                ];
              })(),
            ],
            columns: [
              { header: "Code", key: "code", width: 22 },
              { header: "Project", key: "projectName", width: 32 },
              { header: "Tasks completed", key: "tasksCompleted" },
              { header: "Updates", key: "updatesPosted" },
              { header: "Issues resolved", key: "issuesResolved" },
              { header: "Hours", key: "hoursLogged" },
              { header: "Last activity", key: "lastActivity", width: 14 },
            ],
            rows: byProject(items).map((p) => ({
              ...p,
              code: codes.get(p.projectId) ?? "",
              lastActivity: fmtDate(p.lastActivity),
            })),
          };
      await downloadXlsx(
        `TBG-employee-report-${label.replace(/\s+/g, "-")}-${r.range.from}-to-${r.range.to}`,
        [
          summary,
          {
            name: "Detail",
            columns: [
              { header: "Date", key: "date", width: 18 },
              { header: "Person", key: "person", width: 24 },
              { header: "Code", key: "code", width: 22 },
              { header: "Project", key: "project", width: 28 },
              { header: "Type", key: "type", width: 20 },
              { header: "What", key: "summary", width: 80 },
            ],
            rows: r.activity.map((a) => ({
              date: fmtDateTime(toDate(a.createdAt)),
              person: dir.name(a.actorId),
              code: (a.projectId && codes.get(a.projectId)) ?? "",
              project: a.projectName ?? "",
              type: a.type,
              summary: a.summary,
            })),
          },
        ],
      );
    } catch {
      toast.error("Couldn't build the Excel file.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHeader
        icon={BriefcaseIcon}
        tone="emerald"
        title="Employee reports"
        description="What each person did, project by project. Every number comes from the activity log."
        actions={
          <>
            <Button variant="outline" onClick={exportXlsx} disabled={exporting || r.loading}>
              {exporting ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Excel
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/print/employee?${r.query}`} target="_blank">
                <Printer /> Print / PDF
              </Link>
            </Button>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {r.canAll && (
          <Select value={r.person} onValueChange={(v) => r.set({ person: v })}>
            <SelectTrigger size="sm" className="min-w-44" aria-label="Person">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_PEOPLE}>All people (team comparison)</SelectItem>
              {r.people.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.fullName}
                  {u.status === "disabled" ? " (disabled)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <RangeFilter preset={r.preset} range={r.range} onChange={r.set} />
        <Select
          value={r.project ?? ALL_PROJECTS}
          onValueChange={(v) => r.set({ project: v === ALL_PROJECTS ? null : v })}
        >
          <SelectTrigger size="sm" className="min-w-40" aria-label="Project">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_PROJECTS}>All projects</SelectItem>
            {r.projectOptions.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {r.error ? (
        <QueryError error={r.error} what="Employee report" />
      ) : r.loading ? (
        <Skeleton className="mx-auto h-[720px] max-w-[1040px] rounded-2xl" />
      ) : !r.team && !r.personDoc ? (
        <EmptyState icon={Briefcase} title="Person not found" />
      ) : (
        <div className="animate-rise">
          <EmployeeReportDocument r={r} />
        </div>
      )}
    </>
  );
}

/** The report as a document — identical on screen and on the print route. */
export function EmployeeReportDocument({
  r,
  print = false,
  generated,
}: {
  r: ReturnType<typeof useEmployeeReport>;
  print?: boolean;
  generated?: string;
}) {
  const me = useMe();
  const project = r.project ? r.projectOptions.find((p) => p.id === r.project)?.name : null;
  return (
    <ReportDocument
      variant={print ? "print" : "screen"}
      title={
        r.team
          ? "Team performance report"
          : `Employee performance report — ${r.personDoc?.fullName ?? ""}`
      }
      subtitle={`${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}${project ? ` · ${project}` : " · All projects"}`}
      meta={[
        { label: "Period", value: `${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}` },
        { label: "Generated", value: generated ?? fmtDateTime(new Date()) },
        { label: "Prepared by", value: me.fullName },
      ]}
    >
      {r.team ? (
        <TeamComparison activity={r.activity} people={r.people} print={print} />
      ) : r.personDoc ? (
        <SinglePersonReport
          person={r.personDoc}
          activity={r.activity}
          range={r.range}
          status={r.status}
          print={print}
        />
      ) : null}
    </ReportDocument>
  );
}
