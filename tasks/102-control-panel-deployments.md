# Task 102 — Control Panel Production Overview and Deployment History

**Status:** Complete — 2026-10-06.

> Subsequent scope decision: Task 103 is superseded. Phase K continues through
> Task 256 live refresh and Task 257 presentation acceptance, with Overview and
> Deployments only. Historical Settings/control proposals below are not authorized.

**Priority:** P0

**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)

**Depends on:** [98 — Automatic Production Release Cloud Acceptance](98-production-deployment-cloud-acceptance.md), [96 — Production Deployment Observation Surface](96-production-deployment-public-surface.md), [101 — Control Panel Project Overview and Live Preview](101-control-panel-project-overview-and-preview.md), and [249 — Shared Semantic Status System](249-semantic-status-system.md).

**Successor:** [256 — Control Panel Deployment Controls and Live Release UX](256-control-panel-deployment-controls-live-release-ux.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    give each Project a clean Overview + Deployments information architecture
    and render read-only production/deployment truth from Task 96

[x] no production mutation/control in this task
[x] one read-state / pagination / route-state failure model
[x] <=3 milestones
[x] one reviewable frontend slice
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current Project detail is one narrow vertical page:

~~~text
/projects/:projectId
→ Project identity
→ Development card + Preview
→ plain Production placeholder
~~~

Task 96 now owns real production/deployment observation:

~~~text
GET production summary
GET deployment history
GET deployment detail
→ canonical @vibeeasy/contracts schemas
→ DeploymentService/PostgreSQL truth
~~~

Target control-panel structure:

~~~text
Project workspace shell
├── Overview      /projects/:projectId
│   ├── Project identity/lifecycle
│   ├── Development + Preview
│   └── compact Production summary
│
└── Deployments   /projects/:projectId/deployments
    ├── current/desired/latest summary
    ├── bounded deployment history
    └── deployment detail route:
        /projects/:projectId/deployments/:deploymentId
        → fixed six-step timeline
~~~

Task 103 later extends the same shell with Settings. Do not add a broken/disabled Settings tab in this task.

Route/subsection state belongs to TanStack Router URLs, not component-local Tabs state.

## B. Known-good repository pattern

Reuse:

~~~text
current DashboardLayout / dashboard-01 shell
ProjectSelection authorization/query path
Task-171 table composition
Task-249 StatusBadge
Task-96 contracts and keyset history
account-scoped Query keys/options
ReadError and safe error mapping
Vega/shadcn Table, Badge/StatusBadge, Button, Skeleton
~~~

Do not create a second product-state cache, view-model framework, generic timeline engine, or client-side deployment model.

## C. State, race, pagination and route model

### Overview reads

~~~text
Project query
Workspace query
Production summary query
→ independently truthful loading/error states
→ one failing section does not fabricate another section's state
~~~

Current production comes only from Task-96 `current`. Desired/latest comes from the corresponding server fields. Never infer current from history ordering.

### Deployment history

~~~text
Project deployment list
→ bounded server cursor
→ first-seen server order
→ Load more / cursor continuation
→ no browser-side "fetch all"
→ no fake total/page count
~~~

A later-page failure preserves already loaded rows and offers one continuation retry.

### Deployment detail

~~~text
URL deploymentId
→ Task-96 inspect
→ verify deployment belongs to selected Project through canonical server response
→ render fixed known steps
~~~

Do not derive detail from a history-row cache alone.

### Navigation/account races

~~~text
Project A request in flight
→ navigate to Project B / logout / account replacement
→ AbortSignal + scoped Query keys
→ A cannot paint into B
~~~

Back/forward/deep links must work for Overview, Deployments and deployment detail.

## D. Trust and data boundary

Render only public VibeEasy fields.

Never render:

~~~text
Workflow IDs
WfP script names
D1 provider IDs
source-backup/checkpoint internal IDs
raw provider errors
customer SQL/source
raw build logs
KV routing internals
~~~

Production URLs are public product fields and may be linked/opened only when the public resource says a current deployment exists.

## E. External UX references

Before coding, re-check current product information architecture only; do not copy styles.

Useful current references:

~~~text
Vercel
→ Project Overview is distinct from Deployments/history

Render
→ deploy history / live rollout state lives on a dedicated Deploys surface

shadcn dashboard blocks
→ dense tables and quiet section hierarchy within one dashboard shell
~~~

References:
- https://vercel.com/docs/projects
- https://vercel.com/docs/deployments/overview
- https://render.com/changelog
- https://ui.shadcn.com/blocks?category=dashboard

Implementation consequence: keep Overview concise; move history/step detail to Deployments instead of growing one long Project card stack.

## F. Frontend ownership

~~~text
subsection/deployment-detail URL → TanStack Router
server state → TanStack Query
history cursor → infiniteQueryOptions/pageParam
semantic status → Task-249 StatusBadge
local disclosure only → React state
~~~

Use Links styled with the current shadcn/navigation treatment for subsection navigation. Do not use a controlled Tabs component as a hidden router.

---

# Prohibited shortcuts

Do not:

~~~text
add Deploy/retry/cancel controls
poll in this task
infer current from newest deployment
copy Query data into Zustand
keep the whole experience in one giant Project component
use client-side page counts/totals
fetch all history to sort/filter locally
show provider/internal IDs
make table rows clickable without accessible links
create separate desktop/mobile renderers
add fake metrics/charts/activity
prefetch preview capability
~~~

---

## Goal

Give a human a clean Project workspace where Overview explains current development/production state and Deployments provides truthful bounded release history and step detail.

## Why now

Task 101 intentionally left production unavailable until public deployment resources existed. Task 98 has proven the complete production path. Phase K can now replace that placeholder with real production truth.

The current `max-w-3xl` single-column Project page is appropriate for Development only, but it is not a good long-term container for current production, history, six deployment steps, lifecycle controls and recovery. This task establishes the stable Project information architecture before controls and Settings are added.

## Required context

Read:

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
tasks/33-control-panel-mvp.md
tasks/96-production-deployment-public-surface.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/101-control-panel-project-overview-and-preview.md
tasks/171-dashboard-01-projects-table.md
tasks/186-dashboard-ux-coherence-polish.md
tasks/249-semantic-status-system.md
apps/control-panel/src/routes/_dashboard.projects.$projectId.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/**
apps/control-panel/src/lib/query/keys.ts
~~~

Refresh all paths from current main. Task 98 is complete; consume its landed public behavior, do not edit/redefine it from this task.

## Locked decisions / invariants

~~~text
- Project detail gains URL-owned Overview and Deployments subsections
- /projects/:projectId remains Overview
- deployment history is not embedded wholesale into Overview
- Overview shows compact current production + desired/latest attention state
- Deployments owns history and fixed-step detail
- no manual Deploy action
- no retry/cancel controls yet; Task 256 owns them
- current/live comes only from Task-96 current field
- failed/superseded desired release never hides prior current production
- no provider/Workflow/source internals
- bounded cursor history only
- no polling in Task 102
- existing preview security and warm-only behavior remain unchanged
~~~

## Implementation decisions still open

~~~text
- exact Project workspace header composition
- exact line-tab/link visual treatment within current Vega design
- whether deployment detail is nested below history or a sibling route, provided URL/deep-link semantics remain clear
- exact desktop column split for compact Overview Development/Production sections
- exact history columns, limited to fields actually present in Task-96 contracts
~~~

## Scope

### Expected to change

~~~text
Project detail route composition / nested routes
Project workspace header + subsection navigation
compact Production summary on Overview
deployment feature api.ts / queries.ts
deployment history presenter
deployment detail + six-step presenter
focused UI tests
real local browser journey
~~~

### May change if required

~~~text
small Project page width/layout wrappers
shared date/status presenter already used by Projects
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
Task-96/98 backend semantics
deployment retry/cancel
workspace.checkpoint trigger semantics
preview token/bootstrap logic
Project lifecycle mutations
provider diagnostics/log APIs
~~~

# Engineering proof obligations

Prove:

~~~text
no production
→ Overview neutral state
→ Deployments useful empty state, not error

current A + desired B running
→ Overview: A clearly live, B releasing/attention
→ Deployments: both represented truthfully

B fails
→ A remains visually current
→ B failed in history/detail

B superseded by C
→ B superseded
→ C desired/latest

deployment detail
→ fixed step order
→ safe semantic statuses
→ no provider/internal fields

history load-more failure
→ loaded rows remain
→ one continuation retry

deep link / deployment detail refresh
→ selected Project context preserved

back/forward
→ Project subsection/history navigation works

account/Project switch
→ stale data cannot cross scope
~~~

## Implementation playbook

### Milestone 1 — Project workspace shell + Overview production summary

Refactor Project detail into a wider, stable Project workspace shell. Preserve Project identity, lifecycle badge, Development and Preview behavior. Add URL-owned Overview/Deployments navigation and replace the Production placeholder with a compact Task-96 summary.

Do not duplicate the shell's global sidebar/breadcrumb or keep the old redundant All Projects button if the new breadcrumb/subnav makes it unnecessary.

### Milestone 2 — deployment history + detail

Add bounded Task-96 history and deployment detail routes. Use a restrained table/list and a fixed-step vertical timeline/list; avoid nested-card clutter.

### Milestone 3 — truthful states + browser proof

Finish loading/empty/error/history-continuation/deep-link behavior and prove the Project→Deployments→detail→back flow against the real local backend fixture at desktop and mobile widths.

# Tests / verification

Focused tests must cover:

~~~text
Overview current/desired distinction
no-production state
failed desired + prior current
supersession
bounded cursor continuation
later-page failure
deployment detail fixed steps
deep-link/back navigation
account/Project isolation
no internal fields
~~~

Run:

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

No deployment mutation or provider cloud suite in this task. Task 257 owns final combined visual/accessibility acceptance.

# Acceptance criteria

- [x] Project detail has Router-owned Overview and Deployments subsections with stable deep links/back-forward behavior;
- [x] Overview preserves Development/Preview and adds a compact truthful production summary;
- [x] current production is visually and semantically distinct from desired/latest release state;
- [x] Deployments shows bounded server history without fake totals/local sorting;
- [x] deployment detail renders fixed steps with shared semantic statuses and no internals;
- [x] failed/superseded next releases never obscure current production;
- [x] loading/empty/error/continuation/account-switch states are truthful;
- [x] no Deploy/retry/cancel action exists in this task;
- [x] focused/browser/full gates pass.

# Stop condition

Stop when production is understandable read-only from the Project workspace. Do not add deployment controls, Settings lifecycle mutations, raw logs, rollback, or provider management.

# Non-goals

~~~text
No Deploy button
No retry/cancel controls
No raw build/provider logs
No rollback UI
No provider console
No custom domains
~~~

# Completion report

Append:

~~~text
Implemented:
Information architecture:
- Project shell/routes:
- Overview:
- Deployments/detail:
Engineering evidence:
- current/desired mapping:
- cursor/detail state:
- account/navigation isolation:
Tests:
Browser evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 256 controls
- Task 103 Settings
- Task 257 final UX acceptance
~~~


## Verified completion — 2026-10-06

Implemented:
- Project workspace shell retains identity/lifecycle and adds Router-owned Overview
  and Deployments links, with the existing global breadcrumb replacing redundant
  All Projects navigation. Settings remains absent.
- Overview preserves warm-only Development/Preview and adds compact production
  current/desired/latest observations. Failed, superseded or uncertain next
  releases never replace the confirmed current presentation. Safe public HTTPS
  production navigation requires an actual current resource.
- Deployments owns cursor history with first-seen order, duplicate metadata
  convergence, loaded-row counts and one continuation retry after later-page
  failure. Detail has an independent authorized query and canonical six-step list.
- Explicit dashboard GET mappings stream Platform REST resources with no-store,
  session-only headers and cancellation. No deployment mutation is exposed.

Engineering evidence:
- Canonical contract parsing verifies requested Project/deployment identities,
  complete unique step keys and safe production navigation. Private/provider
  fields and malformed observations fail safely without entering presentation.
- Account/Project/deployment query keys and AbortSignal propagation prevent
  delayed history/detail from crossing scope. Direct cached-Project navigation
  preserves the existing Development account/Project key: pending preview tabs
  close and late capabilities are discarded.
- Tests distinguish neutral no-production from read failure, current A from
  desired B and latest C, running/failed/superseded/reconciling release states,
  fixed step ordering, page failure/retry, deep links and browser history.

Research:
- Inspected pinned TanStack Query 5.104.0 / Router 1.170.41 and existing types/options,
  Cloudflare Worker types 5.20260921.1 and current dashboard configuration.
- Rechecked current official [infinite-query guidance](https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries),
  [query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation),
  [routing concepts](https://tanstack.com/router/latest/docs/framework/react/routing/routing-concepts),
  TanStack release notes and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Reviewed [Vercel deployment information architecture](https://vercel.com/docs/deployments),
  [Render changes](https://render.com/changelog) and [shadcn dashboard blocks](https://ui.shadcn.com/blocks?category=dashboard)
  as information-architecture references only. No dependency or design-system upgrade.

Browser evidence:
- Real local Chromium/Auth/Platform/PostgreSQL journey passed at desktop and mobile
  widths, including current A with running then failed B, 21-release real server
  cursor continuation, six fixed steps, independent detail reload, back/forward,
  Project context, safe production link attributes and absence of provider fields
  and release controls. Existing light/dark status/contrast/reflow/auth/onboarding
  proof also passed. Viewport emulation is not physical-mobile compatibility.
- PostgreSQL metadata fixtures create no source archives, Workflow, build runtime
  or provider resources. Exact fixture IDs/pointers are cleaned up before the
  existing owned Project/account teardown. Screenshots were reviewed locally at
  `/tmp/vibeeasy-102-{overview,history,detail}-{1280,375}.png`.
- Initial browser failure was the new helper disturbing the existing history
  stack before the old Projects-back assertion. Moved the helper after that proof;
  the full unchanged assertion then passed. No timeout, sleep or retry policy changed.
- Local PostgreSQL initially had only the baseline. Bulk committed migration
  application failed on PostgreSQL's same-transaction new-enum-value restriction.
  Applied the unchanged additive migrations one per committed transaction through
  the same Drizzle migrator; all eleven journal entries are current. No reset,
  schema/code change, hosted database operation or deployment occurred.

Tests:
- Control-panel typecheck, 104 focused tests, build, tooling typecheck,
  architecture/docs/lint and whitespace checks passed.
- The first repository gate passed 26/26 tasks and 1,544 tests. The final preview
  key/regression was added afterward; final repository validation is recorded below.
- Full browser evidence: `/tmp/vibeeasy-102-browser-final.log`.
- No provider/cloud suite: this is the read-only frontend task, with actual local
  service/database proof. No deployment.

Docs impact: updated `docs/control-panel-frontend.md` for route/read/pagination and
trust ownership, and `docs/testing.md` for focused vs real local fixture proof.

Deviations: deployment detail is a sibling child of the Project shell through
TanStack's non-nested file suffix, so a deep link does not fetch history first;
this is an explicitly open implementation decision. Local migration preparation
preserved data and used only committed migrations.

Follow-ups intentionally not done:
- Task 256 controls/adaptive live release observation.
- Task 103 Settings/lifecycle actions.
- Task 257 combined final UX acceptance.

Final deterministic gate: `corepack pnpm check` passed 26/26 tasks and 1,545 tests,
including all 104 dashboard tests and the preview key regression. Production builds,
TypeScript, real PostgreSQL/workerd, live-D1 and architecture/lint/docs/config/Sandbox
checks passed. Evidence: `/tmp/vibeeasy-102-check-final.log`.
`git diff --check` passed. Owned local dashboard/Auth/Platform services stopped;
local PostgreSQL remains running under the normal developer lifecycle.
