# Task 171 — Dashboard-01 Backend-Backed Projects Table

**Priority:** P0. **Parent:** [169](169-dashboard-01-adaptation-plan.md). **Prerequisite:** [170](170-dashboard-01-authenticated-shell.md).

## Goal / scope

Replace the Projects card grid with dashboard-01's table surface, controlled toolbar and cursor footer. One feature-presentation outcome, two milestones. Preserve existing search/query/auth/empty/preview behavior; no API redesign or generic DataTable framework.

Read [TEMPLATE.md](TEMPLATE.md), parent 169, root/scoped AGENTS, [frontend](../docs/control-panel-frontend.md), [contracts](../docs/code-architecture.md#8-canonical-public-schemas-live-in-contracts), [testing](../docs/testing.md#control-panel-tests). Inspect current features/projects api/queries, components/projects-page/read-error, projects.test.tsx, overview.test.tsx, relocated index route and existing local smoke. Preserve completed/active work.

| Rule | Owner / proof |
| --- | --- |
| Row type | contracts-exported ProjectSummary, not a handwritten frontend DTO |
| Data | projectsQuery(scope,query,archived), shared transport/cancellation and account lifetime |
| Filters | Router-validated q/archived, include-archived default true |
| Rendering | Feature-local CLI Table/Badge, no demo state/validation/page engine |
| Recovery | Existing GettingStarted/ReadError/ProjectSelection/PreviewOpen and real backend regressions |

## Milestone 1 — Pure table, toolbar and footer

Acquire the actual resolved source as prescribed by 169. Add only missing primitives, reviewing changes to existing ones:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest add table badge
```

Keep Vega/Button/Input/Field. A fixed four-column read-only table doesn't need TanStack Table, DnD, Recharts, selection/edit drawers or fake saves. Do not import the demo's model/dependencies or write a substitute generic table engine. Code below defines intended implementation and owners; it is not application-typechecked in this planning commit. Reconcile actual CLI exports without changing the invariant.

### features/projects/components/projects-table.tsx

```tsx
import { Link } from "@tanstack/react-router";
import type { ProjectSummary } from "@vibeeasy/contracts";
import { format, isValid } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCaption, TableCell,
  TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

function ProjectDate({ value }: { value: string }) {
  const date = new Date(value);
  if (!isValid(date)) return <span>Unavailable</span>;
  return <time dateTime={date.toISOString()}>{format(date, "PPp")}</time>;
}

export function ProjectsTable({ projects }: { projects: readonly ProjectSummary[] }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableCaption className="sr-only">Projects ordered by recent activity</TableCaption>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead scope="col">Project</TableHead>
            <TableHead scope="col">Lifecycle</TableHead>
            <TableHead scope="col">Last activity</TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id}>
              <TableCell>
                <div className="min-w-0 max-w-sm">
                  <Link to="/projects/$projectId" params={{ projectId: project.id }}
                    title={project.name}
                    className="block truncate font-medium underline-offset-4 hover:underline">
                    {project.name}
                  </Link>
                  <span className="block truncate text-sm text-muted-foreground" title={project.slug}>
                    {project.slug}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={project.archived_at ? "secondary" : "outline"}>
                  {project.archived_at ? "Archived" : "Active"}
                </Badge>
              </TableCell>
              <TableCell><ProjectDate value={project.last_activity_at} /></TableCell>
              <TableCell className="hidden lg:table-cell"><ProjectDate value={project.created_at} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
```

Keep the block's bordered surface/muted header and preset density; only column/content/responsive changes are authorized. Use Table's generated horizontal scroll owner without clipping or conflicting scroll wrappers; add keyboard focus/region naming there if needed. Keep Project/lifecycle/activity usable on narrow screens, Created secondary, and scrolling inside the surface. No second mobile renderer, clickable tr, nested actions/link or title-only accessible name. Full names remain actual DOM text. Don't create a fixed-height second scroll area just for the demo sticky header. Date formatting reuses date-fns and safe fallback; don't fabricate dates/readiness/publication or support local global sorting.

### features/projects/components/projects-toolbar.tsx

```tsx
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type ProjectsToolbarProps = {
  query: string;
  archived: boolean;
  refreshing: boolean;
  onSearch: (value: string) => void;
  onArchivedChange: (value: boolean) => void;
  onRefresh: () => void;
};

export function ProjectsToolbar(props: ProjectsToolbarProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-full md:max-w-sm">
        <Field>
          <FieldLabel htmlFor="project-search">Search Projects</FieldLabel>
          <Input id="project-search" type="search" placeholder="Search by name or slug"
            value={props.query} onChange={(event) => props.onSearch(event.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:ml-auto">
        {props.query.trim() && (
          <Button variant="ghost" size="sm" type="button" onClick={() => props.onSearch("")}>
            Clear search
          </Button>
        )}
        <Button variant={props.archived ? "secondary" : "outline"} size="sm" type="button"
          aria-pressed={props.archived} onClick={() => props.onArchivedChange(!props.archived)}>
          Include archived
        </Button>
        <Button variant="outline" size="sm" type="button" disabled={props.refreshing} onClick={props.onRefresh}>
          Refresh Projects
        </Button>
      </div>
    </div>
  );
}
```

Filters navigate server data, not submit product input: Router owns them, not a new Form/draft-filter store. Use supported variants/sizes and surrounding layout. Start a Project already exists in the persistent sidebar; don't add a direct-create form or new mutation. Server errors continue through the existing client; no raw fetch or copied validation.

### features/projects/components/projects-footer.tsx

```tsx
import { Button } from "@/components/ui/button";

type ProjectsFooterProps = {
  loadedCount: number;
  hasMore: boolean;
  fetching: boolean;
  nextPageFailed: boolean;
  onLoadMore: () => void;
};

export function ProjectsFooter(props: ProjectsFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        {props.loadedCount} {props.loadedCount === 1 ? "Project" : "Projects"} loaded
      </p>
      {props.hasMore && (
        <Button variant="outline" size="sm" type="button"
          disabled={props.fetching} onClick={props.onLoadMore}>
          {props.nextPageFailed ? "Retry loading more" : "Load more Projects"}
        </Button>
      )}
    </div>
  );
}
```

No backend total/page-number/sort exists. Keep cursor continuation, not demo page-count/last-page/rows-per-page controls. No total derived from one page, local filter/sort over partial rows or fetch-all workaround. Preserve the same footer alignment as the block without duplicating its unsupported behavior.

**Gate:** actual ProjectSummary/preset presenters compile, no network/business state or unnecessary dependencies inside them.

## Milestone 2 — Reuse query orchestration and prove real behavior

Replace ProjectsPage's Card imports/grid with the presenters. Preserve existing query options, scoped keys, transport and deduplication. The following reference shows full state composition:

```tsx
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { GettingStarted } from "@/features/getting-started/getting-started";
import { useAccountScope } from "@/lib/query/scope";
import { projectsQuery } from "../queries";
import { ProjectsFooter } from "./projects-footer";
import { ProjectsTable } from "./projects-table";
import { ProjectsToolbar } from "./projects-toolbar";
import { ReadError } from "./read-error";

type ProjectsPageProps = {
  query: string;
  archived: boolean;
  onSearch: (value: string) => void;
  onArchivedChange: (value: boolean) => void;
};

export function ProjectsPage(props: ProjectsPageProps) {
  const scope = useAccountScope();
  const result = useInfiniteQuery(projectsQuery(scope.accountScope, props.query, props.archived));
  const projects = useMemo(() => [...new Map(
    (result.data?.pages ?? []).flatMap((page) => page.data)
      .map((project) => [project.id, project] as const),
  ).values()], [result.data?.pages]);
  const empty = result.isSuccess && projects.length === 0;
  const accountEmpty = empty && !props.query.trim() && props.archived;

  return (
    <section aria-label="Projects" className="flex min-w-0 flex-col gap-4 px-4 lg:px-6">
      <ProjectsToolbar query={props.query} archived={props.archived}
        refreshing={result.isFetching} onSearch={props.onSearch}
        onArchivedChange={props.onArchivedChange} onRefresh={() => { void result.refetch(); }} />
      <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {result.isPending ? "Loading Projects…" : result.isFetching
          ? result.isFetchingNextPage ? "Loading more Projects…" : "Refreshing Projects…" : ""}
      </div>
      {projects.length > 0 && <ProjectsTable projects={projects} />}
      {result.isError && (
        <ReadError error={result.error} retry={() => {
          void (result.isFetchNextPageError ? result.fetchNextPage() : result.refetch());
        }} />
      )}
      {accountEmpty && <GettingStarted welcome />}
      {empty && props.query.trim() && <p>No Projects match this search. Clear the search to see other Projects.</p>}
      {empty && !props.query.trim() && !props.archived && (
        <div className="flex flex-wrap items-center gap-3">
          <p>No active Projects. Earlier work may be archived.</p>
          <Button variant="outline" size="sm" type="button" onClick={() => props.onArchivedChange(true)}>
            Include archived Projects
          </Button>
        </div>
      )}
      {projects.length > 0 && (
        <ProjectsFooter loadedCount={projects.length} hasMore={result.hasNextPage}
          fetching={result.isFetching} nextPageFailed={result.isFetchNextPageError}
          onLoadMore={() => { void result.fetchNextPage(); }} />
      )}
    </section>
  );
}
```

One public ID renders once, first-seen server order remains, and later metadata replaces duplicate entries as before. useMemo derives data, not copies it into another store. Keep cached rows during additional-read failures, never show onboarding for a failure, and don't expose old-account placeholders. A cached successful empty state can persist while revalidation is in progress, without claiming the refresh succeeded. One click must trigger one retry: ReadError/footer actions must agree on the failed cursor, not call both refetch and fetchNextPage. Don't add competing primary retry controls.

Use restrained table-shaped Skeleton feedback on initial load if useful, clearly non-data and preset-owned. Keep a stable live region, not repeated announcements per cell/render, and no focus stealing on refresh. The shell already provides the Projects h1. Remove the former card grid, extra Start a Project text link and duplicate heading; retain existing onboarding rather than replacing it with an empty decorative block.

Relocated `_dashboard.index.tsx` keeps shared-schema q/archive validation and default archived=true. Replace old onArchived toggle prop with explicit onArchivedChange(value). Example URL wiring preserves inherited valid search fields:

```tsx
<ProjectsPage query={q} archived={archived}
  onSearch={(value) => {
    void navigate({ replace: true, search: (previous) => ({ ...previous, q: value, archived }) });
  }}
  onArchivedChange={(value) => {
    void navigate({ search: (previous) => ({ ...previous, q, archived: value }) });
  }}
/>
```

Existing keyed infinite queries reset for changed filters and consume AbortSignal. No request-generation engine, query-state mirror or arbitrary debounce/polling value. Preserve typed links, deep links and Back behavior. No per-row workspace/preview calls; only the selected Project page owns those reads/capabilities.

## Focused proof

Reuse existing projects.test.tsx, overview.test.tsx, app tests and tests/local/control-panel-smoke.ts. Update card assertions to table roles/labels, not CSS strings. Keep actual client/schemas/backend boundaries.

| Scenario | Evidence |
| --- | --- |
| Real list → search → cursor continuation → Project → preview → back | Existing browser/BFF/Platform/Auth/database journey with owned fixtures; preserve preview authorization/isolation |
| Out-of-order search, changed filters, duplicate IDs between pages, later-page failure | Controlled HTTP tests through actual query/client; correct rows and cursor retry |
| Account-empty, active-only-empty, search-empty, HTTP/contract failure | Distinct truthful states; welcome only after successful unfiltered include-archived emptiness |
| A logs out, B logs in, delayed A response | Existing account-isolation proof, no A rows/callbacks in B |
| Keyboard/narrow screen/long Unicode name/date fallback | Accessible row links, contained overflow, safe time markup, stable focus/sidebar |

Few coherent tests, no pristine primitive tests, import-count proof, huge snapshots or arbitrary coverage quota. Review before/after desktop/mobile against the requested block; screenshots are not backend proof. Verify actual built Worker CSP. Keep signup/social/legal limitations and new archive/write APIs out of scope.

## Verification / acceptance / stop

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
# Explicit existing local integration prerequisites:
corepack pnpm test:dashboard:local
```

Reuse cloud acceptance only for changed deployed behavior; record actual CI triggers, substitutions and blocked prerequisites. No automatic deployment/production mutation. Update implemented table/cursor ownership in the frontend guide, not this whole code listing.

- [ ] Real Projects use the dashboard-01-style table, not cards or a demo model.
- [ ] Toolbar/table/footer are separate; ProjectSummary, queries/keys/config/client stay authoritative.
- [ ] Cursor ordering/deduplication/search/account isolation remain correct; no fabricated totals/sorting/status/preview controls.
- [ ] Empty/loading/error/refresh/continuation states remain truthful, responsive and accessible.
- [ ] Existing real backend/preview/auth journeys and focused table cases pass or explicit blockers remain recorded.
- [ ] Only necessary primitives/dependencies and authorized visual adaptation were added; unrelated code/task records remain untouched.

Stop when table plus Task-170 shell satisfy parent 169. Report provenance, changed owners/removed card code, behavior/visual/CSP evidence and exact checks. No generic table framework, analytics, bulk operations, auth redesign or customer-starter changes.
