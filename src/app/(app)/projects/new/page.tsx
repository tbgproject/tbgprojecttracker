import type { Metadata } from "next";
import { RequirePermission } from "@/components/auth/require-permission";
import { ProjectWizard } from "@/components/projects/project-wizard";

export const metadata: Metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <RequirePermission module="projects" action="create">
      <ProjectWizard />
    </RequirePermission>
  );
}
