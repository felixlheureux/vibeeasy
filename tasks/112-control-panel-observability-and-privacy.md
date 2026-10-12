# Task 112 — Control Panel Sentry Defect Capture, Privacy, and Source Maps

**Status:** Completed — implemented, deployed development proof and clean final acceptance passed (2026-10-11).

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

- [x] reportUnexpectedError is the single browser defect capture owner;
- [x] unexpected render/route defects produce one Sentry event;
- [x] expected API/form/auth errors and cancellations stay quiet;
- [x] Session Replay/performance tracing/analytics/user PII are off;
- [x] auth/form/preview/customer data are absent from events and breadcrumbs;
- [x] browser DSN is supplied through canonical public config while SENTRY_AUTH_TOKEN never reaches the browser;
- [x] exact deployed dashboard source maps symbolicate correctly;
- [x] reporting failure never breaks fallback/recovery;
- [x] deterministic and real development proof pass.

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

## Implementation / experiment record — 2026-10-11

Research: official React options, v10→v11 migration, Vite map-upload guidance and
installed 11.6.0 source/types were inspected. React 19 is supported. SDK 11 replaces
`sendDefaultPii` with granular data collection and enables more categories by
default; all private categories are explicitly disabled here. A manual BrowserClient
with no integrations avoids automatic handlers/sessions/breadcrumbs. The existing
pinned CLI 3.8.0 is reused instead of introducing another upload plugin; injection
precedes upload/publication and client maps are removed even on failure.
Official references: [React options](https://docs.sentry.io/platforms/javascript/guides/react/configuration/options/),
[v11 migration](https://docs.sentry.io/platforms/javascript/guides/react/migration/v10-to-v11/),
[Vite maps](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/uploading/vite/).

First focused failures: strict optional SDK types, missing test matcher, and an
incomplete manually restored dependency snapshot. Fixed exact field omission,
used existing truthiness assertions, and restored all published SDK dependencies.
pnpm initially rewrote unrelated peer resolutions; retained baseline resolutions
and only added the pinned browser SDK/transitives, then frozen install passed.
Restricted-network install retries were stopped after the authorized install.
Configuration scan rejected broad environment spread into a projection; replaced
with explicit public keys, preserving the scanner. No timeout/coverage changes.

Next costly experiment: required fresh deterministic full gate on the implemented
candidate, after focused native SDK/config/map tests and complete dashboard tests,
typechecks/build pass. Only all existing lanes establish compatibility across
consumers. Scope is the existing local PostgreSQL/workerd/native/browser suites;
normal owned fixture teardown, no hosted mutation/reset. Then hosted development
proof targets dash-dev only: private browser-controlled synthetic root/route defects
in temporary source, expected API error, blocked transport and exact Sentry event
inspection. No customer Project/DB mutation. Remove temporary probes and deploy
clean dashboard bytes/maps, retain only redacted version/debug-ID/event receipts.

First full deterministic gate passed 32/32 tasks, zero cached, 3m35.435s.
Hosted probe version `e7813fee-0f6a-4bae-94d4-f8d4899d013d`, release
`298dd08f7321fe8e66003ee4f39e7c3dbc038ca3`, dashboard project
`vibeeasy-dashboard`. Maps injected/uploaded successfully and removed from client.
First hosted browser run: expected sign-in rejected, app fallback/capture/recovery
passed; route fallback/capture passed but retry remained in the route fallback
rather than Welcome back. First expired clock is the five-second visible-heading
assertion after route retry, not provider ingestion. This is probe/recovery diagnosis;
no timeout increase or product patch. Next smallest experiment retains envelope IDs
and reads safe headings/probe-active state immediately after retry, then inspects
actual event frames. Owned browser/contexts closed on failure; temporary source
probes remain only until this proof/cleanup rollout resolves.

The observed second browser run passed all root/route/blocked-ingestion retries
with no product/timing change. Initial route retry failure remains unattributed;
retained as a first-run observation rather than claiming a causal fix. Outbound
SDK envelopes contain no fixture data and `sdk.settings.infer_ip = never`.
Hosted full-event inspection found provider-added user.geo (country/city/region)
with no user ID/email/name/IP. This invalidates SDK-only privacy acceptance.
Current official Relay source proves geolocation is populated from the connection
IP independently of infer_ip, unless geo is explicitly present. Its test
`test_geo_present_if_ip_inferring_disabled` reproduces this distinction.
Source: [Relay normalization](https://github.com/getsentry/relay/blob/master/relay-event-normalization/src/event.rs).
Next narrow provider experiment sends one synthetic event with empty `user.geo`
and inspects only meaningful user-field presence. No identity, fake IP, project
settings mutation, broader credential or user context is added. If proven, preserve
this empty privacy marker in beforeSend, add exact event coverage and repeat hosted
browser proof with the corrected product bytes. Existing read-only token stays read-only;
upload credential cannot read project settings (403), so it is not used to mutate.

Focused provider contract event `dee253c6341142a6aca34a6ba66fc5a6` stored no user
or geo values with explicitly empty geo, confirming the source-side suppression.
Corrected beforeSend preserves only this empty marker; native SDK regression
asserts empty geo plus infer_ip=never. No PII/identity is copied or set.
Next hosted repeat has new causal evidence/correction: same isolated browser
journeys on newly built/uploaded product bytes, with strict full-event user-data
absence and relative Vite source coordinate matching. Original first-run route
retry failure remains recorded. Temporary probes are removed and clean dashboard
re-published after proof, followed by cleaned focused/fresh full acceptance.

Corrected hosted proof passed on version `5328a54d-4ebc-44b2-96a0-eb9358a459ca`,
release `298dd08f7321fe8e66003ee4f39e7c3dbc038ca3`, environment development.
App event `c9ed775a52a340f0859d0150b3cdc419` and route event
`c7d3924d2fe94d1bb2003a6e5a71c1e6` both symbolicated exact Vite coordinate
`../../../src/app/task112-proof.tsx:7` / `Task112Proof`, debug ID
`3c6784cf-3ad7-5bde-8f34-c92107948228`, zero processing errors.
Full retrieved events contain none of six unique cookie/password/search/signed
preview/source/identity fixtures and no meaningful user/geo fields. The fixed
window `2026-10-12T00:40:32.721Z`–`00:40:41.092Z` contains exactly two events,
one per boundary. Real expected sign-in returned 401 with zero crash envelopes;
blocked transport event `9c4295f8fdd64bd481c302ea56373263` never arrived.
Root, route and blocked-ingestion retry all restored Welcome back. No tracing
headers/cookies/referrer were in ingestion requests; SDK integrations were empty.
The event-list inspection initially used unsupported query-time filters; corrected
to the documented start/end parameters, without emitting/replaying any event.

Earlier failed-route receipts are retained: app `6907034bbb8341b28137bf65b633053a`,
route `5945065f57b74933a18a1a8f385d51b6`, later route
`73078004d6e040caaf450b45196fa046`, all mapped to the temporary probe line7.
Whether the extra first-run route exception followed a new browser/module lifetime
or a replayed exception is unknown; no product recovery/timeout change was made.
Subsequent observed and final corrected runs each produced exactly one route event
and recovered. This first-run limitation is preserved rather than claiming a fix.

All temporary source probes were removed before clean focused regression (30/30
SDK/App tests passed). Clean rollout version `5e5443db-079e-4dde-a853-29bf05521c46`
is confirmed serving at 100%. Main client `/assets/index-CnrIa2iL.js`, debug ID
`078bb6ef-9646-547c-9b25-97e439ed6411`, SHA-256
`b20b04deaddef93256bf6c605984970d4a4e0274272cb0bd6469ded646f725b4`.
All58 hosted JavaScript assets equal the uploaded clean artifact bytes. Actual
upload/read token values are absent from client/Worker code; live bindings are
only ASSETS, DASHBOARD_URL, PLATFORM, PLATFORM_URL and PREVIEW_BASE_HOST.
Public DSN is present intentionally. Client maps and probe flags are absent;
map URLs do not expose maps. CSP includes only the validated envelope endpoint.
Auth/Platform/customer resources were not redeployed or reset.

Final acceptance question: does the cleaned geolocation-corrected candidate pass
the mandatory complete deterministic gate? New evidence since the previous full
pass is the proven Relay geo suppression, exact SDK regression, complete hosted
privacy/symbolication/count/recovery proof and clean deployed byte/binding audit.
Focused clean tests and type/config checks pass. Full existing local lanes are
required to cover all consumers; ordinary fixture teardown applies. No probes,
private browser traces, provider resets, changed timeout/coverage or scheduling
limit are retained. Synthetic provider events/artifact bundles intentionally
remain as diagnostics under provider retention, including the earlier failed
geo-enrichment experiment (operator location only, no customer/auth/form data).

## Completion report — 2026-10-11

Implemented: single manual browser capture owner at reportUnexpectedError,
expected-error suppression, cross-boundary exception-object dedupe, isolated
SDK with no automatic capture/PII/tracing/Replay, and exact client source maps.

Configuration:
- public browser DSN: canonical Doppler SENTRY_CONTROL_PANEL_DSN, public build only;
- release/environment: existing Git SHA / development through one Vite projection;
- upload tooling: pinned CLI3.8.0, SENTRY_AUTH_TOKEN/ORG/CONTROL_PANEL_PROJECT,
  isolated from Vite/Worker environments; mandatory upload then map removal;
- --dashboard-only scopes development publication and cleanup.

Capture owner: reportUnexpectedError only; existing React/Router/session recovery
callers remain intact. SDK's one isolated BrowserClient has no integrations,
no user scope, no automatic sessions/breadcrumbs or performance collection.
A fixed empty geo privacy marker prevents proven server-side enrichment.

Privacy evidence: actual SDK envelopes and full hosted events omit all six
synthetic private fixtures and meaningful user/location fields. Ingestion omits
credentials/referrers. Actual upload/read credential values and binding names
are absent from published client/Worker artifacts/settings. DSN is intentionally
public. No generated application instrumentation or customer resource mutation.

Source-map evidence / development Sentry proof: exact controlled event IDs,
mapped line7, shared debug ID, exact count-two time window, clean version100%
activation and all58 byte-identical assets are recorded above. Expected auth401
is quiet; blocked ingestion preserves fallback/retry; app and route recovery pass.
Clean deployed maps are uploaded privately and not publicly served.

Tests: final fresh corepack pnpm check **32/32 tasks, zero cached, 3m39.86s**.
Explicit dashboard typecheck/test/build and config:scan passed; dashboard385 tests,
config36 tests, root332 tests; clean focused SDK/App30 tests and post-scratch
native SDK2 tests passed. The full gate includes all existing PostgreSQL/workerd/
native/starter/static/tooling lanes. Documentation checks passed. No timeout,
coverage, trust or scheduling rule was weakened.

CSP impact: only the validated owning Sentry envelope endpoint is added to
Worker-owned connect-src. Other security directives remain in their existing owner.
Docs impact: frontend architecture, configuration, testing, current task/queue.
Research/deviations: current official SDK11 dataCollection replaces obsolete
sendDefaultPii; existing CLI handoff is reused instead of another Vite plugin.
Relay source and actual provider test prove the empty-geo opt-out. First hosted
route retry produced an extra route exception and failed once, without attribution;
subsequent observed/final corrected runs recovered with exactly one event per
boundary. This limitation and its receipts are preserved; no causal recovery fix
is claimed. Expected-error/form/session architecture is unchanged.

Follow-ups intentionally not done: Task113 alerts/runbook; Replay, analytics,
APM, user feedback and customer application capture.

Debug residues: temporary source probes removed locally and from served bytes;
owned browser/contexts closed; exact private scratch scripts, raw payloads,
provider/SDK research downloads, backups, temporary locks and experiment logs
removed after redacted evidence preservation. Uploaded Sentry artifacts/synthetic
provider events intentionally remain under normal provider retention, including
the failed operator-only geo-enrichment experiment. Tool-owned ordinary build/
Wrangler caches remain. No unresolved owned browser/compute/provider cleanup,
no customer Project/database reset and no public fault route.
