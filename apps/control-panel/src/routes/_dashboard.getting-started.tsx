import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { buttonVariants } from "@/components/ui/button";
import { GettingStarted } from "@/features/getting-started/getting-started";

export const Route = createFileRoute("/_dashboard/getting-started")({
  errorComponent: DashboardPageError,
  component: function GettingStartedPage() {
    return (
      <div className="max-w-4xl space-y-6 px-4 lg:px-6">
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          All Projects
        </Link>
        <GettingStarted />
      </div>
    );
  },
});
