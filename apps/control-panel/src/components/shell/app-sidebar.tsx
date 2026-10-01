import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function AppSidebar({
  primaryNavigation,
  secondaryNavigation,
  accountActions,
}: {
  primaryNavigation: ReactNode;
  secondaryNavigation: ReactNode;
  accountActions: ReactNode;
}) {
  return (
    <Sidebar variant="inset" collapsible="offcanvas">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link to="/" search={{}} />}>
              <Brand />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {primaryNavigation}
        <div className="mt-auto">{secondaryNavigation}</div>
      </SidebarContent>
      <SidebarFooter>{accountActions}</SidebarFooter>
    </Sidebar>
  );
}
