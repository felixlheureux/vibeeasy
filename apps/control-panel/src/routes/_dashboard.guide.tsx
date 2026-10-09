import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { Guide } from "@/features/getting-started/guide";

export const Route = createFileRoute("/_dashboard/guide")({
  errorComponent: DashboardPageError,
  component: Guide,
});
