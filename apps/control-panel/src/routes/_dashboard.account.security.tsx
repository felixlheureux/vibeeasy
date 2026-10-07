import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { SecurityPage } from "@/features/account/security-page";

export const Route = createFileRoute("/_dashboard/account/security")({
  errorComponent: DashboardPageError,
  component: SecurityPage,
});
