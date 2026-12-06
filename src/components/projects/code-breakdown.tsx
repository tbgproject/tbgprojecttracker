"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCodeMasters } from "@/lib/hooks/use-firestore";
import { parseCode } from "@/lib/project-code";
import type { PhaseDoc, ProjectDoc } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProjectCode } from "./project-code";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** What the project code means: date, type, company, serial and every phase with its code. */
export function CodeBreakdown({ project: p, phases }: { project: ProjectDoc; phases: PhaseDoc[] }) {
  const types = useCodeMasters("types");
  const companies = useCodeMasters("companies");
  const c = parseCode(p.code);
  if (!c) return null;
  const typeName = types.data.find((t) => t.id === p.projectTypeId)?.name;
  const companyName = companies.data.find((x) => x.id === p.companyId)?.name;
  const month = MONTHS[Number(c.yymm.slice(2)) - 1];
  const rows: [string, string, string | undefined][] = [
    ["Date", c.yymm, `${month} 20${c.yymm.slice(0, 2)}`],
    ["Type", c.type, typeName],
    ["Company", c.company, companyName],
    ["Serial", c.serial, `Project #${Number(c.serial)}`],
    ["Phase", c.phase, p.currentPhaseName ?? undefined],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Project code</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ProjectCode code={p.code} size="md" highlightPhase />
        <dl className="grid grid-cols-[72px_44px_1fr] gap-x-2 gap-y-1">
          {rows.map(([label, code, name]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-mono">{code || "—"}</dd>
              <dd className="truncate">{name ?? "—"}</dd>
            </div>
          ))}
        </dl>
        {phases.length > 0 && (
          <div>
            <p className="text-muted-foreground mb-1 text-xs">Phases</p>
            <ol className="space-y-0.5">
              {phases.map((ph) => (
                <li
                  key={ph.id}
                  className={cn(
                    "flex gap-2",
                    ph.phaseCode === p.currentPhaseCode && "text-primary font-medium",
                  )}
                >
                  <span className="w-6 font-mono">{ph.phaseCode ?? "—"}</span>
                  <span className="truncate">{ph.name}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
