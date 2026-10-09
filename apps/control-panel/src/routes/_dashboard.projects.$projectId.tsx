import { createFileRoute, Outlet } from "@tanstack/react-router";
import { asProjectId } from "@vibeeasy/contracts";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { contentVariants } from "@/components/shell/content";
import { ProjectSelection } from "@/features/projects/components/project-selection";

export const Route = createFileRoute("/_dashboard/projects/$projectId")({
  errorComponent: DashboardPageError,
  params: {
    parse: (params) => {
      asProjectId(params.projectId);
      return params;
    },
  },
  component: function SelectedProject() {
    const { projectId } = Route.useParams();
    return (
      <div className={contentVariants()}>
        <ProjectSelection projectId={projectId}>
          <Outlet />
        </ProjectSelection>
      </div>
    );
  },
});
