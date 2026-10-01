import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { DashboardLayout } from "@/app/dashboard-layout";
import { SessionView } from "@/features/auth/components/session-view";

const dashboardSearch = z.object({ login: z.literal("failed").optional() });
export const Route = createFileRoute("/_dashboard")({
  validateSearch: (search) => dashboardSearch.parse(search),
  component: DashboardRoute,
});
function DashboardRoute() {
  const { login } = Route.useSearch();
  const [open, setOpen] = useState(true);
  return (
    <SessionView loginFailed={login === "failed"}>
      <DashboardLayout open={open} onOpenChange={setOpen}>
        <Outlet />
      </DashboardLayout>
    </SessionView>
  );
}
