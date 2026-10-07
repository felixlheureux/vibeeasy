import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { ThemeChoice } from "@/components/shell/theme-choice";

export const Route = createFileRoute("/_dashboard/account/appearance")({
  errorComponent: DashboardPageError,
  component: ThemeChoice,
});
