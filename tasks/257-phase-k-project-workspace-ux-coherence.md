# Task 257 — Phase K Project Workspace UX Coherence and Acceptance

**Status:** Queued — final Phase-K control-panel slice.
**Priority:** P0
**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)
**Depends on:** [103 — Control Panel Project Settings and Recovery UX](103-control-panel-lifecycle-and-recovery.md).

## Task-size gate — must pass before implementation

~~~text
[x] one outcome:
    make the completed Overview / Deployments / Settings workspace
    visually coherent, responsive, accessible, and beta-ready
[x] presentation/accessibility only unless a concrete defect requires a narrow fix
[x] no new backend/product semantics
[x] <=3 milestones
[x] one real-browser acceptance model
~~~

---

# Engineering-quality gate

## A. Current authoritative path

This task starts only after Tasks 102, 256 (live refresh scope) and 103 are implemented. Task-256 retry/cancel controls were deferred by the user on 2026-10-06 and are not required or authorized here.

Expected Project workspace:

~~~text
Project header / stable route identity
→ Overview
→ Deployments
→ Settings

Overview
→ Project lifecycle summary
→ Development
→ compact current/latest Production summary

Deployments
→ current/desired/history
→ deployment detail + fixed steps
→ Task-256 live release refresh; controls remain deferred

Settings
→ rename
→ archive/reopen
→ safe recovery guidance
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
lifecycle actions easy to find but not over-prominent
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
- Deployments answers: what is releasing, what happened, can I safely intervene?
- Settings answers: how do I rename/archive/reopen this Project?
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
TanStack Form owns rename input
React local state owns dialogs only
shared UI owns repeated visual treatment
features own product meaning
~~~

Use existing shadcn primitives/variants first. No design-system replacement.

---

# Goal

Ship one polished, coherent Project workspace across Overview, Deployments and Settings that feels intentional on desktop and mobile while preserving all server-truth and safety semantics from the Phase-K feature tasks.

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
tasks/103-control-panel-lifecycle-and-recovery.md
tasks/170-dashboard-01-authenticated-shell.md
tasks/186-dashboard-ux-coherence-polish.md
tasks/249-semantic-status-system.md
current Project routes/components after 102/103/256
~~~

## Locked decisions

~~~text
- no backend/public contract changes for visual polish
- Project subsections are Overview / Deployments / Settings only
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
Overview/Deployments/Settings hierarchy and spacing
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
- Settings lifecycle actions are clear but restrained

MOBILE 375px
- no page-level horizontal overflow
- subsection navigation remains reachable
- primary actions fit/wrap
- tables keep essential identity/status/date
- dialogs/forms fit viewport
- long Unicode Project names remain readable

KEYBOARD / ACCESSIBILITY
- logical heading hierarchy
- named navigation regions
- active subsection indicated beyond color
- visible focus
- dialogs restore focus
- mutation errors announced without focus theft
- status meaning survives without color

STATE QUALITY
- initial loading
- current production + desired release
- failed next release with prior current live
- reconciling/unknown
- no deployment yet
- archived Project
- settings validation/conflict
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

- [ ] Overview / Deployments / Settings share one coherent Project workspace shell;
- [ ] current/live production is immediately distinguishable from desired/in-progress/history;
- [ ] desktop and 375px layouts are clean with no duplicate mobile implementation or page overflow;
- [ ] loading/empty/error/reconciling/archived states are visually truthful and consistent;
- [ ] keyboard/focus/heading/navigation/dialog behavior is accessible;
- [ ] no unsupported controls, fake metrics, raw internals or manual Deploy appear;
- [ ] private visual review plus real-browser/full deterministic gates pass.

# Stop condition

Stop when Phase K looks and behaves like one intentional product surface. Do not continue into analytics, logs, team management, billing, custom domains, or observability.

# Non-goals

~~~text
No analytics dashboard
No provider logs console
No embedded IDE/chat
No billing/team administration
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
- dialogs/forms/status:
Browser evidence:
- desktop:
- mobile:
- key product states:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~
