import { createFileRoute } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { AccountPage } from "@/features/account/account-page";

export const Route = createFileRoute("/_dashboard/account/")({
  errorComponent: DashboardPageError,
  component: AccountPage,
});
