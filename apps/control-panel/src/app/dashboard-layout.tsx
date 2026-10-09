import {
  Link,
  useLocation,
  useMatches,
  useMatchRoute,
} from "@tanstack/react-router";
import { BookOpenIcon, FolderOpenIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Brand } from "@/components/brand";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { shellNavigationLinkClass } from "@/components/shell/navigation";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { SignOutButton } from "@/features/auth/components/sign-out-button";

function NavigationEffects() {
  const pathname = useMatches({
    select: (matches) => matches.at(-1)?.pathname,
  });
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const destination =
      document.querySelector<HTMLElement>("[data-creation-focus]") ??
      document.getElementById("main");
    destination?.focus();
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
  // Router owns matching; both presenters consume this one typed definition.
  const destinations = [
    {
      to: "/",
      label: "Projects",
      icon: FolderOpenIcon,
      current: projectsActive,
    },
    { to: "/guide", label: "Guide", icon: BookOpenIcon, current: help },
  ] as const;
  const navigation = destinations.map(({ to, label, icon: Icon, current }) => (
    <Link
      key={to}
      to={to}
      search={{}}
      preload={false}
      activeOptions={{ exact: true, includeSearch: false }}
      className={shellNavigationLinkClass}
      aria-current={current ? "page" : undefined}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="break-words text-center">{label}</span>
    </Link>
  ));
  const home = (
    <Link
      to="/"
      search={{}}
      preload={false}
      aria-label="VibeEasy Projects"
      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="md:hidden">
        <Brand />
      </span>
      <img
        src="/vibeeasy-icon.png"
        alt=""
        width={256}
        height={256}
        className="hidden size-8 object-contain md:block"
      />
    </Link>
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
  const header = creating ? (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <Link
        aria-label="Projects home"
        to="/"
        search={{}}
        className="underline-offset-4 hover:underline focus-visible:outline-2"
      >
        Projects
      </Link>
      <span aria-hidden="true" className="mx-2">
        /
      </span>
      <span aria-current="page">New Project</span>
    </nav>
  ) : detail ? (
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
      {pathname === "/account/appearance"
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
      home={home}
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
