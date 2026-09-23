# Task 17 — Pre-Beta Observability Validation

**Priority:** P1

## Goal

Prove that VibeEasy is diagnosable under realistic beta failures across the final Task 46 topology before inviting external testers.

This is a validation task. It exercises the canonical error model, correlation context, structured logs, Sentry/reporting path, and critical product flows together across:

```text
auth Worker     → Better Auth/OAuth/session/auth pages
platform Worker → MCP protected resource, REST control plane, workspace/deployment/product domains
```

## Why now / dependency

This is intentionally late. Tasks 14–15 define the contracts, Task 46 establishes the auth/platform boundary, Task 16 instruments both Workers, and the major beta product paths must exist before this validation is meaningful.

Do not interrupt product implementation to run this early.

## Required context

Read:

```text
- tasks/46-separate-auth-worker.md + completion report
- tasks/16-sentry-and-otel-export.md + completion report
- docs/architecture.md
- docs/local-development.md
- docs/testing.md
- current deployed observability configuration
```

## Locked decisions / invariants

```text
- auth and platform remain separately identifiable services in telemetry.
- ordinary invalid/expired/denied OAuth/auth attempts are expected outcomes, not platform defects.
- unexpected auth-server/JWKS/session failures caused by VibeEasy may be reportable defects.
- platform MCP/resource-server failures remain distinct from authorization-server failures.
- access tokens, cookies, codes, refresh tokens, PKCE verifiers, client secrets, Better Auth secrets, provider secrets, and arbitrary customer content are never exported.
- correlation must not rely on re-unifying auth and platform or on heuristic identity matching.
```

# Validation playbook

## Scenario 1 — Auth Worker unexpected failure

Safely trigger a controlled unexpected auth-service failure in staging without exposing secrets or weakening auth.

Verify:

```text
- event is tagged service=auth
- readable stack/source map + release SHA are present
- safe request/error/operation correlation is present where applicable
- no OAuth/session secret material is captured
- platform is not incorrectly reported as the failing service
```

## Scenario 2 — Expected auth rejection noise

Exercise ordinary invalid/expired token, denied consent, invalid grant, or unauthenticated requests where practical.

Verify these return correct safe protocol/application errors but do not create Sentry defect noise.

## Scenario 3 — Platform resource-server failure

Exercise a controlled unexpected platform-side authentication/resource-server defect or equivalent safe failure.

Verify:

```text
- event is tagged service=platform
- auth issuer/resource context is safe and useful where recorded
- token/cookie/claims payloads are not dumped
- auth Worker is not falsely blamed
```

## Scenario 4 — Workspace startup failure

Force or safely simulate a real `workspace.ensure` failure at a provider/runtime boundary.

Verify:

```text
- caller receives safe canonical error code
- response includes error_id and operation_id
- one reportable platform issue/event exists when appropriate
- trace/logs identify failing stage/provider operation
- no secrets/provider payloads leak
```

## Scenario 5 — Exec timeout / unknown outcome

Exercise a command whose execution may outlive the request timeout.

Verify:

```text
- execution outcome remains unknown (or canonical equivalent)
- retry semantics are inspect_first
- telemetry does not falsely classify command execution as known failed
- raw output is not copied into error telemetry by default
```

## Scenario 6 — Deployment failure

Cause a controlled deployment failure at build/provision/upload/healthcheck or another meaningful stage.

Verify:

```text
- durable deployment state records failure
- previous active production remains live
- operation_id/deployment_id/error_id correlate
- public/human-facing error is safe/useful
- trace identifies failing stage
```

## Scenario 7 — Customer-app failure separation

Cause a generated/customer-app browser/runtime error.

Verify it is available through app/agent observability where applicable but is not grouped as a VibeEasy auth/platform defect in the platform Sentry project.

## Scenario 8 — Two-origin product correlation

Run one real auth-origin OAuth → platform-origin MCP request path and verify the observability story is understandable across the service transition without leaking credentials.

Do not require one synthetic trace ID to span protocol steps if the real standards/client boundary does not propagate one. The operator must still be able to distinguish and correlate the relevant auth/platform events using safe explicit identifiers/timestamps/request context.

# Operator runbook

Document a short beta-debugging workflow:

```text
1. Get app/project name, error_id, operation_id, or auth failure time/client context from tester.
2. Identify whether the failure is auth, platform, provider, or customer-app side.
3. Inspect the correct service's Sentry issue/trace + Cloudflare structured logs.
4. Follow safe request/operation correlation into adjacent service/provider events when needed.
5. Confirm durable state in PostgreSQL/provider state when relevant.
```

Do not create a giant operations manual.

# Tests / verification

The beta is observability-ready only when all applicable statements are demonstrated:

```text
- reportable auth exception reaches Sentry with service=auth, readable source, release SHA
- reportable platform exception reaches Sentry with service=platform, readable source, release SHA
- error_id can locate failures
- operation_id correlates logical operations where the product owns that identifier
- expected auth/domain errors do not flood Sentry
- auth secrets/tokens/cookies/codes/verifiers are absent from captured events
- customer-app failures remain separated
- critical workspace/deployment traces are understandable
- alerts for critical auth/platform failures are active/tested or explicitly verified
```

Then run:

```bash
corepack pnpm check
```

Record exact pass/fail/skipped real-cloud results. A skipped external validation is not a pass.

# Documentation impact

Update the active observability/runbook docs with the implemented two-service debugging workflow. Do not create a second implementation-status source.

# Acceptance criteria

- [ ] auth and platform failures are distinguishable by service;
- [ ] expected auth rejection does not create defect noise;
- [ ] unexpected auth/platform failures are reportable and diagnosable;
- [ ] redaction covers all OAuth/session/provider secrets;
- [ ] two-origin OAuth → MCP troubleshooting is practical without a unified Worker assumption;
- [ ] customer-app failures remain separated;
- [ ] critical alerts are verified;
- [ ] `corepack pnpm check` is green;
- [ ] real/staging evidence is recorded accurately;
- [ ] docs impact is handled.

# Stop condition

Stop when the final observability gate is proven. Do not add unrelated monitoring features.

# Non-goals

```text
- No product analytics/funnel system.
- No comprehensive SLO program.
- No custom metrics warehouse.
- No new observability vendor evaluation unless the selected integration is unusable.
- No collapsing auth/platform boundaries for easier tracing.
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