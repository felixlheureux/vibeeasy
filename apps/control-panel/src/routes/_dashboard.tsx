import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardLayout } from "@/app/dashboard-layout";
import { SessionView } from "@/features/auth/components/session-view";
import { ProjectHandoffProvider } from "@/features/project-creation/handoff-scope";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardRoute,
});
function DashboardRoute() {
  return (
    <SessionView>
      <ProjectHandoffProvider>
        <DashboardLayout>
          <Outlet />
        </DashboardLayout>
      </ProjectHandoffProvider>
    </SessionView>
  );
}
