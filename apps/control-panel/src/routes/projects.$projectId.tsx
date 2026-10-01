import { createFileRoute } from "@tanstack/react-router";
import { asProjectId } from "@vibeeasy/contracts";
import { ShellPage } from "@/components/shell/page";
import { SessionView } from "@/features/auth/components/session-view";
import { ProjectSelection } from "@/features/projects/components/project-selection";

export const Route = createFileRoute("/projects/$projectId")({
  params: {
    parse: (params) => {
      asProjectId(params.projectId);
      return params;
    },
  },
  component: function SelectedProject() {
    const { projectId } = Route.useParams();
    return (
      <ShellPage>
        <SessionView loginFailed={false}>
          <ProjectSelection projectId={projectId} />
        </SessionView>
      </ShellPage>
    );
  },
});
