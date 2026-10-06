import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { ThemeChoice } from "@/components/shell/theme-choice";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { SignOutButton } from "@/features/auth/components/sign-out-button";

function NavigationEffects() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    document.getElementById("main")?.focus();
  }, [pathname]);
  return null;
}

export function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const matchRoute = useMatchRoute();
  const detail = Boolean(
    matchRoute({ to: "/projects/$projectId", fuzzy: true }),
  );
  const help = Boolean(matchRoute({ to: "/getting-started" }));
  const projectsActive = detail || Boolean(matchRoute({ to: "/" }));
  // One route/label/order definition for both visible desktop and mobile links.
  const linkClass = `${buttonVariants({ variant: "ghost", size: "sm" })} justify-start border-b-2 border-transparent aria-[current=page]:border-foreground aria-[current=page]:font-semibold`;
  const navigation = (
    <>
      <Link
        to="/"
        search={{}}
        className={linkClass}
        aria-current={projectsActive ? "page" : undefined}
      >
        Projects
      </Link>
      <Link
        to="/getting-started"
        className={linkClass}
        aria-current={help ? "page" : undefined}
      >
        Guide
      </Link>
    </>
  );
  const accountActions = (
    <>
      <ThemeChoice />
      <DropdownMenuSeparator />
      <SignOutButton menu />
    </>
  );
  const header = detail ? (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-2 text-sm"
    >
      <Link
        to="/"
        search={{}}
        className="underline-offset-4 hover:underline focus-visible:outline-2"
      >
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
      navigation={navigation}
      accountActions={accountActions}
      header={header}
      pathname={pathname}
      navigationEffects={<NavigationEffects />}
    >
      {children}
    </DashboardShell>
  );
}
