import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { DashboardLayout } from "@/app/dashboard-layout";
import { SessionView } from "@/features/auth/components/session-view";

export const Route = createFileRoute("/_dashboard")({
  component: DashboardRoute,
});
function DashboardRoute() {
  const [open, setOpen] = useState(true);
  return (
    <SessionView>
      <DashboardLayout open={open} onOpenChange={setOpen}>
        <Outlet />
      </DashboardLayout>
    </SessionView>
  );
}
