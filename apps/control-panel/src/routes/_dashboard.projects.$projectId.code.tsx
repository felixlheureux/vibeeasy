import { createFileRoute } from "@tanstack/react-router";
import { ProjectCode } from "@/features/projects/components/project-code";

export const Route = createFileRoute("/_dashboard/projects/$projectId/code")({
  component: ProjectCode,
});
