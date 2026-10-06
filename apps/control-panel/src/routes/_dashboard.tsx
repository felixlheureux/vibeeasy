import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardLayout } from "@/app/dashboard-layout";
import { SessionView } from "@/features/auth/components/session-view";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardRoute,
});
function DashboardRoute() {
  return (
    <SessionView>
      <DashboardLayout>
        <Outlet />
      </DashboardLayout>
    </SessionView>
  );
}
