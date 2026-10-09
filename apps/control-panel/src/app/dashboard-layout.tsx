import { Link, useLocation, useMatchRoute } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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
  const creating = pathname === "/projects/new";
  const detail =
    !creating &&
    Boolean(matchRoute({ to: "/projects/$projectId", fuzzy: true }));
  const help = Boolean(matchRoute({ to: "/guide" }));
  const projectsActive = creating || detail || Boolean(matchRoute({ to: "/" }));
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
        to="/guide"
        className={linkClass}
        aria-current={help ? "page" : undefined}
      >
        Guide
      </Link>
    </>
  );
  const accountActions = (
    <>
      <DropdownMenuItem render={<Link to="/account" />}>
        Account
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link to="/account/security" />}>
        Security
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link to="/account/appearance" />}>
        Appearance
      </DropdownMenuItem>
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
      {creating
        ? "New Project"
        : pathname === "/account/appearance"
          ? "Appearance"
          : pathname === "/account/security"
            ? "Security"
            : pathname === "/account"
              ? "Account"
              : help
                ? "Guide"
                : "Projects"}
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
