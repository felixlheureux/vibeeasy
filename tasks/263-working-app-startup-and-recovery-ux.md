# Task 263 — Working-App Startup and Automatic Recovery UX

**Status:** Complete — readiness-driven automatic startup/recovery, deterministic gate and real local Chromium HTTP 503 recovery proof passed on 2026-10-06; no deployment.

**Priority:** P0

**Depends on:** [262 — Project Overview Working/Live Product Model](262-project-overview-working-live-product-model.md) and [258 — MCP Development Readiness and Release Follow-Up Clarity](258-mcp-development-readiness-and-release-clarity.md).

**Successor:** [264 — Working-App HMR Status Bridge](264-working-app-hmr-status-bridge.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    the embedded Working app moves automatically through resting/starting/connecting/ready/failure states
    using authoritative readiness observations instead of opening too early
[x] one read-only readiness/query loop
[x] one WorkingAppViewer state machine
[x] one automatic iframe mount/recovery policy
[x] <=3 milestones
[x] no HMR event bridge
[x] no retry of side-effectful operations
~~~

Mandatory split if implementation starts changing workspace.ensure semantics, preview routing internals, Vite instrumentation, deployment behavior, or adding a generic retry framework.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

After Tasks 258/261/262:

~~~text
workspace/readiness query
→ workspace state
→ development-process state
→ preview state + safe reason

WorkingAppViewer
→ may request one warm-preview capability
→ mounts secure cross-origin iframe

Project Overview
→ Working · Private
→ embedded viewer
~~~

Current product problem:

~~~text
workspace/runtime becomes ready
→ iframe/capability may be opened before external preview route/app is usable
→ user sees generic unavailable error
→ no automatic recovery when preview later becomes usable
~~~

The fix is not to retry browser.open or workspace.ensure. It is to observe readiness and mount the iframe only when the external preview is actually usable.

## B. Known-good repository pattern

Reuse:

~~~text
Task-258 layered workspace/preview readiness
Task-261 WorkingAppViewer + transient capability handling
TanStack Query scoped keys, AbortSignal and adaptive refetch
Task-256 pattern for polling only while state is unstable
existing focus/reconnect behavior
Task-248 warm-only preview capability
shared StatusBadge / existing Project presentation
~~~

Do not add setInterval, local polling state, or another readiness endpoint.

## C. Working-app user state machine — locked

The viewer owns a small presentation state derived from authoritative Query state and iframe lifecycle:

~~~text
resting
starting
connecting
ready
unavailable
~~~

### resting

Authoritative state:

~~~text
workspace cold/stopped
~~~

Presentation:

~~~text
Your app is resting

Continue building with your AI assistant to start it again.
~~~

No capability request. No iframe src. No automatic workspace start.

### starting

Authoritative state:

~~~text
workspace is transitioning, process is not yet running, or preview state is not yet classifiable
~~~

Presentation uses the viewer canvas itself with a useful skeleton/placeholder, not only a generic text component.

Suggested copy:

~~~text
Starting your app…
Preparing the latest changes.
~~~

Do not fake percentage progress or timed milestones.

### connecting

Authoritative state:

~~~text
workspace ready
development process running
preview unavailable or unknown for a transient readiness reason
~~~

Presentation:

~~~text
Connecting to your app…
~~~

Do not surface preview.unavailable as the primary product error here.

Continue observational status refresh according to section D.

### ready

Authoritative state:

~~~text
preview.status = available
~~~

Only now:

~~~text
request one fresh warm-preview capability
→ mount iframe
→ clear startup overlay after initial iframe load
~~~

### unavailable

Use only for a settled/persistent safe failure classification where continued observational polling is no longer useful without another external/user action.

Examples:

~~~text
workspace stopped
authorization/session expired
contract/security failure
known application-unavailable state that Task 258 classifies as non-transient
~~~

Presentation must distinguish:

~~~text
"The working app could not be reached."
~~~

from:

~~~text
"Your app code is broken."
~~~

Never blame customer code unless authoritative evidence actually establishes application failure.

## D. Readiness refresh policy

This task may add one browser-safe Query timing policy if Task 258 did not already provide one.

Preferred owner:

~~~text
existing control-panel/browser-safe query timing owner
~~~

Candidate default:

~~~text
workingAppReadinessRefreshMs = 2_000
~~~

Do not lock that value before implementation. First inspect Task-256's current active-refresh policy and measure current preview convergence.

Before adding/changing the interval, record:

~~~text
Observed preview convergence:
Existing browser polling constants:
Chosen owner/value:
Why observational polling is appropriate:
Why this is not mutation retry:
~~~

Rules:

~~~text
resting stable state
→ no timer

starting / connecting
→ bounded active refetch

ready + loaded iframe
→ no readiness polling solely for startup

unavailable stable state
→ no timer unless the reason is explicitly transient

background tab
→ no active polling by default

focus returns
→ stale Query may refetch
~~~

Use TanStack Query refetchInterval; no setInterval.

## E. Automatic recovery model

### Before iframe ever loaded successfully

~~~text
connecting
→ readiness becomes available
→ request fresh capability once
→ mount iframe
~~~

If iframe navigation fails before the app becomes ready:

~~~text
invalidate/read authoritative readiness
→ return viewer to connecting/unavailable state
→ do not immediately request another capability
~~~

When a later authoritative readiness observation becomes available:

~~~text
request one new capability
→ mount once
~~~

This is allowed automatic recovery because it is driven by a new authoritative state observation, not blind repeated side effects.

### After iframe loaded successfully

Do not reload the iframe merely because one readiness observation becomes transiently unavailable.

Task 264 owns HMR connection/update state for an already-running frame.

Only clear/remount after:

~~~text
Project/account changes
workspace becomes definitively resting/stopped
iframe security/navigation failure
session/capability bootstrap failure requiring a new capability
~~~

## F. Capability request policy

Per readiness transition:

~~~text
preview becomes available
→ at most one capability request while that attempt is pending

capability succeeds
→ mount iframe

capability result unknown
→ inspect/refetch readiness before another request
→ no blind replay

Project/account changes
→ abort/discard
~~~

Do not poll capability issuance.

## G. UX affordance requirements

The viewer should feel like an app canvas, not an error/status card.

Startup canvas:

~~~text
fixed/aspect-ratio app viewport
subtle skeleton/layout placeholders
small status label
clear Working · Private context from Task 262
~~~

No spinner-only full page.
No fake website screenshot.
No fake progress percentage.

Failure affordance stays inline inside the viewer with concise explanation and one appropriate action if one exists, such as Refresh state or Continue building with your assistant.

Do not use toast-only errors.

## H. State ownership

~~~text
readiness/server state → TanStack Query
iframe src/capability attempt → WorkingAppViewer local state
selected Working/Live → TanStack Router
no server truth in Zustand
~~~

Do not persist startup state.

## I. Trust / privacy boundary

Never put the signed capability into:

~~~text
Query data
status copy
DOM text
logs
Sentry context
dash.vibeeasy.dev URL search
~~~

Iframe src remains the only browser navigation use.

---

# Prohibited shortcuts

Do not:

~~~text
call workspace.ensure from dashboard
retry browser.open
retry capability on a timer
use setInterval
sleep before iframe load
mount iframe when only workspace.status=ready
show generic preview.unavailable as the primary UX
reload healthy iframe on every readiness refetch
fake progress percentages
infer customer-code failure from route unavailability
store iframe URL in Query/Zustand/storage
~~~

---

## Goal

Make the embedded Working app automatically transition from resting/starting/connecting into a usable app and recover from initial preview convergence without blind retries or technical error states.

## Why now

Secure embedding and the Working/Live model still leave a poor experience if the iframe opens before external preview readiness and strands the user on an unavailable page.

VibeEasy should own that startup transition itself.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/control-panel-frontend.md
docs/testing.md
tasks/258-mcp-development-readiness-and-release-clarity.md
tasks/261-secure-embedded-working-app-viewer.md
tasks/262-project-overview-working-live-product-model.md
tasks/256-control-panel-deployment-controls-live-release-ux.md
current workspace/readiness Query options
current WorkingAppViewer
apps/control-panel/src/features/projects/api.ts
apps/control-panel/src/features/projects/queries.ts
apps/control-panel/src/lib/query/keys.ts
~~~

## Locked decisions

~~~text
dashboard never starts workspace
startup uses authoritative Task-258 readiness
no iframe mount until preview available
automatic recovery is observation-driven
no blind capability retry
startup state is not persisted
after successful load, HMR handling is Task 264
user-facing language avoids preview/runtime/provider terminology
~~~

## Scope

### Expected to change

~~~text
WorkingAppViewer state/rendering
workspace/readiness query options
one browser-safe active refresh policy if genuinely needed
focused viewer state tests
real browser startup/recovery journey
~~~

### May change if required

~~~text
small shared skeleton/canvas presentation
Task-258 readiness presenter/query mapping
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
iframe security/CSP
workspace.ensure
preview provider/routing
Vite HMR bridge
production/live UI
deployment state
~~~

# Engineering proof obligations

Prove:

~~~text
cold/stopped
→ resting canvas
→ no readiness timer if stable
→ no capability request

starting
→ meaningful startup canvas
→ active bounded observation

runtime ready but preview unavailable
→ connecting canvas
→ no iframe
→ no generic preview error

preview becomes available
→ one capability request
→ iframe mounts automatically

capability response unknown
→ no replay
→ readiness inspection/refetch first

initial iframe navigation failure
→ viewer returns to observed state
→ later available observation may cause one fresh attempt

iframe already healthy
→ readiness refetch does not reload it

tab hidden
→ no unnecessary active polling

Project/account switch
→ pending readiness/capability/iframe state cannot cross scope

mobile/desktop
→ startup/failure canvas stays usable and labelled
~~~

## Implementation playbook

### Milestone 1 — readiness-to-viewer state machine

Map Task-258 states into the locked Working UI states and implement adaptive Query refresh.

### Milestone 2 — capability/mount recovery

Gate capability issuance on preview availability and implement one-attempt-per-authoritative-transition recovery.

### Milestone 3 — real startup/convergence proof

Exercise resting→starting→connecting→ready and at least one initial preview-unavailable recovery in real local/development Chromium.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

Run the focused deployed-development preview journey after deterministic gates if Task 258/261 require cloud routing to reproduce convergence.

# Acceptance criteria

- [x] Working viewer has truthful resting/starting/connecting/ready/unavailable states;
- [x] iframe is not mounted until Task-258 preview readiness is available;
- [x] transient preview convergence is handled by observational refetch, not blind retry;
- [x] capability issuance is at most once per authoritative available transition;
- [x] a healthy loaded iframe is not repeatedly reloaded by readiness polling;
- [x] startup/failure states use useful in-canvas affordances rather than generic text/toast errors;
- [x] dashboard never starts compute;
- [x] real browser startup/recovery proof passes.

# Stop condition

Stop when initial Working-app startup and recovery are smooth. Task 264 owns live HMR update/reconnect state after the frame is running.

# Non-goals

~~~text
No HMR bridge
No generic retry framework
No production viewer
No dashboard workspace start
No fake progress
~~~

# Completion report

Append:

~~~text
Implemented:
Readiness mapping:
Refresh policy/evidence:
Capability-attempt model:
Startup affordance:
Automatic recovery:
Browser proof:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 264 HMR bridge
~~~


## Implementation — 2026-10-06

Implemented:
- The existing scoped workspace query and WorkingAppViewer now drive an automatic
  Working-app canvas. The dashboard issues no workspace start/ensure request.
- Removed the manual Open/Close flow and obsolete workspace-only status presenter;
  retained private full-size navigation and the established iframe restrictions.

Readiness mapping:
- Cold/stopped → resting, without a capability or active timer.
- Missing layered fields/non-running or unknown process → starting.
- Ready workspace + running process + transient route/observation failure → connecting.
- Available preview admits one capability; initial iframe load triggers one fresh
  readiness inspection before the overlay clears. A load event alone is not health.
- Settled application rejection/read/access/security failures → inline unavailable,
  with safe inspection copy and no inference that customer code is broken.
- A loaded frame survives transient observations; definitive cold/stopped,
  authorization or contract failure clears it.

Refresh policy/evidence:
- Existing browser policy: five-second active-release refresh, 30-second product
  freshness, one transient read retry, no background interval.
- Prior Task-258/261 evidence establishes reachable previews, but contains no
  quantitative provider convergence distribution. No two-second convergence
  guarantee is assumed. The independent browser-safe
  dashboardQueryPolicy.workingAppReadinessRefreshMs uses the conservative existing
  five-second cadence, with no environment override or provider timeout increase.
- TanStack Query owns the one adaptive readiness interval. Only successful
  starting/connecting observations enable it; stable/error/loaded states and
  observer teardown disable it. This is a frequency bound and state-lifetime
  policy, not a provider-convergence deadline.
- The local Chromium controlled-readiness fixture observed 4,848ms from availability
  to rendered app, five readiness reads including first-load inspection, and one
  capability. This measures browser scheduling over HTTP fixtures, not cloud latency.

Capability-attempt model:
- Component-local controller plus an admission flag permits one pending request
  per observed availability transition. Unchanged available reads do not replay
  failed capability issuance. POST outcomes never enter Query/mutation caches.
- Unknown response → authoritative read first. A later unavailable→available
  observation permits a fresh attempt. A human's successful explicit status
  inspection after a recoverable failure can permit one fresh attempt; unsafe
  navigation envelopes and settled authorization failures remain blocked.
- Account/Project/route replacement aborts and discards pending capability state.
  Source/capabilities remain transient local navigation state only.

Startup affordance:
- Fixed canvas with decorative layout skeletons, announced state, inline safe
  failure, shared StatusBadge and one status-refresh action. Desktop/mobile
  startup and failure screenshots use the existing browser journey.

Automatic recovery:
- First-load readiness inspection detects unavailable routes even though Chromium
  emits load for HTTP 503. It discards the failed frame and waits for later observed
  availability before issuing one fresh capability. Delivered navigation errors
  also clear and inspect; no blind iframe/capability retry exists.
- Healthy frames retain identity through transient readiness observations and
  manual refresh. Subsequent application navigations do not restart startup handling.

Research:
- Installed TanStack Query/core 5.104.0 and official
  [cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)
  documentation and [release notes](https://github.com/TanStack/query/releases)
  checked; pinned queryObserver source confirms functional interval selection,
  visible-tab gating and timer disposal. No dependency upgrade.
- Official polling/reference retrieval failed; the pinned authoritative source
  and actual jsdom observers establish those mechanisms.
- [MDN iframe event behavior](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#error_and_load_event_behavior)
  documents that browsers suppress iframe error events and emit load even on
  failure. The task's navigation-error assumption is handled by fresh first-load
  readiness inspection, without a prohibited event/HMR bridge.

Docs impact: updated control-panel-frontend.md, configuration.md and testing.md
for startup ownership, browser-safe refresh policy and evidence classification.

Deviations: use the existing five-second cadence rather than the candidate two
seconds; first iframe load performs a fresh authoritative readiness read because
browser events cannot establish successful navigation. Controlled local Chromium
HTTP fixtures prove browser behavior; no provider-routing change or cloud latency
claim. The hosted journey is updated for automatic viewing but is not a pass until
run against a published matching dashboard.

Follow-ups intentionally not done:
- Task 264 HMR bridge.
- Provider/routing changes, workspace.ensure changes, production/deployment controls.

Final verification:
- Control-panel typecheck and build passed. Existing bundle-size warning remains.
- Final dashboard suite passed 134 tests, including scoped pending capability,
  repeated available observations, stable/hidden/error timer behavior, late-read
  cancellation, unsafe navigation, account/Project/route replacement, first-load
  inspection, HTTP/access failure and healthy-frame preservation.
- `corepack pnpm test:dashboard:local` passed against actual local dashboard,
  Auth, Platform and PostgreSQL. Startup and actual Chromium HTTP 503 frame
  recovery use explicit HTTP fixtures; stale capability rejection uses real
  BFF/Platform against cold owned Projects. Existing light/dark, contrast,
  keyboard, auth, navigation and 1280/375/640px reflow proof passed.
- Final browser log: `/tmp/vibeeasy-263-browser-final.log`. Startup and failure
  screenshots: `/tmp/vibeeasy-263-connecting-{1280,375}.png` and
  `/tmp/vibeeasy-263-unavailable-{1280,375}.png`; both mobile canvases reviewed.
- Browser fixtures/accounts were cleaned by the existing finally path. Stopped
  the owned launcher and verified ports 5173/8787/8788 free before the full gate;
  the developer PostgreSQL retains its normal lifetime.
- `corepack pnpm check` passed all 26 Turbo tasks and 1,614 deterministic tests,
  including PostgreSQL/workerd, tooling typechecks, builds and static checks.
  Evidence: `/tmp/vibeeasy-263-check.log` (1m28.655s, no cached tasks).
- Architecture, tooling typecheck, docs checks and diff whitespace checks passed.
- No native/provider/cloud/AX run: browser lifecycle changed, with no new public
  agent contract or provider/routing behavior. No deployment or database reset.

Failure evidence:
- Initial UI failures were an obsolete manual-Open assertion in deployment tests
  and a synthetic non-bubbling iframe error not reaching React's bubble handler.
  Updated the action assertion and used capture for delivered error events; added
  actual first-load inspection and real Chromium 503 proof rather than depending
  on an event browsers suppress.
- Local browser attempts one and two stopped at stale manual-Open assertions.
  Attempt three completed startup/security/full-size proof, then identified
  duplicate failure alerts and the old status-error wording. Consolidated alert
  announcements and updated the owning assertion. Final browser acceptance passed.
- No test or provider timeout was increased, no retry/sleep was added, and the
  observed failures were not attributed to provider slowness.

Task 263 is complete. Next execute Task 264; its HMR bridge remains unimplemented.
