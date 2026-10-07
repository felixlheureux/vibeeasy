import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { AccountSettings } from "@/features/account/settings-layout";

export const Route = createFileRoute("/_dashboard/account")({
  errorComponent: DashboardPageError,
  component: AccountSettings,
});
