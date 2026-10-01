# Task 169 — Dashboard-01 Adaptation Plan

**Type:** Parent Plan / Acceptance Specification — assign children, not this file.
**Priority:** P0 — next dashboard work after Task 101; before final launch-onboarding visual integration and development-only Task-35 acceptance.

## Outcome and sequence

Use the actual shadcn `dashboard-01` UI for VibeEasy's authenticated control panel, including a real Projects table. Keep its selected layout; adapt its implementation to our architecture, not our architecture to the demo. No new application scaffold, auth rewrite, theme experiment or customer-starter change.

Execute separately:

1. [170 — Persistent authenticated shell](170-dashboard-01-authenticated-shell.md): sidebar/inset/header, stable private route layout and integration of existing pages.
2. [171 — Backend-backed Projects table](171-dashboard-01-projects-table.md): replace cards with the adapted table/toolbar/footer, preserving queries and onboarding.

The split follows [TEMPLATE.md](TEMPLATE.md): shell/routing and feature table presentation are independently reviewable. Both children include implementation code. Preserve completed tasks and concurrent work. Existing Tasks 164–168 concern assistant installation/onboarding, not this dashboard migration: do not rename, reopen or overwrite them. Their provider/packaging work can continue; launch onboarding must ultimately use this shell, not a parallel layout.

## Inspected facts and source

Application source was reviewed at `fe0f12e0d8c04e523be985d99baaf57ca6f6a4a0`. Concurrent `2c6c8046adcba32a65c06821350b28b6fe049358` adds favicon and launch tasks; preserve it. Re-read latest source before execution.

| Current owner | Observed constraint |
| --- | --- |
| `components/shell/page.tsx` | Signed-in content is constrained by a `max-w-lg` Card; inappropriate as the dashboard canvas. |
| `features/auth/components/session-view.tsx` | Owns session/cross-tab/account teardown plus navigation/frame/logout. It suspends private rendering during identity refresh. |
| `routes/index.tsx`, `getting-started.tsx`, `projects.$projectId.tsx` | Each wraps SessionView separately. URLs must remain `/`, `/getting-started`, `/projects/$projectId`. |
| `features/projects/components/projects-page.tsx` | Working scoped infinite query, ID deduplication, search/archive filters, continuation/retry and empty onboarding, rendered as cards. |
| `features/projects/{api,queries}.ts` | Existing HTTP/query owners; reuse unchanged semantic behavior. |
| `packages/contracts/src/projects.ts` | ProjectSummary contains name, slug, timestamps and optional archived timestamp. List has data/has_more/next_cursor, not totals, numbered pages or arbitrary sorting. |
| `packages/contracts/src/auth.ts` | Identity exposes authenticated/accountScope, not name, email, avatar, plan or organization. |
| `components.json` / frontend guide | Installed `bIkeymG` / Base Vega, Lucide, Inter. Do not migrate preset again. |

Official `shadcn-ui/ui` source inspected under `apps/v4/registry/bases/base/blocks/dashboard-01/`:

| File | Git blob identity |
| --- | --- |
| `page.tsx` | `2f68629c3c4d575400b662aa616fd1a3bf346c3f` |
| `components/app-sidebar.tsx` | `8bdc5d3820a6dda5c6637fc26f4e4b51131a9310` |
| `components/site-header.tsx` | `22072ffe50aa777e5988cff51192d20837423519` |
| `components/data-table.tsx` | `97600834509da73a800f5912ce57c8436749c496` |

These identify reviewed references, not an installation. Record the exact CLI-resolved Base Vega source during implementation. Raw registry files contain icon/style placeholders; do not import registry internals. The planning code has not been application-typechecked or browser-tested.

## Intended information architecture

```text
┌──────────────────────┬──────────────────────────────────────────────────┐
│ VibeEasy             │ sidebar toggle │ Projects                       │
│                      ├──────────────────────────────────────────────────┤
│ [+ Start a Project]  │ Search Projects   Include archived   Refresh     │
│ Projects             │                                                  │
│                      │ Project        Lifecycle   Last activity Created│
│                      │ Meal Planner   Active      ...           ...    │
│                      │ Trip Board     Archived    ...           ...    │
│                      │                                                  │
│                      │ 20 Projects loaded             Load more        │
│ Getting started      │                                                  │
│ Account / Sign out   │                                                  │
└──────────────────────┴──────────────────────────────────────────────────┘
```

Placement only, not a custom pixel theme. Keep the block's inset canvas, offcanvas sidebar, compact header, gutters, bordered table and neutral surfaces. Use available desktop width; remove the outer auth Card, not merely widen its max-width. No hero, fake KPI row, chart-sized hole or second mobile card list. Mobile uses generated navigation and contained table scrolling.

| Keep/adapt | Product decision |
| --- | --- |
| SidebarProvider / inset Sidebar / SidebarInset | One persistent private frame. Preserve source sidebar width `calc(var(--spacing) * 72)` and header height `calc(var(--spacing) * 12)` as CSS layout values, not env configuration. |
| Brand / Quick Create | Existing Brand/assets; Start a Project links to AI-first Getting started, never a new create mutation or wizard. |
| Main/secondary navigation | Projects active on list/detail; Getting started accessible persistently. No redundant Dashboard page or unsupported Settings/Billing/Team/Search. |
| User footer | Neutral Account and real native sign-out. No fake profile, placeholder plan, exposed scope hash or needless one-item menu. |
| SiteHeader | Toggle, separator and small route heading. Detail uses a breadcrumb so the real Project name remains its h1. No decorative duplicate title. |
| Table surface | Retain bordered rounded container, muted header, restrained cells and aligned toolbar/footer. |
| Columns | Project name with slug; Lifecycle (Active/Archived); Last activity; Created (secondary on mobile). Name is a real detail link. |
| Controls | Existing search, Include archived, Refresh, cursor Load more. Count explicitly means loaded, never account total. |
| Detail/help | Existing overview/preview and guide content placed in the shared content region; preserve behavior and truthful availability. |

Remove demo metrics/charts/data.json, selection checkboxes, drag handles, row editing/duplicate/delete, reviewer fields, mock tabs/counts, fake user and unused chart/DnD dependencies. No API exists for those table actions; don't fabricate one in a UI task. Never fetch every Project workspace/preview to fill invented status columns.

Use shadcn's semantic Table directly for these fixed read-only columns. The demo's headless-table state engine is not needed to reproduce its UI. Do not install TanStack Table solely for client-side sorting/pagination over a partial server result; add it only for a real supported feature later. Do not invent a generic table engine instead. Different source/package versions may target different TanStack Table major APIs; never mix v8 examples with v9 APIs.

## Source acquisition and authorized styling

```bash
cd apps/control-panel
pnpm dlx shadcn@latest add dashboard-01 --dry-run
pnpm dlx shadcn@latest add dashboard-01 --view
```

Verify current CLI options. Acquire official resolved source or stage it outside the app using matching preset/base/config. Whole-block installation is optional; copying a screenshot is not source integration. Do not run init/apply, overwrite existing forms, import a Next.js page tree, keep a second manifest, or install demo-only dependencies just to obtain source. Missing primitives still come from the CLI. Record provenance once; discard staging files and retain applicable upstream notices.

The user's request authorizes this block's retained composition and the explicit adaptations above. Source layout classes/sidebar dimensions and required column layout are scoped approved adaptations, not permission for unrelated primitive/theme restyling. Preserve installed Vega and approved branding; don't add gradients to table/sidebar or recolor every button. Do not broadly disable conformance checks. Login/signup and their existing capability limitations remain outside this task.

## Architecture and state

```text
existing App QueryClient / Router / final boundary
→ pathless _dashboard route: composition + non-sensitive sidebar-open boolean
  → SessionView: current identity/trust/account lifetime
    → app/DashboardLayout
      → shared shell presenters + route outlet
        → feature page/query → feature API → common client → BFF → Platform
```

Shared shell/UI receives navigation/header/account slots, never feature imports or identity/Project fetches. Routes stay thin; Query keys/options, browser config, safe errors and contracts keep their owners. No second QueryClient/router/current-Project store or duplicated server state in Zustand.

Group private routes without changing URLs or placing signup behind the guard. Preserve native login/logout, origin/CSRF, HttpOnly cookies and account-transition cancellation/fencing. Keep the current identity-refresh suspension policy; only sidebar-open state lives above it so a safe suspension doesn't erase layout preference. No private data outside the guard.

URL state remains q/archived, default include-archived=true. Text changes replace the current history entry; explicit filters remain navigable. Preserve shared input validation, key normalization, AbortSignal and focus/reconnect/manual refresh. No additional polling/debounce knobs. Keep server cursor order and existing deduplication. No local global sorting, guessed page counts, archive-only filtering of a partial result, or fetch-all workaround. Preview stays explicit on the existing selected Project page.

## State matrix

| State | Presentation |
| --- | --- |
| Initial read | Safe auth loading or table-sized Project loading, never fake empty. |
| Loaded/background refresh | Retain same-scope rows, restrained refresh indication. |
| Successful unfiltered include-archived empty | Existing GettingStarted welcome, no blank table. |
| Search-empty / active-only empty | Distinct messages with clear-search/include-archived actions. |
| Initial failure | Existing safe ReadError/retry, not onboarding. |
| Next-page/refresh failure with rows | Keep rows; show error near footer; retry the failing operation/cursor. |
| Expired/changed account | Existing suspension and private teardown; no old-account rows/actions. |
| Detail | Existing Project/development/preview; production remains explicitly unavailable. |
| Child render failure | Recover within content where possible, preserving navigation; root/session failure retains independent fallback. |

## Resulting owners

```text
src/app/dashboard-layout.tsx                   route-aware navigation/header/account composition
src/routes/_dashboard.tsx                     persistent authenticated layout
src/routes/_dashboard.index.tsx               URL /, validated filters
src/routes/_dashboard.getting-started.tsx      URL /getting-started
src/routes/_dashboard.projects.$projectId.tsx  existing Project URL
src/components/shell/dashboard-shell.tsx      provider/inset/content geometry
src/components/shell/app-sidebar.tsx          brand and navigation/account slots
src/components/shell/site-header.tsx          block header
src/components/shell/page.tsx                 public/system fallback only
src/features/auth/components/session-view.tsx security gate, not dashboard layout
src/features/projects/components/projects-page.tsx    query/state composition
src/features/projects/components/projects-toolbar.tsx controlled filter UI
src/features/projects/components/projects-table.tsx   ProjectSummary rows/date cell
src/features/projects/components/projects-footer.tsx  loaded count/cursor action
```

Keep api/queries, ReadError, ProjectSelection/PreviewOpen, guide content and Query isolation in place. No empty hooks/store/config packages or blanket barrel exports. Regenerate routeTree with its plugin.

## Acceptance evidence

Use existing app/projects/overview tests plus real local browser→BFF→Platform→Auth/database evidence. Cover stable shell/navigation, mobile focus, account changes/late responses, search/cursors/empty/error states and unchanged preview. Inspect real test commands before running; `pnpm test:dashboard:local` is the current local smoke entry point. Mocks prove failure UX, not backend compatibility.

Review desktop/mobile against official source with matching Vega styling, using private screenshots rather than a new visual framework. Verify actual built Worker CSP/fonts/portals/layout variables. No blanket CSP relaxation, new Sentry stack, arbitrary coverage target or test of pristine third-party internals. Run affected checks then `corepack pnpm check`; explicit cloud evidence is separate and blocked suites are not passes.

Done means both children pass their delta-specific proof. Do not amend completed task records or claim historical tests prove the new UI. Preserve existing blocked-gate notes and in-flight launch work. Final launch-onboarding presentation must consume this shell; then resume development-only Task 35 before production.

Sources: [official block](https://ui.shadcn.com/blocks#dashboard-01), [Base source](https://github.com/shadcn-ui/ui/tree/main/apps/v4/registry/bases/base/blocks/dashboard-01), [CLI](https://ui.shadcn.com/docs/cli), [Base Sidebar](https://ui.shadcn.com/docs/components/base/sidebar), [pathless routing](https://tanstack.com/router/latest/docs/routing/routing-concepts). These support the plan, not a claim of implementation.
