import type { CSSProperties, ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { SiteHeader } from "./site-header";

const dashboardLayout = {
  "--sidebar-width": "calc(var(--spacing) * 72)",
  "--header-height": "calc(var(--spacing) * 12)",
} as CSSProperties;

export function DashboardShell(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  primaryNavigation: ReactNode;
  secondaryNavigation: ReactNode;
  accountActions: ReactNode;
  header: ReactNode;
  children: ReactNode;
  navigationEffects: ReactNode;
}) {
  return (
    <SidebarProvider
      open={props.open}
      onOpenChange={props.onOpenChange}
      style={dashboardLayout}
    >
      {props.navigationEffects}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50"
      >
        Skip to content
      </a>
      <AppSidebar
        primaryNavigation={props.primaryNavigation}
        secondaryNavigation={props.secondaryNavigation}
        accountActions={props.accountActions}
      />
      <SidebarInset className="min-w-0">
        <SiteHeader>{props.header}</SiteHeader>
        <div id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
          <div className="@container/main flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-w-0 flex-col gap-4 py-4 md:gap-6 md:py-6">
              {props.children}
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
