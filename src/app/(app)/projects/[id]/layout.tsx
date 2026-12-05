import { Suspense } from "react";
import { RequirePermission } from "@/components/auth/require-permission";
import { ProjectShell } from "@/components/projects/project-shell";
import { Skeleton } from "@/components/ui/skeleton";

async function Shell({
  params,
  children,
}: Pick<LayoutProps<"/projects/[id]">, "params" | "children">) {
  const { id } = await params;
  return <ProjectShell id={id}>{children}</ProjectShell>;
}

export default function ProjectLayout({ children, params }: LayoutProps<"/projects/[id]">) {
  return (
    <RequirePermission module="projects" action="view">
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
        }
      >
        <Shell params={params}>{children}</Shell>
      </Suspense>
    </RequirePermission>
  );
}
