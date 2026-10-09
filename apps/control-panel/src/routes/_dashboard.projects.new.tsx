import { createFileRoute } from "@tanstack/react-router";
import { ProjectIdSchema } from "@vibeeasy/contracts";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { NewProjectPage } from "@/features/project-creation/new-project-page";

export const Route = createFileRoute("/_dashboard/projects/new")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { project_id?: string } => {
    const id = ProjectIdSchema.optional().parse(search.project_id);
    return id ? { project_id: id } : {};
  },
  errorComponent: DashboardPageError,
  component: () => <NewProjectPage projectId={Route.useSearch().project_id} />,
});
