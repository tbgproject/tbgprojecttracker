"use client";

import Link from "next/link";
import { ArrowLeft, FolderX, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/layout/empty-state";
import { useLiveDoc } from "@/lib/hooks/use-firestore";
import type { ProjectDoc } from "@/lib/types";
import { ProjectOnePager } from "./project-one-pager";

export function OnePagerScreen({ id }: { id: string }) {
  const p = useLiveDoc<ProjectDoc>(`projects/${id}`);
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/reports/management"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
        >
          <ArrowLeft className="size-3.5" /> Management report
        </Link>
        {p.data && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${id}`}>Open project</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/print/project/${id}`} target="_blank">
                <Printer /> Print / PDF
              </Link>
            </Button>
          </div>
        )}
      </div>
      {p.loading ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !p.data ? (
        <EmptyState icon={FolderX} title="Project not found or not visible to you" />
      ) : (
        <ProjectOnePager project={p.data} />
      )}
    </>
  );
}
