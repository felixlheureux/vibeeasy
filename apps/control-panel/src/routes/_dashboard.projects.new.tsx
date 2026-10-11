import { createFileRoute } from "@tanstack/react-router";
import { ProjectIdSchema } from "@vibeeasy/contracts";
import { z } from "zod";
import { DashboardPageError } from "@/app/dashboard-page-error";
import {
  type CreationMethod,
  ProjectCreationEntry,
} from "@/features/project-creation/project-creation-entry";

export const Route = createFileRoute("/_dashboard/projects/new")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { project_id?: string; method?: CreationMethod } => {
    const id = ProjectIdSchema.optional().parse(search.project_id);
    // A returning authorized Project selector takes precedence over setup.
    if (id) return { project_id: id };
    const method = z.enum(["ai", "manual"]).optional().parse(search.method);
    return method ? { method } : {};
  },
  errorComponent: DashboardPageError,
  component: () => {
    const search = Route.useSearch();
    return (
      <ProjectCreationEntry
        projectId={search.project_id}
        method={search.method}
      />
    );
  },
});
