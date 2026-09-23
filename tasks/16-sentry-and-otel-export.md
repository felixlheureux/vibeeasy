# Task 16 — Sentry and OpenTelemetry Export

**Priority:** P1

## Goal

Wire production error reporting and trace/log export for the final VibeEasy topology using the canonical error contract and structured observability context from Tasks 14 and 15.

The topology to instrument is the Task 46 boundary:

```text
auth Worker     → Better Auth/OAuth/session/auth pages
platform Worker → MCP protected resource, REST control plane, apps/workspace/deployments
```

The objective is to make beta failures diagnosable quickly without introducing a custom observability backend or collapsing service boundaries merely for telemetry convenience.

## Why now / dependency

Do not implement this immediately after Tasks 14–15 if doing so would interrupt core product work. Tasks 14 and 15 establish the error/logging/correlation contract first; this task wires the external observability backend after major auth, workspace, MCP/REST, deployment, maintenance, and control-panel flows exist.

Task 46 must already be complete. Task 16 must instrument **both** auth and platform Workers and preserve correlation across the authorization-server → resource-server transition.

Complete this task before Task 17 and final beta invitation.

## Required context

Read before editing:

```text
- AGENTS.md
- docs/README.md
- docs/architecture.md
- docs/testing.md
- docs/local-development.md
- docs/platform-infrastructure.md
- tasks/46-separate-auth-worker.md + completion report
- Tasks 14–15 observability/error contracts
- current auth/platform/control-panel implementation
```

Follow `docs/external-dependency-research.md` for current Sentry, OpenTelemetry, Cloudflare Workers observability, and source-map behavior.

## Current implementation / starting map

Inspect the current post-Task-46 layout, expected around:

```text
- apps/auth/**
- apps/platform/src/observability.ts or its current equivalent
- apps/platform/** request/error boundaries
- auth Worker request/error boundaries
- control-panel frontend if present
- deployment scripts/config for both Workers
- current Sentry/OTel packages/config if already partially present
```

Do not assume the old single `apps/platform` deployment owns auth telemetry.

## Locked decisions / invariants

```text
- auth and platform remain distinct services in telemetry metadata.
- one service must never impersonate the other through a generic service tag.
- correlation should survive auth → platform flows through safe request/trace/operation identifiers where protocol boundaries permit.
- access tokens, cookies, authorization codes, PKCE verifiers, client secrets, Better Auth secrets, provider secrets, and arbitrary customer content must never be exported.
- Sentry is not the source of truth for business/resource state.
- expected domain/auth outcomes are not automatically defects.
- durable operation/deployment/resource state remains in PostgreSQL/provider-native state.
- Task 15's thin structured logger remains canonical; do not replace it with Pino merely for integration.
```

## Scope

This task includes:

```text
- Sentry error capture for auth Worker, platform Worker, and control panel when present
- Cloudflare Worker logs/traces for both Workers
- OpenTelemetry/OTLP export where appropriate
- immutable release/source-map configuration
- safe cross-service correlation
- minimal beta alerting
- focused verification/redaction tests
```

### Expected to change

```text
- apps/auth/** observability/error boundary
- apps/platform/** observability/error boundary
- deployment/build configuration for source maps/release metadata
- control-panel instrumentation if present
- observability docs/config
```

### Do not change in this task

```text
- auth/platform service ownership
- product/business state model
- error-code semantics from Task 14
- public API contracts merely for telemetry convenience
```

## Required integrations

Use:

```text
Sentry for reportable platform/auth/control-panel defects
Cloudflare Workers observability for Worker logs/traces
OpenTelemetry/OTLP export where appropriate
source maps + immutable release identification
```

## Reporting policy

Report unexpected/platform failures such as:

```text
unknown exceptions
broken invariants
unexpected provider 5xx/SDK failures
OAuth/JWKS/resource-server failures that indicate VibeEasy defects
workspace lifecycle failures that should not normally occur
deployment infrastructure failures
maintenance/reconciliation failures
```

Do not create noisy Sentry issues for expected outcomes such as:

```text
request.invalid
auth.unauthorized
auth.forbidden
app.not_found
workspace.busy
capability.setup_required
handled provider rate limiting
normal invalid/expired OAuth grants or denied consent
```

Use Task 14's canonical reporting classification rather than scattered Sentry ignore lists.

## Service and correlation context

Use safe operational context when available:

```text
service            # auth | platform | control-panel | other explicit service
environment
release
request_id
trace_id
operation_id
error_id
error_code
actor_id            # opaque internal ID only after trustworthy identity derivation
workspace_id
app_id
deployment_id
provider
provider_operation
auth_issuer          # safe canonical origin/identifier only when useful
resource_origin      # safe canonical platform resource origin only when useful
```

Do not log access-token claims wholesale. Never send authorization headers, cookies, codes, refresh tokens, PKCE verifiers, private keys, database URLs, or arbitrary customer source/body content.

Where auth and platform requests are separate HTTP requests driven by a client, preserve standards-compatible tracing/correlation only when a safe header/context actually crosses that boundary. Do not invent identity by correlating unrelated requests heuristically.

## Error grouping

Group/fingerprint primarily by stable VibeEasy error code and, only where useful, a narrow internal dimension such as service/provider operation.

Do not group by volatile messages, app IDs, Sandbox IDs, user emails, OAuth client IDs, or timing strings.

## Source maps and releases

Production reports for **both** auth and platform Workers must identify the deployed VibeEasy release with an immutable source revision and resolve stack traces to readable source via source maps.

If auth and platform deploy independently, include enough safe service/release metadata to identify which artifact produced the event even when both share the same repository SHA.

## Frontend/control-panel

If the control panel exists, add browser Sentry instrumentation there too.

At minimum capture:

```text
uncaught application errors
failed VibeEasy API interactions when they represent platform defects
release/environment
```

If Session Replay is enabled, mask sensitive screens/inputs conservatively. Replay is not required if the control panel is absent or if safe masking cannot be proven.

## Cloudflare observability

Enable/configure relevant Worker logging/tracing for both `apps/auth` and `apps/platform` using current Cloudflare-supported mechanisms.

Reuse Cloudflare-native request/binding tracing instead of manually wrapping every low-level call. Add custom spans only around VibeEasy product/auth operations where they add semantic value.

Avoid duplicate capture where the same exception would be reported independently by Cloudflare and Sentry through two custom paths.

## Alerts

Configure/document a deliberately small beta alert set, for example:

```text
new/high-severity auth or platform exception
platform 5xx spike
auth/OAuth failure spike that indicates server-side defects
workspace.ensure failure spike
deployment failure spike
maintenance/reconciliation repeated failure
```

Do not alert on ordinary rejected/expired/invalid auth attempts as if they were platform incidents.

## Failure / recovery cases to verify

```text
- auth Worker unexpected exception is captured with service=auth
- platform Worker unexpected exception is captured with service=platform
- expected auth rejection is not reported as a defect
- expected domain error is not reported as a defect
- sensitive OAuth/session/provider material is redacted
- cross-service trace/correlation metadata remains coherent where explicitly propagated
- source maps resolve both Worker artifacts
```

# Tests

Prove at least:

```text
- unexpected auth exception reported once with release/error_id/operation_id/service
- unexpected platform exception reported once with release/error_code/error_id/operation_id/service
- expected domain/auth outcomes not reported as defects
- authorization headers/cookies/tokens/codes/verifiers/secrets/content absent from captured events
- source maps/release metadata configured for both Workers
- platform/customer-app failures remain separated
```

Use provider test hooks or a safe staging path; do not fabricate final-integration success entirely with mocks when real provider verification is feasible.

# Verification ladder

Run focused tests/config validation, then:

```bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Use equivalent auth package commands if Task 46 selected another package name.

Then run the configured safe staging/provider observability verification.

A skipped external verification is not a pass; report it accurately.

# Documentation impact

Update:

```text
- docs/architecture.md for auth/platform observability boundaries and customer-app separation
- docs/local-development.md for local/deployed observability configuration for both Workers
- docs/platform-infrastructure.md if long-lived provider/project/exporter resources are introduced
- docs/doppler-bootstrap.md if separate auth/platform observability secrets/config are required
```

Document secret names/ownership, never values.

# Acceptance criteria

- [ ] auth and platform Workers are separately identifiable in observability;
- [ ] both Workers emit the required logs/traces/error reports;
- [ ] unexpected failures are reported once with stable release/error/correlation metadata;
- [ ] expected auth/domain outcomes are not noisy defects;
- [ ] tokens/cookies/codes/verifiers/secrets/customer content are redacted;
- [ ] source maps/release metadata work for both Worker artifacts;
- [ ] control-panel instrumentation is present if applicable;
- [ ] minimal beta alerts cover auth + platform critical defects without treating normal auth rejection as incidents;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] real provider/staging evidence is reported accurately;
- [ ] docs impact is handled;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the acceptance criteria are proven. Do not build a custom observability platform.

# Non-goals

```text
- No unified auth+platform telemetry service that hides deployment boundaries.
- No custom observability database.
- No self-hosted Sentry.
- No Grafana/Prometheus/Loki/Tempo stack.
- No product analytics implementation.
- No ingestion of arbitrary customer application logs into the VibeEasy platform Sentry project.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```