# Task 112 — Control Panel Sentry Defect Capture, Privacy, and Source Maps

**Status:** Queued — execute after Task 111.

**Priority:** P1

**Parent:** [16 — Sentry Closed-Beta Observability](16-sentry-and-otel-export.md)

**Depends on:** [111 — Auth + Platform Sentry Defect Capture and Source Maps](111-sentry-defect-capture-and-source-maps.md) for the shared release/config/tooling conventions.

**Successor:** [113 — Beta Sentry Alerts and Runbook](113-beta-observability-alerts-and-runbook.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    unexpected control-panel browser defects arrive once in Sentry
    with exact deployed source locations and strict privacy

[x] one existing reporting seam
[x] one browser privacy/symbolication failure model
[x] <=3 milestones
[x] no Replay/analytics/performance work
~~~

---

# Engineering-quality gate

## A. Current authoritative path

The control panel already has one deliberate reporting seam:

~~~text
React root ErrorBoundary
TanStack Router route error boundary
→ reportUnexpectedError(error, { boundary })
→ currently no-op
~~~

Current starting points:

~~~text
apps/control-panel/src/lib/errors/report.ts
apps/control-panel/src/app/app.tsx
apps/control-panel/src/app/dashboard-page-error.tsx
apps/control-panel/src/main.tsx
apps/control-panel/vite.config.ts
apps/control-panel/scripts/wrangler-config.ts
apps/control-panel/src/lib/env.ts
~~~

Connect Sentry at reportUnexpectedError. Do not add capture calls to feature hooks, queries, forms or components.

## B. Known-good repository pattern

Reuse:

~~~text
Task-159/160 authenticated cache/session isolation
current React/Router fallback hierarchy
canonical browser-safe configuration boundary
Task-111 release/source-map upload conventions
existing same-origin HttpOnly auth boundary
current CSP/Worker shell ownership
~~~

## C. Capture / duplicate / failure model

~~~text
unexpected render/route defect
→ existing fallback UI still renders
→ reportUnexpectedError sends one Sentry event
→ Sentry unavailable does not affect reset/navigation/reload

expected API/form/auth error
→ existing inline/recovery UI
→ no Sentry crash event

Abort/cancellation
→ no defect event
~~~

The root and route boundaries may observe different defects, but the same logical exception must not be captured twice if it crosses both boundaries. Use the smallest SDK/seam dedupe supported by current Sentry behavior or existing app ownership.

## D. Privacy boundary

Do not collect:

~~~text
cookies
session/auth headers or tokens
passwords
form field values
search/filter text
signed preview URLs
full request/response bodies
customer source/DOM
generated app content
MCP prompt/content
user email/name
raw Query cache data or query keys containing private values
console logs that may contain customer content
~~~

Locked privacy policy:

~~~text
sendDefaultPii = false
Session Replay = disabled / not installed
browser analytics = disabled
Sentry user identity = not set
automatic tracing = disabled
trace propagation = disabled unless an explicit later task approves it
console capture/breadcrumb integrations that could collect arbitrary app/customer text are disabled or narrowly configured
network breadcrumbs must not retain sensitive query strings/bodies/headers
~~~

Do not add regex-after-the-fact collection when the SDK can avoid collecting the field entirely.

## E. Configuration and secret ownership

Add canonical config definitions:

~~~text
SENTRY_CONTROL_PANEL_DSN
kind: public_config
source: doppler
owner: dashboard
destination: dashboard build/public config only
note: intentionally public ingestion DSN; safe to embed in browser bundle

SENTRY_CONTROL_PANEL_PROJECT
kind: public_config
owner: deploy
destination: tooling_env only
~~~

Reuse Task 111:

~~~text
SENTRY_AUTH_TOKEN
SENTRY_ORG
VIBEEASY_RELEASE
VIBEEASY_ENVIRONMENT
~~~

Important:

~~~text
SENTRY_AUTH_TOKEN
→ NEVER VITE_*
→ NEVER browser bundle
→ NEVER dashboard Worker var
→ source-map upload tooling only
~~~

The browser DSN may be visible publicly by design. Do not misclassify it as a credential that must be hidden from the bundle.

The current dashboard build does not expose VIBEEASY_RELEASE to browser source. Add one canonical browser-safe build constant/config projection for release and environment, reusing the existing deployment value rather than creating a second source of truth.

Prefer the existing Vite define/browser-config boundary over raw scattered import.meta.env usage.

## F. External dependency research

Before coding verify current official:

~~~text
@sentry/react package and supported React 19 behavior
Vite source-map upload integration/plugin
exact release/environment configuration
default integrations and breadcrumbs
PII defaults
duplicate capture behavior with ErrorBoundary/manual capture
CSP/connect-src requirements
artifact/source-map deletion or public serving behavior
~~~

Use current package versions compatible with the repository's Vite 6/React 19 stack; do not incidentally upgrade unrelated frontend dependencies.

## G. Source maps

Use the same immutable Git SHA release as Task 111.

~~~text
dashboard deployed bundle
→ VIBEEASY_RELEASE
→ Sentry control-panel project
→ exact uploaded source maps/debug IDs
~~~

Source-map upload happens at build/deploy time using the tooling-only auth token.

Do not publicly serve source maps solely for Sentry. If Vite emits maps into dist for upload, remove/exclude them from the published assets after a successful upload using the supported current workflow.

---

# Prohibited shortcuts

Do not:

~~~text
captureException in every component/hook/query
replace existing error boundaries
enable Session Replay
enable Sentry performance tracing
enable browser analytics/user feedback
call Sentry.setUser with identity
send form values/query caches
capture console output broadly
propagate sentry-trace/baggage to previews/customer apps
put SENTRY_AUTH_TOKEN in VITE_* or dashboard vars
read process.env directly from browser modules
claim source maps work from upload logs only
broaden CSP to *
change auth/query/recovery behavior for Sentry
~~~

---

## Goal

Make unexpected control-panel browser defects appear once in Sentry with exact source symbolication while collecting no auth, form, preview or customer data.

## Why now

The control panel already has the error-boundary/recovery architecture and a single no-op reporting seam specifically reserved for this integration. Task 111 establishes the release/source-map/config conventions; this task only connects the browser surface.

## Required context

Read:

~~~text
AGENTS.md
apps/control-panel/AGENTS.md if present
docs/control-panel-frontend.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
tasks/16-sentry-and-otel-export.md
tasks/111-sentry-defect-capture-and-source-maps.md completion evidence
apps/control-panel/src/lib/errors/report.ts
apps/control-panel/src/app/app.tsx
apps/control-panel/src/app/dashboard-page-error.tsx
apps/control-panel/vite.config.ts
apps/control-panel/scripts/wrangler-config.ts
apps/control-panel/src/lib/env.ts
packages/config/src/contract.ts
scripts/deploy-platform.ts
~~~

## Locked decisions

~~~text
one reporting owner = reportUnexpectedError
Sentry React/browser SDK only
Session Replay off
performance tracing off
analytics/user identity off
sendDefaultPii false
no trace propagation to preview/customer origins
browser DSN intentionally public
upload token tooling-only
VIBEEASY_RELEASE is canonical release
existing fallback/recovery remains independent of Sentry
~~~

## Scope

Expected:

~~~text
apps/control-panel/src/lib/errors/report.ts
one Sentry initialization module at app bootstrap
apps/control-panel/package.json
apps/control-panel/vite.config.ts
browser-safe release/environment config projection
Task-111 source-map deploy tooling extension for control panel
CONFIG_CONTRACT additions
focused privacy/dedupe/fallback tests
~~~

May change CSP/connect-src only as narrowly required for the exact Sentry ingestion endpoint and current deployment architecture.

Do not change control-panel auth/session model, Query retry policy, product error mapping, Worker server Sentry, alerts, or any generated application telemetry.

# Engineering proof obligations

Prove:

~~~text
controlled React render defect
→ one Sentry event
→ boundary fallback still works
→ exact source line symbolicated

controlled route defect
→ one event
→ route recovery still works

same logical exception observed through overlapping boundaries
→ no duplicate event

expected API/form/auth error
→ zero crash event

AbortSignal cancellation
→ zero event

privacy fixture includes:
cookie-like token
password/form value
private search text
signed preview URL
customer source string
→ none appears in event/breadcrumb/request context

logout/account replacement
→ no old-user identity/context remains because no user PII context is retained

Sentry blocked/unavailable
→ fallback/retry/navigation still function

bundle/config scan
→ SENTRY_AUTH_TOKEN absent
→ browser DSN present only as intended public coordinate
~~~

## Implementation playbook

### Milestone 1 — config + single reporting owner

Add canonical browser Sentry config and initialize the SDK once. Connect only reportUnexpectedError.

### Milestone 2 — privacy + source maps

Disable unnecessary integrations/tracing/replay, constrain CSP/transport, and wire exact dashboard source-map upload using Task 111 tooling conventions.

### Milestone 3 — deployed development proof

Trigger one controlled unexpected browser defect and one expected API error on the deployed development dashboard. Inspect Sentry event count, exact source line, release/environment and event privacy. Verify fallback/recovery with Sentry transport unavailable.

Remove any temporary fault injection before completion.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm config:scan
corepack pnpm check
~~~

Real deployed development Sentry/source-map/privacy evidence is required.

# Acceptance criteria

- [ ] reportUnexpectedError is the single browser defect capture owner;
- [ ] unexpected render/route defects produce one Sentry event;
- [ ] expected API/form/auth errors and cancellations stay quiet;
- [ ] Session Replay/performance tracing/analytics/user PII are off;
- [ ] auth/form/preview/customer data are absent from events and breadcrumbs;
- [ ] browser DSN is supplied through canonical public config while SENTRY_AUTH_TOKEN never reaches the browser;
- [ ] exact deployed dashboard source maps symbolicate correctly;
- [ ] reporting failure never breaks fallback/recovery;
- [ ] deterministic and real development proof pass.

# Stop condition

Stop when frontend defects are safely actionable in Sentry. Do not add Replay, product analytics, APM, user feedback, or alerts.

# Non-goals

~~~text
No Session Replay
No browser analytics
No Sentry performance tracing
No user identity tracking
No customer app instrumentation
No alert rules
~~~

# Completion report

Append:

~~~text
Implemented:
Configuration:
- public browser DSN:
- release/environment:
- upload tooling:
Capture owner:
Privacy evidence:
Source-map evidence:
Development Sentry proof:
Tests:
CSP impact:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 113 alerts/runbook
~~~
