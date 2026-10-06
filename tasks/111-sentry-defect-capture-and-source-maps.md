# Task 111 — Auth + Platform Sentry Defect Capture and Source Maps

**Status:** Ready — next executable observability task.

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

- [ ] Auth and Platform each use their own runtime Sentry DSN/project;
- [ ] unexpected defects are captured exactly once at the owning boundary;
- [ ] expected product/auth/domain failures remain quiet;
- [ ] existing release/environment/correlation appear without unsafe content;
- [ ] exact deployed source maps symbolicate both services;
- [ ] SENTRY_AUTH_TOKEN is tooling-only and absent from runtime/browser artifacts;
- [ ] credentials/customer/private content are absent from Sentry events;
- [ ] Sentry failure cannot change product behavior;
- [ ] deterministic and real development verification pass.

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
