# Task 257 — Phase K Project Workspace UX Coherence and Acceptance

**Status:** Complete — 2026-10-06, including the human-requested appearance selector and dashboard deployment.
**Priority:** P0
**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)
**Depends on:** [256 — Control Panel Deployment Controls and Live Release UX](256-control-panel-deployment-controls-live-release-ux.md).

## Task-size gate — must pass before implementation

~~~text
[x] one outcome:
    make the completed Overview / Deployments workspace
    visually coherent, responsive, accessible, and beta-ready
[x] presentation/accessibility only unless a concrete defect requires a narrow fix
[x] no new backend/product semantics
[x] <=3 milestones
[x] one real-browser acceptance model
~~~

---

# Engineering-quality gate

## A. Current authoritative path

This task starts after completed Tasks 102 and 256 (live refresh scope). Task 103 is superseded; lifecycle/settings UI is excluded. Task-256 retry/cancel controls were deferred by the user on 2026-10-06 and are not required or authorized here.

Expected Project workspace:

~~~text
Project header / stable route identity
→ Overview
→ Deployments
→ Deployment detail

Overview
→ Project lifecycle summary
→ Development
→ compact current/latest Production summary

Deployments
→ current/desired/history
→ deployment detail + fixed steps
→ Task-256 live release refresh; controls remain deferred

~~~

This task reviews the landed implementation; it does not invent missing product features.

## B. Design direction

Preserve the selected shadcn Vega / dashboard-01 shell, current brand treatment, Task-249 semantic statuses, Inter typography, spacing/radius system, and white-content / grey-sidebar direction.

Aim for:

~~~text
quiet professional hierarchy
few competing bordered surfaces
clear Project identity and subsection navigation
strong current-vs-in-progress distinction
dense data only where useful
good whitespace around decisions/actions
consistent loading/empty/error states
responsive layout without a second mobile UI
existing actions easy to find but not over-prominent
~~~

Do not copy another product visually. Use external products only as information-architecture references. Vercel separates Project Overview from Deployments, and Render's current Deploys view separates live deploy/history/rollout state.

References:
- https://vercel.com/docs/deployments/overview
- https://vercel.com/docs/projects
- https://render.com/changelog
- https://ui.shadcn.com/blocks?category=dashboard

## C. UX invariants

~~~text
- Project identity/header is stable across sub-routes
- breadcrumb and subsection navigation do not duplicate the same back affordance
- Overview answers: what is running, can I preview, what needs attention?
- Deployments answers: what is releasing, what happened, what needs attention?
- current production is visually stronger than latest history
- loading skeletons never imply success/state
- empty/search-empty/error/unknown states remain distinct
- semantic status always has visible text
- route changes preserve logical focus behavior
- mobile keeps actions reachable without page overflow
- long Project names/slugs/statuses wrap safely
- raw internal/provider data never leaks in errors
~~~

## D. Frontend ownership

Follow docs/control-panel-frontend.md:

~~~text
Router owns subsection URLs
Query owns server state
No new forms or dialogs are required
shared UI owns repeated visual treatment
features own product meaning
~~~

Use existing shadcn primitives/variants first. No design-system replacement.

---

# Goal

Ship one polished, coherent Project workspace across Overview and Deployments that feels intentional on desktop and mobile while preserving all server-truth and safety semantics from the Phase-K feature tasks.

## Why now

Functional slices can accumulate locally reasonable but inconsistent layouts. This final task exists because the human requires the control panel to look good and be easy to understand, not merely expose the correct endpoints.

## Required context

Read:

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
tasks/33-control-panel-mvp.md
tasks/102-control-panel-deployments.md
tasks/256-control-panel-deployment-controls-live-release-ux.md
tasks/170-dashboard-01-authenticated-shell.md
tasks/186-dashboard-ux-coherence-polish.md
tasks/249-semantic-status-system.md
current Project routes/components after Tasks 102/256
~~~

## Locked decisions

~~~text
- no backend/public contract changes for visual polish
- Project subsections are Overview / Deployments only
- no manual Deploy
- no raw logs/provider console
- no new design system
- no brand-gradient/status redesign
- no duplicate mobile renderer
- no animation library; CSS transitions only if useful
- no fake metrics/charts/activity data
- no unsupported totals/filters/actions
~~~

## Scope

Expected:

~~~text
Project detail shell/layout
Overview/Deployments hierarchy and spacing
responsive visibility/column decisions
representative loading/empty/error/action compositions
focused accessibility/visual-behavior corrections
real local/deployed browser acceptance fixture
~~~

May change one canonical UI variant/token only if repeated presentation proves a real owner is needed.

Do not change backend deployment/lifecycle semantics, public contracts, auth topology, preview security, production routing, or provider infrastructure.

# Engineering proof obligations

Review/prove:

~~~text
DESKTOP 1280–1440
- Project header/subnav read as one workspace
- Overview has clear Development + Production hierarchy
- Deployments avoids nested-card clutter

MOBILE 375px
- no page-level horizontal overflow
- subsection navigation remains reachable
- primary actions fit/wrap
- tables keep essential identity/status/date
- existing controls fit viewport
- long Unicode Project names remain readable

KEYBOARD / ACCESSIBILITY
- logical heading hierarchy
- named navigation regions
- active subsection indicated beyond color
- visible focus
- interactive controls preserve logical focus
- mutation errors announced without focus theft
- status meaning survives without color

STATE QUALITY
- initial loading
- current production + desired release
- failed next release with prior current live
- reconciling/unknown
- no deployment yet
- representative Project state
- expired session
~~~

## Implementation playbook

### Milestone 1 — visual hierarchy audit
Review all three routes together and remove redundant navigation, inconsistent widths, duplicated card treatments, awkward action placement and inconsistent status spacing.

### Milestone 2 — responsive/accessibility corrections
Fix focus/order/labels/reflow/long-text issues and representative light/dark semantic-status presentation without changing product state.

### Milestone 3 — real browser acceptance
Run the real dashboard with owned backend fixtures. Private screenshots may support visual review, but correctness must be asserted through DOM/network/state evidence.

# Tests / verification

Use focused Testing Library only for objective behavior introduced by this task. Do not duplicate every feature test.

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

If the Phase-K code is already deployed to development, run the existing deployed dashboard smoke against the changed Project workspace. Do not deploy solely for cosmetic evidence unless current queue instructions authorize it.

# Acceptance criteria

- [x] Overview / Deployments share one coherent Project workspace shell;
- [x] current/live production is immediately distinguishable from desired/in-progress/history;
- [x] desktop and 375px layouts are clean with no duplicate mobile implementation or page overflow;
- [x] loading/empty/error/reconciling states are visually truthful and consistent;
- [x] keyboard/focus/heading/navigation/dialog behavior is accessible;
- [x] no unsupported controls, fake metrics, raw internals or manual Deploy appear;
- [x] private visual review plus real-browser/full deterministic gates pass.

# Stop condition

Stop when Phase K looks and behaves like one intentional product surface. Do not continue into analytics, logs, team management, billing, custom domains, or observability.

# Non-goals

~~~text
No analytics dashboard
No provider logs console
No embedded IDE/chat
No lifecycle/settings expansion
No custom domains
No design-system replacement
~~~

# Completion report

Append:

~~~text
Implemented:
Visual audit:
- hierarchy:
- responsive:
- repeated component ownership:
Accessibility:
- keyboard/focus:
- headings/nav:
- existing controls/status:
Browser evidence:
- desktop:
- mobile:
- key product states:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~


## Implementation and acceptance — 2026-10-06

Implemented:
- Preserved the shared Project identity/header, Overview/Deployments routes and
  Vega dashboard-01 shell. Active section links now have a visible underline,
  stronger text and `aria-current`; long names/slugs wrap within their container.
- Current production has the strongest summary heading and Live badge, with a
  proper isolated Open production link/button. Desired/latest remain subordinate.
- One three-column history table groups identity and release role, then status
  and date. Full IDs/dates wrap so all essential columns fit narrow viewports.
  The labelled keyboard-scrollable container remains available as a fallback.
- Detail separates release metadata from the fixed six-step list with quiet
  dividers rather than another bordered card.

Visual audit:
- Hierarchy: reviewed Overview, history and detail together; current production
  remains distinct through running, failed and reconciling next releases.
- Responsive: actual Chromium at 1280×720, 375×812, 320×812 and 640×360
  zoom-equivalent reflow; long Unicode/emoji Project names retain readable full
  text and all three history columns fit without page-level overflow.
- Repeated ownership: existing feature components, Button, Table and StatusBadge;
  no new primitive, token, mobile renderer, theme or product-state abstraction.

Accessibility:
- Existing pathname-driven main focus and keyboard navigation are preserved;
  subsection navigation, history links, deep links/reload/back/forward, and
  labelled table-region keyboard focus passed. Refresh keeps existing semantics.
- One main landmark and one Project h1 across the routes; ordered h2/h3 sections
  and visible status labels. Active subsection has a non-colour underline cue.
- Light/dark 375px workspace proof includes actual dark setup after document
  reloads; existing semantic-token measurements meet text contrast 4.5:1 and
  border/fill 3:1. No comprehensive WCAG/native-mobile claim is made.

Browser evidence:
- Extended the existing real dashboard/BFF/Platform/Auth/PostgreSQL journey with
  owned metadata fixtures, long Project identity, headings/navigation/focus,
  table fit and reconciling/current preservation. Existing auth/session expiry,
  account isolation, loading/error/empty, preview and status proofs remain intact.
- Release fixtures create no provider resources or effects; original Project
  name/pointers and exact fixture rows are cleaned in finally before account
  cleanup. Local services were stopped before the repository gate.
- Private screenshots in `/tmp/vibeeasy-257-{overview,history,detail}-*.png`
  were inspected; assertions use DOM/state/real network evidence, not snapshots.
- First browser run caught the CSS selector not matching `aria-current="page"`;
  corrected it. Visual review then removed inherited side/top tab borders and
  corrected dark-theme setup after reloads. Final unchanged-deadline smoke passed;
  no retry, timeout, provider or test-scheduling policy was weakened.

Tests:
- Dashboard typecheck, 111 tests and production build: passed (existing bundle
  size warning remains).
- Architecture and docs checks: passed.
- `DATABASE_URL=<canonical local database> corepack pnpm test:dashboard:local`:
  final run passed, with owned fixture cleanup.
- `corepack pnpm check`: 26/26 tasks, 1,552 tests, production builds/typechecks,
  PostgreSQL/workerd, live-D1 and static gates passed.
- `git diff --check`: passed.

Research:
- Reviewed current [WCAG reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html),
  [focus order](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) and
  [shadcn dashboard blocks](https://ui.shadcn.com/blocks?category=dashboard),
  plus installed Button/Table source. No dependency/provider API changed.
- Deployment uses the dashboard-local pinned Wrangler 4.136.2 (root validation uses 4.147.0) and the existing generated-config/build
  sequence. Checked current [Workers commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/)
  and [Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/) docs;
  no framework migration or new deployment infrastructure is introduced.

Engineering ownership: validated scoped Query/Router → existing feature presenters;
PostgreSQL/public schemas retain state authority. No mutation, concurrency/retry,
unknown-outcome, auth, preview, polling or provider semantics changed. IDs/names are
untrusted text; no new output allocations or credentials enter the UI.

Docs impact: updated frontend presentation/ownership and browser-proof descriptions
in `docs/control-panel-frontend.md` and `docs/testing.md`. Reconciled committed merge
markers and stale Task-103 next-task/Settings claims in active queue/parent/successor
context; preserved completed feature evidence and the explicit controls deferral.

Deviations: Task 103 is superseded, despite stale task prerequisites. No forms,
dialogs or lifecycle actions were needed or authorized. The human subsequently
requested dashboard deployment; its exact rollout evidence is appended below.

Follow-ups intentionally not done: deployment controls, lifecycle/settings, analytics,
logs, teams, billing, domains, provider changes or observability. Phase K and parent
33 are complete for the approved observation scope; Task 104 in Phase L follows.


## Appearance follow-up and dashboard deployment — 2026-10-06

The human requested visible Light, Dark and System choices after the presentation
work. The sidebar account footer now exposes an Appearance fieldset on desktop
and mobile. System is the default; the existing pinned next-themes 0.4.6 provider
owns local persistence, system changes and cross-tab synchronization. Selection
uses the existing Button primitive, preserves keyboard focus and exposes pressed
state. This is browser appearance preference, not Project lifecycle/settings or
new backend state.

Reviewed the official next-themes README and pinned source. Its CSR effects own
application of the theme; its SSR bootstrap script is inert for this CSR dashboard
under the existing self-only CSP. CSS owns color-scheme. No CSP relaxation or
parallel theme store was added.

Focused validation passed: 112 dashboard tests, dashboard typecheck/build,
architecture/docs checks and the real local dashboard journey. The shared local
and hosted browser proof covers all three choices, reload persistence, live OS
changes, explicit preference override, cross-tab updates, keyboard focus and
375px mobile drawer behavior. The hosted cloud dashboard smoke passed (1 test),
including existing authentication/session trust checks. The earlier full gate
passed 26 tasks and 1,552 tests before this follow-up; at the human's explicit
request it was not repeated for the selector change.

Only dash-dev was deployed at https://dash.vibeeasy.dev. The final dashboard
version is `75300349-da8b-40cd-83f7-128f4d55c001`, superseding the initial
presentation rollout `ba1dba37-d8ce-435e-8046-1887e154c525`. Platform code was
unchanged and needed no deployment. Hosted entry/assets were checked against the
built dashboard; focused hosted browser acceptance passed after the final rollout.
