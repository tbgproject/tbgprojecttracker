import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { ProjectsList } from "@/components/projects/projects-list";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <RequirePermission module="projects" action="view">
      <ProjectsList />
    </RequirePermission>
  );
}
