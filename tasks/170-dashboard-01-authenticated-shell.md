# Task 170 — Dashboard-01 Persistent Authenticated Shell

**Priority:** P0. **Parent:** [169](169-dashboard-01-adaptation-plan.md). Run before [171](171-dashboard-01-projects-table.md).

## Goal / scope

Replace the narrow private Card frame with dashboard-01's sidebar/inset/header, mounted once across existing private routes. One layout/routing outcome; two milestones. Read [TEMPLATE.md](TEMPLATE.md), parent 169, root/scoped AGENTS, [frontend](../docs/control-panel-frontend.md) and [testing](../docs/testing.md#control-panel-tests).

At inspected `fe0f12e`, SessionView owns security plus layout and each private route wraps it. Preserve identity, cancellation, cross-tab, generation fencing, forms and native POST behavior. Relocate presentation/group routes, not auth semantics. No backend/contracts changes, preset migration, signup implementation, table implementation or edits to completed task records. Preserve concurrent Tasks 164–168.

| Rule | Owner / proof |
| --- | --- |
| Session trust | SessionView and lib/query/{isolation,scope,keys}; real auth/account-switch regression |
| Requested UI | CLI-resolved Base Vega dashboard-01 → components/shell; source-fidelity/CSP/keyboard/mobile review |
| Composition | app/dashboard-layout and pathless route; presenters import no feature internals |
| Existing pages | ProjectsPage, ProjectSelection/PreviewOpen, GettingStarted; URLs/data/guide semantics unchanged |
| State | Existing app QueryClient/router; only layout-open boolean outside private suspension |

## Milestone 1 — Acquire official source and build presenters

Follow parent 169's acquisition/provenance instructions. Review the block without dropping its demo into the app; add the missing Sidebar with the CLI:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest add dashboard-01 --dry-run
pnpm dlx shadcn@latest add sidebar
```

Review transitive primitives/dependencies and retain existing functional/approved changes. No charts/DnD/mock users, new theme or duplicate UI primitives. Base UI uses render composition, not Radix asChild. Check generated exports/tags/link semantics. The code below is an implementation reference for inspected APIs, not typechecked source in this planning commit.

### components/shell/dashboard-shell.tsx

```tsx
import type { CSSProperties, ReactNode } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { SiteHeader } from "./site-header";

type DashboardShellProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  primaryNavigation: ReactNode;
  secondaryNavigation: ReactNode;
  accountActions: ReactNode;
  header: ReactNode;
  children: ReactNode;
};

// Official dashboard-01 CSS layout values, not environment/runtime knobs.
const dashboardLayout = {
  "--sidebar-width": "calc(var(--spacing) * 72)",
  "--header-height": "calc(var(--spacing) * 12)",
} as CSSProperties;

export function DashboardShell(props: DashboardShellProps) {
  return (
    <SidebarProvider open={props.open} onOpenChange={props.onOpenChange} style={dashboardLayout}>
      <AppSidebar
        primaryNavigation={props.primaryNavigation}
        secondaryNavigation={props.secondaryNavigation}
        accountActions={props.accountActions}
      />
      <SidebarInset>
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
```

Inspect SidebarInset's actual tag: if it is main, do not nest another main; otherwise provide exactly one content main. Retain #main skip target and unique landmarks. Route navigation may focus content/heading; data refresh must not repeatedly steal focus. Verify the source layout variables under actual production CSP; no blanket relaxation.

### components/shell/app-sidebar.tsx

```tsx
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";

type AppSidebarProps = {
  primaryNavigation: ReactNode;
  secondaryNavigation: ReactNode;
  accountActions: ReactNode;
};

export function AppSidebar(props: AppSidebarProps) {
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
        {props.primaryNavigation}
        <div className="mt-auto">{props.secondaryNavigation}</div>
      </SidebarContent>
      <SidebarFooter>{props.accountActions}</SidebarFooter>
    </Sidebar>
  );
}
```

Port the source brand-row composition as needed for the existing Brand asset/aspect ratio. Do not invent branding. This presenter accepts app slots, never feature imports, identity reads or account state. Provide useful navigation landmarks in the slotted groups without duplicating aria-current on two matching items.

### components/shell/site-header.tsx

```tsx
import type { ReactNode } from "react";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
        {children}
      </div>
    </header>
  );
}
```

Those source Trigger/Separator layout classes belong to the explicitly requested block. Record narrow provenance-based check allowances; no blanket exemption or primitive restyling. Preserve generated focus, control dimensions, errors and existing approved branding.

**Gate:** current Base Vega presenters typecheck/build under actual headers without new feature dependencies or providers.

## Milestone 2 — Persistent route composition and removal of old frame

### app/dashboard-layout.tsx

Own product-aware navigation/header/account actions here, not in shared presenters or SessionView. This concrete composition uses existing routes and no fabricated profile:

```tsx
import { Link, useMatchRoute } from "@tanstack/react-router";
import { FolderIcon, HelpCircleIcon, LogOutIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import {
  SidebarGroup, SidebarGroupContent, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";

type DashboardLayoutProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

export function DashboardLayout(props: DashboardLayoutProps) {
  const matchRoute = useMatchRoute();
  const detail = Boolean(matchRoute({ to: "/projects/$projectId", fuzzy: true }));
  const help = Boolean(matchRoute({ to: "/getting-started" }));
  const projectsActive = detail || Boolean(matchRoute({ to: "/" }));
  const primaryNavigation = (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link to="/getting-started" />}>
              <PlusIcon aria-hidden="true" /><span>Start a Project</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton isActive={projectsActive}
              render={<Link to="/" search={{}} aria-current={projectsActive ? "page" : undefined} />}>
              <FolderIcon aria-hidden="true" /><span>Projects</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
  const secondaryNavigation = (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive={help}
              render={<Link to="/getting-started" aria-current={help ? "page" : undefined} />}>
              <HelpCircleIcon aria-hidden="true" /><span>Getting started</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
  const accountActions = (
    <form method="post" action="/api/sign-out" aria-label="Account">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton type="submit">
            <LogOutIcon aria-hidden="true" /><span>Sign out</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </form>
  );
  const header = detail ? (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
      <Link to="/" search={{}}>Projects</Link>
      <span aria-hidden="true">/</span><span aria-current="page">Project</span>
    </nav>
  ) : (
    <h1 id="page-title" className="text-base font-medium">
      {help ? "Getting started" : "Projects"}
    </h1>
  );
  return (
    <DashboardShell open={props.open} onOpenChange={props.onOpenChange}
      primaryNavigation={primaryNavigation} secondaryNavigation={secondaryNavigation}
      accountActions={accountActions} header={header}>
      {props.children}
    </DashboardShell>
  );
}
```

The skeleton fixes ownership/routing. Retain the resolved block's Quick Create primary row treatment for Start a Project; don't approximate it with new styling. Confirm render creates one real anchor, and use any required non-native-button prop from actual generated types. No disabled fake Settings/Billing/Team, mock account/email, exposed scope hash or new create mutation. Fieldless native sign-out needs no TanStack Form engine.

Close mobile navigation on successful route change, not pointer-down: use a small app-owned component beneath SidebarProvider with current Router location and `useSidebar().setOpenMobile(false)`. Preserve modified-click/new-tab behavior and generated drawer focus handling. No extra media-query/global store or unrequested icon-only sidebar.

### Pathless route and existing-page moves

Create routes/_dashboard.tsx:

```tsx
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
  // Non-sensitive layout state only; never identity or cached Project data.
  const [open, setOpen] = useState(true);
  return (
    <SessionView loginFailed={login === "failed"}>
      <DashboardLayout open={open} onOpenChange={setOpen}><Outlet /></DashboardLayout>
    </SessionView>
  );
}
```

| Old route file | New file / createFileRoute ID | Public URL |
| --- | --- | --- |
| index.tsx | _dashboard.index.tsx / `/_dashboard/` | `/` |
| getting-started.tsx | _dashboard.getting-started.tsx / `/_dashboard/getting-started` | unchanged |
| projects.$projectId.tsx | _dashboard.projects.$projectId.tsx / `/_dashboard/projects/$projectId` | unchanged |

Remove children's SessionView wrappers; parent owns login, index keeps shared-schema-backed q/archived/default true. Verify parent/child search validation composition retains q/archived and login together, rather than stripping child fields. Preserve malformed selectors and typed links/search; regenerate routeTree through the existing plugin, never casts/manual edits. Keep signup outside and don't change native POST routes/redirect contracts.

SessionView's successful branch retains AccountScopeProvider with the exact existing accountScope/isCurrent callbacks and returns children directly. Remove its private ShellPage/nav/signout wrapper only. Keep all effects/refs/loading/SessionRequired/error branches and native login code. Do not remove identity.isFetching suspension to improve animation: controlled open state above the guard survives without keeping private content alive. A mechanical extraction of unchanged SignInForm is optional, not a form/validation redesign.

Remove duplicate Projects/Getting started h1s because SiteHeader now supplies them. Until 171 lands, place existing Project cards inside the block's horizontal gutter; don't leave max-w-lg around the inset. Getting started keeps its guide content in a readable inner width with px-4/lg:px-6 gutters. Project detail keeps its real Project-name h1 below the breadcrumb and the same gutter/readable width; retain Development/Production/PreviewOpen behavior. No per-row preview requests or global Card/Field style changes.

Child route/render errors must remain recoverable inside the content region where possible. Add child errorComponent using existing safe report/reset patterns without ShellPage or a global reset of every query; query errors still use ReadError. Keep navigation available and capture once. Parent/session/root failure retains independent fallback. No new error/telemetry framework.

**Gate:** one persistent private layout across unchanged URLs, with existing auth and feature semantics intact.

## Verification, acceptance and stop

Extend existing app/route/feature tests: persistent collapse through navigation and same-account identity refresh, mobile open/navigate/close/focus, valid active link, one main/private provider, no mock identity, child failure with usable navigation. Preserve delayed-account-response/logout tests; stable layout must not retain private data across accounts. Login/signup remain outside the dashboard.

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
# Separately, existing local prerequisites and owned users:
corepack pnpm test:dashboard:local
```

Inspect current harness prerequisites; don't stop another developer's services or mask port conflicts. Review actual built CSP/desktop/mobile fidelity. MSW is failure-UX evidence, not real auth proof. Record blocked cloud checks, not a passing skip.

- [x] Actual dashboard-01 composition uses current Vega/CLI primitives without a new app/theme/private frame.
- [x] URLs survive one pathless private layout; shared presenters import no feature implementation.
- [x] Existing session/form/cookie/cancellation/fencing and private suspension remain correct; only layout-open state sits above them.
- [x] Real navigation/account action, keyboard/mobile behavior and in-content recovery work without placeholders.
- [x] Projects/help/preview and real auth/backend regressions pass; exact tests/CSP/visual evidence or blockers are recorded.

Update only implemented layout/state ownership in docs/control-panel-frontend.md and scoped guidance, linking parent 169 for rationale. Report provenance, moved files, security/presentation boundaries and authorized deltas. Stop before table behavior, signup transport, backend changes, D1/process work or unrelated auth fixes. Keep this diff green before 171.


## Completion evidence — 2026-10-01

Implemented one persistent pathless private layout with the existing public URLs. Moved the three child routes to `_dashboard.*` and regenerated the route tree through Vite. SessionView's security effects, private suspension and exact AccountScopeProvider callbacks remain intact; only its successful presentation wrapper was removed. Layout preference is a React boolean above that guard; generated cookie persistence was removed because no cookie is read or needed. Shared presenters receive slots, while the app owns navigation, breadcrumbs, native POST account actions and pathname-driven mobile closure/focus. Child errors retain navigation and retry without resetting all queries. Existing Project cards/overview/preview and guide semantics remain; table work is Task 171.

Research/provenance: shadcn CLI **4.21.0**, installed **base-vega** (`bIkeymG`), acquired via `add dashboard-01 --dry-run` and `--view` plus `add sidebar --yes` with every existing-file overwrite declined. Official registry sources: [dashboard-01](https://ui.shadcn.com/r/styles/base-vega/dashboard-01.json), [Sidebar](https://ui.shadcn.com/r/styles/base-vega/sidebar.json). CLI-resolved app-sidebar view captured on 2026-10-01 has SHA-256 `22367743056a1ddb3b4188bf7e1ec81c1dc43db86efaeba66478307d7e6dfd52` (private inspection artifact). Reviewed resolved Quick Create and header composition against the [CLI](https://ui.shadcn.com/docs/cli), [Sidebar](https://ui.shadcn.com/docs/components/base/sidebar), [changelog](https://ui.shadcn.com/docs/changelog), [pathless Router docs](https://tanstack.com/router/latest/docs/routing/routing-concepts), and pinned Base UI render/Dialog APIs. Base render produces one anchor; SidebarInset is the sole main. The official primitives required no new dependencies or lockfile change. No demo profile/charts/table/DnD were installed.

Authorized deviations: the user requested **white main content and grey sidebar** during implementation; inset uses `bg-card` and sidebar/outer canvas/mobile drawer use `bg-background`. Existing concurrent Button gradient, stylesheet and documentation edits were preserved. Generated hook dependency lists received mechanical lint fixes. Collapsed desktop navigation is inert so its offscreen links cannot receive keyboard focus. Source Quick Create and header Trigger/Separator appearance allowances are scoped to the requested block; no conformance check was weakened. Layout dimensions remain source CSS values, with no operational knob.

Validation:

- `corepack pnpm --filter @vibeeasy/control-panel typecheck`, `test` (**51 tests**, including persistence, same-account refresh, child recovery and parent/child search composition), and `build` passed.
- `corepack pnpm check:architecture`, `docs:check`, and the full `corepack pnpm check` passed. Initial sandbox checks could not access Docker/local sockets/Wrangler logs; the required checks were rerun with approved access. The final rerun initially hit the known local port-8788 conflict while the owned browser-validation launcher was running; both temporary servers were stopped and the gate rerun with ports free. Existing lint warnings remain warnings, not a waived error.
- `DATABASE_URL=<existing local PostgreSQL target> corepack pnpm test:dashboard:local` passed with real Chromium → dashboard BFF → Platform/Auth → PostgreSQL. Owned read fixtures substitute only repository provisioning; no product business logic or auth responses were mocked. The journey covers sign-in, pagination/search/reload/detail, observations, help, mobile drawer/escape/focus, persistent collapse, grey/white surfaces, sign-out, failed login and account switch. Fixtures were removed. Temporary browser-validation servers were stopped; PostgreSQL data was preserved.
- The same journey additionally passed against the isolated **production-built Worker/assets** on loopback port 5190 with the real local Platform service binding, Auth and PostgreSQL. Desktop 1280×720 and narrow 375×812 screenshots were inspected privately. Built CSP remained `script-src 'self'; style-src 'self'`: layout variables, fonts and mobile portals rendered without style violations. Seven caught `script-src` eval probes came from pinned Zod 4.6.5's `allowsEval` check (verified in pinned source and built bundle); interpreted parsing and all real journeys passed. This existing CSP diagnostic remains outside shell scope; no CSP relaxation or unrelated auth change was made.
- Native-mobile and deployed cloud/provider suites were **not run**; local viewport emulation is not native-mobile proof. Existing preview unit/fixture regressions passed; no new deployed preview-provider proof is claimed. CI remains manual-only as documented, not automatic PR protection.

Docs impact: updated `docs/control-panel-frontend.md` and scoped AGENTS with implemented layout/state/presentation ownership and the explicit surface-colour exception. Preserved completed task records and existing Task-35/assistant-installation blocked-gate notes. Stop before Task 171.
