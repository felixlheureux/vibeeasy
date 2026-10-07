import { createFileRoute } from "@tanstack/react-router";
import { ProjectDatabaseSettings } from "@/features/projects/components/database-settings";

export const Route = createFileRoute(
  "/_dashboard/projects/$projectId/settings",
)({
  component: function ProjectSettings() {
    const { projectId } = Route.useParams();
    return <ProjectDatabaseSettings key={projectId} projectId={projectId} />;
  },
});
