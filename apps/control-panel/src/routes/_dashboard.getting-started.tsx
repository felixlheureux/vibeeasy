import { createFileRoute, Link } from "@tanstack/react-router";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { GettingStarted } from "@/features/getting-started/getting-started";

export const Route = createFileRoute("/_dashboard/getting-started")({
  errorComponent: DashboardPageError,
  component: function GettingStartedPage() {
    return (
      <div className="max-w-3xl space-y-5 px-4 lg:px-6">
        <Link to="/" className="underline">
          All Projects
        </Link>
        <GettingStarted />
      </div>
    );
  },
});
