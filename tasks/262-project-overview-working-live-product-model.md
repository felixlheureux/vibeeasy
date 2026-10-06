# Task 262 — Project Overview Working/Live Product Model

**Status:** Complete — 2026-10-06; deterministic and local Chromium acceptance passed without deployment.

**Priority:** P0

**Depends on:** [261 — Secure Embedded Working-App Viewer](261-secure-embedded-working-app-viewer.md), completed production observation Task 102, and completed Phase-K coherence Task 257.

**Successor:** [263 — Working-App Startup and Automatic Recovery UX](263-working-app-startup-and-recovery-ux.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    redesign Project Overview around one non-technical "Your app" model
    with a private Working version and a public Live version
[x] frontend information architecture/presentation only
[x] one Router-owned Working/Live view state
[x] one embedded working viewer from Task 261
[x] one existing production summary/public URL
[x] <=3 milestones
[x] no backend deployment/runtime redesign
~~~

Mandatory split if implementation starts changing deployment semantics, preview security, automatic readiness polling, production routing, or custom domains.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative Project Overview

Current Project Overview is a two-column Development + Production page beneath the existing Overview / Deployments navigation.

The Development surface currently exposes Ready/Asleep/Stopped and Open Preview. The Production surface exposes Current production, Desired release, Latest release and Open production.

Those terms remain useful internally and on the advanced Deployments screen, but they are the wrong primary mental model for non-technical users.

## B. Product model — locked

~~~text
Your app

Working · Private
= the version being built right now
= available only while development is running
= updated by the connected assistant
= not a stable/shareable URL

Live · Public
= the confirmed published version
= stable/public URL
= safe surface to open/copy/share
~~~

Do not ask the Project Overview user to understand preview, development environment, production environment, deployment routing, checkpoint, Sandbox or HMR.

Those terms may remain in advanced technical documentation and the Deployments subsection where genuinely useful.

## C. Information architecture

Target:

~~~text
Project identity / Project navigation

Your app
[ Working · Private ] [ Live · Public ]

selected app surface:
Working → Task-261 embedded WorkingAppViewer
Live    → public-state presentation
~~~

Working/Live selection is meaningful browser state and must use TanStack Router URL/search state, not component-local Tabs state.

Preferred shape:

~~~text
/projects/:projectId?app=working
/projects/:projectId?app=live
~~~

Default to Working. Do not auto-switch because server state changes.

## D. Working view

Working uses the embedded viewer from Task 261.

Show:

~~~text
Working
Private
<embedded app canvas>
Changes appear here while your assistant works.
~~~

Do not show the raw preview URL, Copy link, Share link, Production, Development or Open Preview.

A secondary Open full size action is allowed only if it opens a dashboard-owned route:

~~~text
/projects/:projectId/app
~~~

That route remains authenticated, shows Project identity plus Working · Private, hosts the same viewer, and never displays/copies the raw preview capability.

## E. Live view

Live consumes Task-96/102 production truth.

No current release:

~~~text
Live
Not published yet
Your working app is private. When a release is ready, your live app will appear here.
~~~

Current release:

~~~text
Live · Public
<stable public URL>
[ Open live app ]
[ Copy live link ]
~~~

Only Live exposes copy/share affordance.

If current A is live while desired B is running, A remains the Live app and B is subordinate Updating state. If B fails, A remains Live and the failure may link to Deployments detail.

Never infer Live from latest release ordering.

## F. Deployments remains advanced history

Keep Overview / Deployments navigation.

Deployments may continue using release/deployment terminology and detailed history. Do not rebuild that screen here.

Overview should link to Deployments for detailed failures/reconciliation rather than duplicating six-step internals.

## G. Terminology

Preferred on Overview/full-size Working route:

~~~text
Your app
Working
Private
Live
Public
Updating
Open full size
Open live app
Copy live link
~~~

Avoid Preview, Development, Production, Environment, Sandbox, Checkpoint, Deployment ID, HMR and Route on the primary app surface.

Exception: top-level Deployments navigation remains.

## H. State ownership

~~~text
Working/Live selection → TanStack Router
workspace/readiness → existing scoped Query owner
production/current/desired/latest → productionQuery
iframe capability → Task-261 transient local state only
copy feedback → component-local React state
no server data in Zustand
~~~

## I. Accessibility / responsive model

Selector has visible labels, selected state beyond color, keyboard access and back/forward semantics.

Desktop gives the viewer visual priority. Mobile keeps selector/viewer/actions within viewport, wraps Live URL safely and has no page-level horizontal overflow.

Full-size Working route keeps enough VibeEasy chrome to communicate Private status; it is not a raw iframe-only page.

## J. Research basis

Current v0 product/docs keep the working app inside the builder and make Publish the operation that creates/updates the real live URL.

References:
- https://api2.v0.dev/docs/quickstart
- https://api2.v0.dev/docs/sandbox
- https://vercel.com/academy/v0-foundations/publish-and-customize-your-domain

VibeEasy intentionally simplifies the vocabulary further to Working/Private versus Live/Public.


---

# Prohibited shortcuts

Do not:

~~~text
keep the two-card Development/Production Overview and merely rename headings
show raw preview URL anywhere
add Copy/Share to Working
make Open full size navigate to Project preview origin
store Working/Live selection only in local Tabs state
infer current Live from latest deployment
auto-switch to Live when publishing succeeds
duplicate Deployments history on Overview
add manual Publish/Deploy
add custom-domain UX
add production iframe in this task
change deployment/public contracts
~~~

---

## Goal

Redesign the Project Overview so a non-technical user sees one app with a private Working version and a public Live version, with only the Live version presented as shareable.

## Why now

Secure embedding from Task 261 fixes the browser boundary, but embedding alone does not solve the product confusion.

Today "Preview" looks like a second website and "Production" looks like infrastructure. VibeEasy should instead make the working app feel like the thing being built and the live app feel like the published/shareable state of that same app.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/control-panel-frontend.md
docs/testing.md
tasks/102-control-panel-deployments.md
tasks/257-phase-k-project-workspace-ux-coherence.md
tasks/261-secure-embedded-working-app-viewer.md
apps/control-panel/src/routes/_dashboard.projects.$projectId.tsx
apps/control-panel/src/routes/_dashboard.projects.$projectId.index.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/development.tsx
Task-261 WorkingAppViewer implementation
apps/control-panel/src/features/deployments/components/production-summary.tsx
apps/control-panel/src/features/deployments/queries.ts
~~~

## Locked decisions

~~~text
primary model = Your app
two user states = Working/Private and Live/Public
Working is default view
view selection is Router-owned
Working is embedded
Working has no raw/copy/share URL
Open full size stays inside dashboard
Live alone exposes public URL/copy/open
Deployments stays the technical history view
no manual publish/deploy action
~~~

## Scope

### Expected to change

~~~text
Project Overview route/composition
Project app-surface feature component(s)
Project sub-presentation currently named Development
production summary presentation on Overview
new dashboard-owned full-size Working route
typed Router search schema for Working/Live view
focused Project Overview tests
real desktop/mobile browser proof
~~~

### May change if required

~~~text
Project workspace shell spacing/width
small shared selector composition using existing shadcn primitives
route tree generated output through normal build
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
Task-261 iframe security
Task-258 readiness semantics
automatic startup/recovery behavior
Deployments history/detail behavior
production routing/deployment service
preview token format
custom domains
Sentry
~~~

# Engineering proof obligations

Prove:

~~~text
default Project Overview
→ Working selected
→ Private label visible
→ embedded viewer surface present
→ no preview URL/share action

Working deep link
→ refresh/back/forward preserves Working

Live deep link
→ refresh/back/forward preserves Live

no current production
→ truthful Not published yet
→ no fake/share URL

current production
→ exact canonical live URL
→ Open live app
→ Copy live link

current A + desired B running
→ A remains Live
→ subordinate Updating state for B

desired B fails
→ A remains Live
→ failed update explanation
→ optional Deployments detail link

Open full size
→ dashboard /projects/:id/app route
→ Private label
→ same working viewer
→ no raw preview URL in browser/product UI

mobile 375px
→ viewer/actions fit
→ no horizontal page overflow

technical vocabulary audit
→ Preview/Development/Production absent from primary app surface
→ Deployments navigation may remain
~~~

## Implementation playbook

### Milestone 1 — Your app shell + Router state

Replace the Overview two-card composition with the Working/Live app surface and typed URL-owned selector.

### Milestone 2 — Working/full-size + Live presentation

Compose Task-261 viewer into Working, add the dashboard-owned full-size route, and convert the existing production summary into the Live product language/shareability rules.

### Milestone 3 — responsive/accessibility/browser proof

Verify current/desired/failed/no-live combinations, deep links/back-forward, copy behavior, full-size route, desktop/mobile and terminology.

# Verification ladder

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

Use real local/development browser proof for embedded Working + Live URL behavior if Task 261 has deployed-development support available.

# Acceptance criteria

- [x] Project Overview is centered on "Your app", not Development/Production cards;
- [x] Working/Private and Live/Public are clearly distinguished and Router-owned;
- [x] Working app is embedded and has no visible/copyable/shareable preview URL;
- [x] Open full size stays on an authenticated dashboard route;
- [x] Live view alone exposes the stable public URL and copy/open actions;
- [x] current Live remains authoritative while a new release updates or fails;
- [x] Deployments remains the detailed technical history surface;
- [x] desktop/mobile/accessibility/deep-link behavior passes;
- [x] no backend/deployment semantics are changed.

# Stop condition

Stop when the Project's primary human mental model is Working/Private versus Live/Public. Task 263 owns startup/recovery behavior inside the Working viewer.

# Non-goals

~~~text
No readiness polling
No custom HMR bridge
No production iframe
No manual Publish button
No custom domains
No deployment-control redesign
~~~

# Completion report

Append:

~~~text
Implemented:
Information architecture:
Working view:
Live view:
Full-size route:
Shareability rules:
Router/deep-link evidence:
Responsive/accessibility evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 263 startup/recovery
~~~


## Implementation and acceptance — 2026-10-06

Implemented: Project Overview now presents one Your app surface with Working ·
Private and Live · Public version links. The former Development presentation is
replaced by WorkingApp; the technical ProductionSummary remains on Deployments.
No backend, deployment contract, readiness semantics or preview security changed.

Information architecture: typed route-local search validation owns `app=working`
and `app=live`, with Working as the missing/invalid-value fallback. Semantic
navigation links have visible selected underlines and aria-current. Server reads
never change selection. Overview navigation ignores app search when matching its
selected state; Deployments retains its existing route/history/detail behavior.

Working view: the Task-261 viewer supplies the private canvas and explicit
open/close action. Its sandbox/referrer/permission policy, exact-host validation,
transient capability state, inspect-first error recovery and teardown stay intact.
Working exposes no URL, copy or share control and cannot wake compute. All primary
surface wording now uses Working/app language, including safe status/error text.

Live view: the existing productionQuery and validated public API remain the owners
of current/desired/latest truth. Only confirmed current plus its safe public URL
renders Open live app and Copy live link. No current means Not published yet,
even when latest succeeded or a URL is supplied. A different desired/latest
release can explain Updating or Update failed and link to advanced details;
it never establishes Live. Failed updates explicitly preserve the live app.
Copy feedback is local, announced, handles denial and resets with URL replacement.

Full-size route: `/projects/:projectId/app` inherits the existing authenticated
Project shell, identity and navigation, displays Working/Private, and mounts the
same viewer. Back to your app returns to `?app=working`; no preview capability is
promoted to the browser address bar or a user-facing link.

Shareability rules: public Live links alone are rendered/copyable; Working's signed
capability remains solely in the existing transient request/frame state.

Router/deep-link evidence: jsdom and real local Chromium prove default/explicit
Working, Live reload/back/forward, full-size reload/return, selected subsection
state, and pending capability disposal when selecting Live. Existing account,
Project, expired-session and unknown-response regressions still pass.

Responsive/accessibility evidence: the actual local dashboard/Auth/Platform/
PostgreSQL journey passed with owned fixture cleanup. Live reads preserve the exact
confirmed URL through running, failed and reconciling updates; clipboard copying
returns that exact URL. Desktop, 375px, 320px, dark mode and 640px reflow pass with
long Unicode Project identity, wrapped Live URLs, keyboard navigation, meaningful
headings/landmarks and no horizontal page overflow. Local HTTP embedding fixtures
prove private full-size content, sandbox isolation, forms and framing restrictions
at desktop/mobile sizes. Screenshots were reviewed at
`/tmp/vibeeasy-262-live-{1280,375,320,640}-light.png`,
`/tmp/vibeeasy-262-live-375-dark.png` and
`/tmp/vibeeasy-262-working-full-{1280,375}.png`.
These HTTP/DB fixtures do not claim real provider bootstrap or production traffic.

Tests: control-panel 120/120 tests, typecheck, build, architecture/docs checks and
local Chromium acceptance passed. Final gate result is recorded below. Evidence:
`/tmp/vibeeasy-262-panel-tests-second.log`,
`/tmp/vibeeasy-262-local-browser-final.log`, and
`/tmp/vibeeasy-262-starter-isolated.log`.

First-failure evidence: the first browser run expected Project-list Back navigation
without the newly added app-view history entries; the assertion now proves each
entry. The second used region for the semantic App update aside; it now uses
complementary. The third found the actual Overview search-match defect, corrected
with includeSearch=false and a regression assertion. The first repository gate
passed 25/26 tasks but starter-live-D1 contacted the owned dashboard on its fixed
5173 port and received 404 from its seed endpoint. After stopping owned services,
the unchanged isolated starter check passed. The next gate reached all tests and
builds but its root semantic-elements lint required the named canvas to use a
native section rather than div/region; that markup is corrected without changing
its accessible role or viewer behavior. All initial logs remain under
`/tmp/vibeeasy-262-*`; no deadline, retry, scheduling cap or meaningful assertion
was weakened.

Research: checked pinned TanStack Router 1.170.41/React 19.3.0 and existing route,
Query and clipboard patterns. Current [Router search documentation](https://tanstack.com/router/latest/docs/framework/react/guide/search-params)
confirms validated URL state for refresh/history, and pinned Link source confirms
search participates in active matching by default. [Clipboard writeText](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)
requires permission/secure-context handling, covered by inline failure and real
local Chromium copy proof. Rechecked the task's official v0 quickstart, sandbox
and Vercel publishing references; the Working/Live invariant remains appropriate.
The Router tagged-release page was unavailable; no dependency was upgraded and
existing pinned APIs/types plus browser behavior were used.

Docs impact: updated docs/control-panel-frontend.md and docs/testing.md for
Working/Live ownership, shareability, full-size routing and browser proof.

Deviations: hosted new-UI acceptance was not executed because this frontend build
has not been published; Task 261's deployed provider bootstrap/HMR proof remains
its recorded evidence. The existing hosted fixture now uses the new presentation
for a future matching dashboard publication. No deployment was performed.

Follow-ups intentionally not done:
- Task 263 startup/recovery UX and automatic readiness observation;
- production embedding, manual publishing, custom domains or deployment controls.


Final deterministic result: `corepack pnpm check` passed all 26/26 tasks and
1,600 tests, including PostgreSQL/workerd, control-panel build/types, starter
live-D1 and root static checks. Evidence:
`/tmp/vibeeasy-262-full-check-corrected.log`. Existing bundle-size/lint warnings
remain. Owned local application listeners were stopped and verified absent;
the browser fixture removed its owned users/Project/release metadata. Task 262
is complete. Task 263 is the next executable task; no deployment or CI run.
