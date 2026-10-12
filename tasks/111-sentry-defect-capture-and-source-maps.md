# Task 111 — Auth + Platform Sentry Defect Capture and Source Maps

**Status:** Complete — 2026-10-11; clean development rollout, real Sentry proof and fresh full gate passed.

**Priority:** P1

**Parent:** [16 — Sentry Closed-Beta Observability](16-sentry-and-otel-export.md)

**Depends on:** [269 — Closed-Beta Dashboard UX Acceptance](269-closed-beta-dashboard-ux-acceptance.md), completed private-observability simplification Tasks 147–149, and the final deployed Auth/Platform topology.

**Successor:** [112 — Control Panel Sentry and Privacy](112-control-panel-observability-and-privacy.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    unexpected first-party server defects from Auth and Platform
    arrive once in Sentry with exact deployed source locations

[x] two tightly related Worker integrations sharing one config/source-map model
[x] one duplicate/privacy/symbolication failure model
[x] <=3 milestones
[x] no tracing/metrics/alerting work
[x] one reviewable observability PR
~~~

If implementation starts requiring a custom OTel pipeline, Logpush, metrics backend, cross-service tracing project or generic observability package, stop. Those are not part of this beta task.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative paths

Platform:

~~~text
original thrown error
→ private Telemetry.capture(error) at owning response boundary
→ safe native exception/cause/stack + correlation
→ public normalize/restError remains separate
~~~

Start with:

~~~text
apps/platform/src/observability.ts
apps/platform/src/errors.ts
apps/platform/src/index.ts
apps/platform/src/http/**
apps/platform/src/mcp/**
apps/platform/scripts/wrangler-config.ts
~~~

Attach Sentry to the existing private defect owner. Do not add capture calls to every provider/catch.

Auth:

~~~text
Auth WorkerEntrypoint
→ Hono / Better Auth / OAuth handlers
→ current top-level request boundary
~~~

Start with:

~~~text
apps/auth/src/entrypoint.ts
apps/auth/src/index.ts
apps/auth/src/oauth.ts
apps/auth/scripts/wrangler-config.ts
~~~

Auth does not need the Platform Telemetry framework. Add the smallest one-time Sentry boundary for unexpected Worker failures.

## B. Known-good repository pattern

Reuse:

~~~text
Platform capture-once private/public error separation
existing VIBEEASY_ENVIRONMENT / VIBEEASY_RELEASE
canonical @vibeeasy/config contract and Doppler projection
scripts/deploy-platform.ts secret synchronization
current generated Wrangler configuration model
focused fake-transport tests for payload/privacy policy
~~~

Do not create a new logging framework.

## C. State / duplicate / failure model

Sentry is diagnostic side effect only.

~~~text
unexpected defect
→ existing product response/error semantics
→ best-effort Sentry capture
→ Sentry failure never changes product result
~~~

One logical exception is captured once.

Platform:

~~~text
existing Telemetry.capture owner
→ one Sentry event
→ no SDK auto-capture path duplicates it
~~~

Auth:

~~~text
unexpected top-level failure
→ one Sentry event
→ preserve current request/error behavior
~~~

Expected domain/auth/validation outcomes must stay quiet.

## D. Trust and privacy boundary

Never send:

~~~text
Authorization/Cookie headers
OAuth authorization codes
access/refresh/session tokens
PKCE verifier material
passwords
database credentials or URLs
provider credentials
raw Request/Response bodies
customer source/SQL/DOM/prompts/output
preview contents
raw provider response objects
~~~

Allowlist only existing safe operational context such as:

~~~text
service
environment
release
error_id where applicable
error_code
operation_id
request_id
trace_id
project_id / deployment_id only where current private telemetry already permits them
bounded provider / provider_operation categories
~~~

Do not attach arbitrary extra/context objects or local variables.

## E. External dependency research

Before coding, inspect exact current official Sentry docs and selected package versions.

Expected direction:

~~~text
Worker runtime SDK
→ @sentry/cloudflare

Source maps
→ official Sentry JavaScript source-map upload mechanism
→ build/deploy-only SENTRY_AUTH_TOKEN

Cloudflare
→ nodejs_compat already enabled
→ native Workers Logs/traces remain independent
~~~

Verify:

~~~text
Cloudflare SDK initialization/wrapper pattern for ES module Workers
WorkerEntrypoint/Hono compatibility
automatic unhandled-error capture versus explicit capture duplication
source-map/debug-ID support for current Wrangler/esbuild builds
default integrations that may collect request data/PII
release/environment configuration
~~~

Record implementation consequences before coding.

## F. Configuration and secret ownership

Follow docs/configuration.md and CONFIG_CONTRACT.

Add:

~~~text
SENTRY_AUTH_DSN
kind: secret
source: doppler
owner: auth
destination: auth_secret only

SENTRY_PLATFORM_DSN
kind: secret
source: doppler
owner: platform
destination: platform_secret only

SENTRY_AUTH_TOKEN
kind: operator_credential
source: doppler
owner: deploy
destination: tooling_env only
NEVER a Worker secret/var

SENTRY_ORG
kind: non-secret deploy coordinate
destination: tooling_env only

SENTRY_AUTH_PROJECT
SENTRY_PLATFORM_PROJECT
kind: non-secret Sentry project slugs
destination: tooling_env only
~~~

Do not add duplicate release/environment variables.

Reuse:

~~~text
VIBEEASY_RELEASE
VIBEEASY_ENVIRONMENT
~~~

Update buildAuthSecretProjection and buildPlatformSecretProjection so runtime DSNs reach only their Worker.

Add a separate source-map upload projection for SENTRY_AUTH_TOKEN/org/project. It must not flow through wrangler secret bulk.

Missing configuration policy:

~~~text
local/test
→ Sentry may be disabled

explicit development/production deployment with Sentry expected
→ missing runtime DSN is a deployment/config error

source-map upload for an enabled Sentry deployment
→ missing auth token/org/project coordinate is a deployment error
~~~

Document the exact chosen policy.

## G. Source-map ownership

Exact deployed Worker artifact and Sentry release must match.

~~~text
VIBEEASY_RELEASE Git SHA
= Sentry release
~~~

Auth and Platform are separated by Sentry project, not by inventing release suffixes.

Generate/upload maps only through deploy tooling. Upload credentials never appear in Worker configs, runtime secrets, logs, or browser code.

---

# Prohibited shortcuts

Do not:

~~~text
capture at every catch block
install Sentry tracing/performance by default
export Cloudflare OTLP to Sentry
add Logpush
replace Platform Telemetry
send raw Request/Response/provider objects
enable default PII
attach user email/name
reuse one DSN/project for Auth and Platform
use SENTRY_AUTH_TOKEN as runtime secret
put upload credentials in Wrangler vars
add duplicate SENTRY_RELEASE config
claim source maps work from upload success alone
change product error/retry behavior for observability
~~~

---

## Goal

Make unexpected Auth and Platform Worker defects appear once in separate Sentry projects with exact release/source symbolication and strict privacy.

## Why now

Cloudflare Workers Logs already provide native diagnostics. Closed beta still needs a defect workflow that groups unexpected failures and maps deployed stacks back to source.

The codebase already has safe private diagnostics and correlation, so this task connects the existing boundaries to Sentry rather than building another observability architecture.

## Required context

Read:

~~~text
AGENTS.md
docs/configuration.md
docs/testing.md
docs/code-architecture.md
docs/external-dependency-research.md
tasks/16-sentry-and-otel-export.md
tasks/147-private-observability-simplification.md
tasks/149-observability-callsite-migration-and-regression.md
apps/platform/src/observability.ts
apps/platform/src/index.ts
apps/platform/scripts/wrangler-config.ts
apps/auth/src/entrypoint.ts
apps/auth/src/index.ts
apps/auth/scripts/wrangler-config.ts
packages/config/src/contract.ts
packages/config/src/load-node.ts
scripts/deploy-platform.ts
~~~

## Locked decisions

~~~text
Sentry Issues/errors only for beta server scope
Auth and Platform use separate Sentry projects/DSNs
Cloudflare native logs/traces stay independent
no OTel export
no Sentry performance tracing
no Replay
no default PII
Platform reuses existing capture-once owner
Auth gets one top-level unexpected-error owner
expected product outcomes remain quiet
VIBEEASY_RELEASE is exact release identity
upload token is tooling-only
~~~

## Scope

Expected to change:

~~~text
apps/platform Sentry adapter/wiring at existing capture owner
apps/auth one top-level Sentry boundary
apps/platform/package.json
apps/auth/package.json
Worker source-map build/upload tooling
packages/config/src/contract.ts
packages/config/src/load-node.ts
scripts/deploy-platform.ts
focused privacy/duplicate/source-map tests
~~~

May change Worker Wrangler generators only for exact Sentry/source-map build settings, plus docs/configuration.md and docs/testing.md.

Do not change public REST/MCP/auth contracts, retry semantics, Cloudflare native logs/traces, control-panel browser Sentry, alert rules, or customer User Worker telemetry.

# Engineering proof obligations

Prove:

~~~text
Platform unexpected reportable defect
→ one Sentry event
→ Platform project
→ release/environment/error_id/correlation
→ symbolicated repository source

expected Platform domain error
→ zero Sentry defect event

Auth unexpected defect
→ one Sentry event
→ Auth project
→ exact release/source

expected auth/validation failure
→ zero Sentry defect event

Sentry transport failure
→ original product behavior unchanged

privacy fixtures containing token/cookie/password/DB URL/customer source/provider response
→ prohibited values absent

SENTRY_AUTH_TOKEN
→ absent from Worker configs/bundles/runtime secrets
~~~

## Implementation playbook

### Milestone 1 — config + capture owners

Add exact config contract/projections and integrate the current official Sentry Cloudflare SDK at one capture owner per Worker.

### Milestone 2 — exact source maps

Wire build/deploy-only source-map upload for separate Auth/Platform projects using the existing Git SHA release.

### Milestone 3 — development proof

Deploy development Auth/Platform with Sentry configured. Trigger one controlled unexpected defect per service and one expected error, then inspect Sentry event count, symbolication, release/environment and privacy.

Any temporary fault injection must be unreachable in ordinary product use and removed/disabled before completion.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm config:scan
corepack pnpm check
~~~

Real development Sentry verification is required. Mocked transports prove event policy, not provider ingestion/symbolication.

# Acceptance criteria

- [x] Auth and Platform each use their own runtime Sentry DSN/project;
- [x] unexpected defects are captured exactly once at the owning boundary;
- [x] expected product/auth/domain failures remain quiet;
- [x] existing release/environment/correlation appear without unsafe content;
- [x] exact deployed source maps symbolicate both services;
- [x] SENTRY_AUTH_TOKEN is tooling-only and absent from runtime/browser artifacts;
- [x] credentials/customer/private content are absent from Sentry events;
- [x] Sentry failure cannot change product behavior;
- [x] deterministic and real development verification pass.

# Stop condition

Stop when server defects are actionable in Sentry. Do not add frontend capture, alerts, performance monitoring, OTel export or dashboards.

# Non-goals

~~~text
No Sentry tracing/APM
No Cloudflare→Sentry OTLP export
No Logpush
No custom metrics
No browser capture
No alert configuration
~~~

# Completion report

Append:

~~~text
Implemented:
Configuration:
- Auth DSN:
- Platform DSN:
- upload credentials:
- org/project coordinates:
Capture ownership:
Privacy evidence:
Source-map/release evidence:
Development Sentry proof:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 112 frontend
- Task 113 alerts/runbook
~~~

## Implementation / experiment record — 2026-10-11

Docs impact: configuration.md, architecture.md, code-architecture.md, testing.md and local-development.md.

Authoritative owners remain Platform `Telemetry.capture` (its shared WeakMap
propagates through children/retries) and Auth's Hono unexpected-error/RPC
boundaries. Private native logs preserve their existing exception detail;
Sentry receives allowlisted correlation, generic defect messages and compiled
stack coordinates, never arbitrary exception/provider/customer messages.
No product Request is supplied to Sentry. The SDK's public
`@sentry/cloudflare/request` adapter initializes an isolated, credential-free
diagnostic invocation with `captureErrors: false`, default integrations off,
only safe copied cause traversal, and a bounded SDK-owned flush on `waitUntil`.
No HTTP, database, RPC, console, Workflow or customer-runtime instrumentation
is installed. Sentry errors do not change product errors or retry policy.

Research: official Sentry Cloudflare/Wrangler setup and data-collection docs,
published releases and installed 11.6.0 SDK types/source were inspected;
source-map tooling is pinned to `@sentry/cli` 3.8.0. SDK 11 replaces obsolete
`sendDefaultPii`/`enableLogs` flags with data-collection controls and log/metric
processors. All collection categories are disabled; logs/metrics are dropped,
and tracing options are unset. `beforeSend` reconstructs the outbound event.
Default wrappers collect request metadata and capture thrown errors; the
public manual adapter's explicit capture escape hatch avoids both behaviors
on product requests. The repository keeps Wrangler and its existing runtime
compatibility date rather than migrating to Vite for this integration.

Configuration: runtime DSNs project only to their own Worker. Deployment
preflights both DSNs, distinct projects and upload credentials before any
publication/secret synchronization. Local/test capture may be disabled.
The upload token/org/project projection never reaches Wrangler, Worker vars,
secret bulk, container code or browser builds. `--servers-only` limits a
rollout to Auth/Platform. Source maps are injected/uploaded from one immutable
prepared artifact, then that artifact is deployed with rebundling and
minification disabled. Temporary artifacts have exact owned teardown.

The human provided all three DSNs and requested Doppler entries. Development
entries were created without overwriting existing values; the dashboard DSN
is stored for Task 112 and not consumed here. The supplied `SENTRY_TOKEN` was
copied to canonical tooling-only `SENTRY_AUTH_TOKEN`; the original alias was
left intact. Dev_ops preflight confirms org `vibeeasy`, Auth project
`vibeeasy-auth`, Platform project `vibeeasy-platform`. Read-only global and
exact project API lookups returned 403; this does not prove upload permission
or event/symbolication correctness. No token or raw provider response was
printed. One unsafe raw-output inspection was rejected by automatic approval
review; the subsequent validated key-name-only check passed.

First focused failures were test-fixture errors: a nonexistent semantic code
and an invalid synthetic DSN. Corrected to `internal.unexpected` and a valid
synthetic ingestion key. Native SDK privacy/duplicate tests then passed.
The compiled-artifact check initially expected only `debug_id`; pinned CLI
uses `debugId` in maps. The production preparation already handles both;
the independent test was corrected without changing the product path.

Dependency install caused unrelated pnpm peer-resolution drift and triggered
an unintended restricted-network auto-install during validation. That owned
process was stopped. Existing importer/package/snapshot resolutions were
restored, retaining only explicit Sentry additions; frozen install passed.
CLI uses its published platform binary with installer scripts disabled.

Next costly experiment: does the cleaned real Auth/Platform build preserve
debug IDs and permit exact Sentry uploads? New evidence: actual SDK event
payload/stack checks, source-map handoff tests, config isolation and typechecks.
Scope: first-party local bundles and their private Sentry artifact uploads;
no database reset, customer Project, deployment build image or customer data.
A fake transport cannot prove provider upload permission. Temporary output
is removed by the existing artifact owner. After this proof, the required
fresh deterministic gate validates all affected consumers before a scoped
development server rollout. Hosted event counts/symbolication still need
positive evidence; 403 reads and upload success never count as that proof.

Actual local Wrangler bundles and Sentry CLI injection/upload passed for both
services. Auth debug ID `5d1ed42a-bb73-5201-a71e-6158f34c8c38` and Platform
`6734efe6-da37-5254-9e45-103586487ed2` were uploaded under release
`23bfd926d82018ca4fd8aa99ae36d405a258cbe7`; server processing was pending at
the CLI acknowledgement. Those are experiment artifacts, not deployed Worker
receipts. Both temporary build directories were removed. A later Auth boundary
addition captures escaping non-Error failures without changing the thrown value;
the actual deployment must rebuild/upload its final exact artifact.

Clean-candidate full-gate question: does the SDK/private capture change preserve
all real PostgreSQL, workerd, auth/OAuth, source/deployment, frontend and tooling
owners? New evidence: focused SDK owner/privacy/concurrency/Hono tests, real
minified debug-ID transport proof for both services, config/hand-off tests,
typechecks, architecture/config/docs checks and successful actual map uploads.
Cheaper focused tests cannot establish compatibility of all existing consumers.
Scope: required fresh local deterministic `corepack pnpm check`, normal owned
Testcontainers/workerd/browser/native fixture teardown; no hosted resets,
customer Project, provider credential forwarding or changed clocks. Debug
instrumentation is absent; synthetic fixtures are durable regression tests.

The first complete gate stopped at newly included source-map test TypeScript
unchecked-index accesses (22/30 lanes succeeded); the guarded destructuring
correction passed focused verification. No product clock/coverage changed.
The separate verification credential now reads both exact projects (HTTP 200).

Hosted proof question: do real development Auth/Platform owner captures arrive
once, suppress expected errors and symbolicate their exact uploaded bytes?
New evidence: upload permission, read access, actual compiled debug IDs,
focused owner/privacy/source-map/config tests and tooling typechecks. Only the
real edge and Sentry processing can answer this. Target: auth-dev and api-dev
only, existing normal bindings; no Project/DB mutation/reset. Temporary named
WorkerEntrypoint exports create private Hono/API instances with synthetic
defect/expected routes, unreachable via ordinary HTTP. A loopback-only local
Wrangler operator connects by remote service bindings; no public probe route
or deployed operator Worker. Remove both exports and redeploy clean exact
artifacts, stop the owned operator/remote connection and remove private scratch
builds after bounded event verification. Retain redacted version/debug-ID/event
receipts; provider events contain only synthetic diagnostics.

Hosted controlled proof passed. Probe deployment versions: Auth `1f6d67cb-8be6-4320-bd21-d810a6c88980`, Platform `f8428ce2-9fbd-4ecd-99e7-4dd08bd3cc72`. Debug IDs: `3ff81dac-7a1b-5045-807f-2450683808a7`, `fe9ef576-7ce7-51bc-8203-71637cc5b21e`. Both used release `23bfd926d82018ca4fd8aa99ae36d405a258cbe7`, environment `development`.

Auth event `cfbf93cdc50d4c94b27d2ff102d040c1`: exactly one controlled unexpected defect; symbolicated `apps/auth/src/pages.ts:147`, `apps/auth/src/entrypoint.ts:50`; no processing errors. All six unique synthetic cookie/OAuth/password/database/customer-source/provider-response markers were absent from the full retrieved event.

Platform event `4b0b1f7e02834733b3a0e4f7343ef748`: exactly one controlled unexpected defect; symbolicated `apps/platform/src/index.ts:106`, `apps/platform/src/http/api.ts:50`, `apps/platform/src/index.ts:104`; no processing errors. All six unique synthetic cookie/OAuth/password/database/customer-source/provider-response markers were absent from the full retrieved event.

Auth expected HTTP 400 produced zero Auth events before the unexpected call. Platform expected `request.not_found` returned 404 and its exact operation ID had zero matching events; unexpected returned unchanged 500 `internal.unexpected` and the event error_id/operation_id matched the public response. Background maintenance captured separate operation IDs at `project-maintenance.ts:251`; these are not probe duplicates. Their root cause is outside this task and must not be suppressed to make verification green.

Clean rollout question: after removing private fault entrypoints, do the same real first-party artifacts deploy successfully with their own maps? This rollout is mandatory probe cleanup, not a speculative repeat. Rebuild/upload and deploy clean Auth/Platform only; existing container images are cached. Then inspect ordinary health/private-route inaccessibility and run focused regressions plus the required fresh full gate on the clean candidate.

Final byte-audit harness initially tried to collect multipart code plus maps,
exceeding its 16 MiB bound. MIME inspection proved JavaScript is the first
part; the reader now stops/cancels before maps and retains the bound. Its
credential assertion also initially conflated CONFIG_CONTRACT key names with
secret values: Platform includes the shared configuration registry names.
Corrected audit checks actual token values in compiled JavaScript and binding
key names in live settings. No product code, bounds or privacy rule changed.

Delayed-ingestion recheck in a fixed timestamp window still found exactly
one controlled defect per service; Auth total was one, and only one Platform
event matched the controlled operations. Expected Platform operation remained
absent. No speculative re-trigger was used.

Clean development receipts:
- auth: version `599514a0-a188-4c02-9ac0-2657bf590860`, debug ID `26e3c3b4-871d-5c21-8c88-b0f82c72837c`, deployed JavaScript SHA-256 `f50d4cd9d47c20773996de71df84cf71922011809d2341626119d3bc9364b03f`.
- platform: version `39a1dea6-5d6d-4f6a-93f2-2e4bfb28e8b9`, debug ID `5f19aded-aca3-534d-94bf-dda4f076156f`, deployed JavaScript SHA-256 `e9cacb9309189a70901b1d9808655b07249966c7420f741b0e04180daf0e51cd`.
Both clean deployed modules contain their exact newly uploaded debug IDs;
release/environment and owning secret-text DSNs match. Actual upload/read token
values are absent from code, and their binding keys/sibling DSNs are absent
from live Worker settings. Health returns ok and public probe paths return404.
Private probe exports are absent from repository and deployed code.

Debug residues: private operator/remote connection stopped; all source-map
artifact directories disposed; owned scratch scripts/config/markers/baselines/
raw audit logs removed after redacted receipts were recorded. Only the
preexisting vibeeasy-postgres container remains, untouched. Synthetic Sentry
events and artifact bundles are intentionally retained as diagnostic evidence
in their own projects. Background maintenance issues remain visible for
separate investigation, not suppressed. No customer resource was created/reset.

Final acceptance question: does this cleaned implementation pass the required
fresh complete deterministic gate? New evidence since the first gate is the
corrected test TypeScript, verification credential isolation, preview lifetime
forwarding, passing full Auth/focused Platform/config/map suites, hosted
ingestion/symbolication/privacy, and clean deployed byte/binding audit. Only
the complete existing lanes establish all consumers; normal owned fixture
teardown applies, no timeout/coverage/worker-cap changes.

The cleaned full gate completed 30/31 lanes; only two root generation
assertions failed because they still required the pre-Sentry secret lists.
First failure: Auth generation test line65 expected only BETTER_AUTH_SECRET;
Platform generation test line52 expected only SANDBOX_ACCESS_SECRET. Actual
deploy mode correctly added SENTRY_AUTH_DSN/SENTRY_PLATFORM_DSN. Local/types
remain unchanged. Updated exact arrays by mode, retaining strict exclusions
and adding upload-source-map/tooling-var assertions; no product patch, clock
or coverage reduction. Focused four-file regression passed 5/5; complete
root/tooling suite then passed34files/331tests. This is new causal evidence
for the required final fresh full gate, not an unexplained expensive retry.
All30 other lanes, including Platform612unit/505PostgreSQL/71Worker/8CLI,
Auth full lanes and control-panel383 tests, passed in the preceding gate.
Root fixture cleanup completed; no new provider deployment is needed because
only tests/formatting coverage changed. Preserve these redacted failure facts
and remove raw local gate logs before the final fresh candidate run.

## Completion report — 2026-10-11

Implemented: pinned official SDK adapters at existing Platform capture-once and
Auth Hono/escaping HTTP/RPC boundaries, strict event reconstruction, isolated
configuration and exact injected-artifact map/deploy handoff.

Configuration:
- Auth DSN: Doppler `SENTRY_AUTH_DSN`, Auth secret only.
- Platform DSN: Doppler `SENTRY_PLATFORM_DSN`, Platform secret only.
- Upload credential: canonical `SENTRY_AUTH_TOKEN`, tooling only; supplied
  `SENTRY_TOKEN` alias retained without forwarding it.
- Verification: separate optional read-only `SENTRY_VERIFICATION_TOKEN`,
  tooling only; not required by deployment.
- Coordinates: `vibeeasy` / `vibeeasy-auth` / `vibeeasy-platform`; separate
  projects, shared existing Git release/environment fields.

Capture ownership/privacy: Platform shared WeakMap suppresses child/wrapper
recapture; Auth handled errors do not escape to its fallback capture. Expected
errors remain quiet. Actual SDK tests prove transport failures preserve product
results, concurrent correlation isolation, safe cause traversal and no arbitrary
messages/requests/bodies/locals/customer data. Hosted full-event inspection
confirmed all six unique privacy fixtures absent. Native diagnostics remain
independent; tracing, metrics, Sentry logs, Replay and default PII stay disabled.

Source-map/development evidence: controlled event IDs, mapped source lines,
probe versions and clean deployed JavaScript hashes/debug IDs are recorded above.
Both real events symbolicated with no processing errors and exactly one event
per unexpected probe; expected probes were quiet. Clean Auth/Platform versions
are serving development with their own required secret DSNs, their exact uploaded
debug IDs, healthy responses and no private/public fault injection remaining.
No upload/read credential value is in either bundle or runtime binding.

Tests: required fresh `corepack pnpm check` passed **32/32 tasks, zero cached,
6m7.197s**. This includes all Auth/Platform unit/PostgreSQL/Worker/CLI lanes,
root/tooling/config/source-map tests, other applications/packages, native/starter
proof and static/type/architecture/config/docs gates. The explicit full Auth
command also passed all six dependency/service lanes; Platform affected lanes
ran completely through the full gate. Focused SDK/privacy tests passed 25/25;
focused config/map generation passed 5/5; full root suite passed 331/331.
Failures and their causal test-only corrections are recorded above; no acceptance
was waived, and no timeout, coverage or scheduling limit was loosened.

Docs impact: configuration, architecture, code-architecture, testing,
local-development and current queue updated. Upstream reference basis:
[Sentry Cloudflare](https://docs.sentry.io/platforms/javascript/guides/cloudflare/),
[Wrangler source maps](https://docs.sentry.io/platforms/javascript/guides/cloudflare/sourcemaps/uploading/wrangler/),
[Cloudflare private RPC](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/)
and pinned installed SDK/CLI exports, source and types. Provider observations
are the hosted receipts above, not inferred from upload acknowledgements.

Deviations: SDK11's supported data-collection controls replace obsolete flags;
manual public request-adapter capture avoids duplicate automatic instrumentation.
A tooling-only read credential supports proof without broadening upload access.
`--servers-only` scopes rollout to these two Workers.

Follow-ups intentionally not done: Task 112 frontend, Task 113 alerts/runbook,
and independent investigation of the existing maintenance checkpoint failures
now visible at `project-maintenance.ts:251`. Task 37 remains human-deferred.

Debug residues: removed temporary source exports, loopback operator/remote
connection, exact private scratch scripts/config/markers/raw payload/audit/test
logs and prepared maps. Ordinary tool build caches are retained by their tools;
synthetic Sentry/Cloudflare diagnostics and uploaded artifact bundles are
intentionally retained by those providers as proof under normal retention.
No unresolved owned cleanup; no customer Project/database reset or temporary
public probe Worker. Durable regression tests remain intentional coverage.
