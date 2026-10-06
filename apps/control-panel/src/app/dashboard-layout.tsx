import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import { CirclePlusIcon, FolderIcon, HelpCircleIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { ThemeChoice } from "@/components/shell/theme-choice";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { SignOutButton } from "@/features/auth/components/sign-out-button";

function NavigationEffects() {
  const pathname = useLocation({
    select: (location) => location.pathname,
  });
  const previous = useRef(pathname);
  const { setOpenMobile } = useSidebar();
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    setOpenMobile(false);
    document.getElementById("main")?.focus();
  }, [pathname, setOpenMobile]);
  return null;
}

export function DashboardLayout(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const matchRoute = useMatchRoute();
  const detail = Boolean(
    matchRoute({ to: "/projects/$projectId", fuzzy: true }),
  );
  const help = Boolean(matchRoute({ to: "/getting-started" }));
  const projectsActive = detail || Boolean(matchRoute({ to: "/" }));
  const primaryNavigation = (
    <nav aria-label="Projects navigation">
      <SidebarGroup>
        <SidebarGroupContent className="flex flex-col gap-2">
          <SidebarMenu>
            <SidebarMenuItem className="flex items-center gap-2">
              {/* Official dashboard-01 Quick Create treatment, authorized by Task 170. */}
              <SidebarMenuButton
                className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                render={<Link to="/getting-started" />}
              >
                <CirclePlusIcon aria-hidden="true" />
                <span>Start a Project</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={projectsActive}
                render={
                  <Link
                    to="/"
                    search={{}}
                    aria-current={projectsActive ? "page" : undefined}
                  />
                }
              >
                <FolderIcon aria-hidden="true" />
                <span>Projects</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </nav>
  );
  const secondaryNavigation = (
    <nav aria-label="Help">
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={help}
                render={
                  <Link
                    to="/getting-started"
                    aria-current={help ? "page" : undefined}
                  />
                }
              >
                <HelpCircleIcon aria-hidden="true" />
                <span>Getting started</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </nav>
  );
  const accountActions = (
    <>
      <ThemeChoice />
      <nav aria-label="Account">
        <SidebarMenu>
          <SidebarMenuItem>
            <SignOutButton />
          </SidebarMenuItem>
        </SidebarMenu>
      </nav>
    </>
  );
  const header = detail ? (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-2 text-sm"
    >
      <Link to="/" search={{}}>
        Projects
      </Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Project</span>
    </nav>
  ) : (
    <h1 id="page-title" className="text-base font-medium">
      {help ? "Getting started" : "Projects"}
    </h1>
  );
  return (
    <DashboardShell
      {...props}
      primaryNavigation={primaryNavigation}
      secondaryNavigation={secondaryNavigation}
      accountActions={accountActions}
      header={header}
      navigationEffects={<NavigationEffects />}
    />
  );
}
