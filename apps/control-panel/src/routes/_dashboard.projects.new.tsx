import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { NewProjectPage } from "@/features/project-creation/new-project-page";

export const Route = createFileRoute("/_dashboard/projects/new")({
  errorComponent: DashboardPageError,
  component: NewProjectPage,
});
