# Task 15 — Structured Observability Context

**Priority: P1 — pre-beta release blocker**

## Goal

Introduce one structured logging/tracing context for the VibeEasy platform so critical operations can be correlated across HTTP/MCP requests, retries, Workflows, provider calls, Sandboxes, and deployments.

This task defines the platform telemetry shape and instrumentation discipline. Do not wire Sentry/exporters yet.

## Correlation model

Standardize these identities with distinct meanings:

```text
request_id   = one inbound HTTP/MCP request
trace_id     = one execution trace/attempt
operation_id = one logical VibeEasy operation across retries/async boundaries
error_id     = one concrete error occurrence
```

Retries may create a new `request_id`/`trace_id` while preserving the same `operation_id` when they belong to the same logical operation.

## Structured logging

Add one platform logger/observability helper. Emitted telemetry should be structured objects, not interpolated human strings.

Use one naming convention for emitted fields, preferably snake_case.

Support common safe fields such as:

```text
level
event
service
environment
release
request_id
trace_id
operation_id
attempt
actor_id
workspace_id
app_id
deployment_id
duration_ms
outcome
error_id
error_code
provider
provider_operation
provider_request_id
resource_type
resource_id
```

Not every event needs every field.

## Event vs span discipline

Use spans for operations with duration, such as:

```text
workspace.ensure
workspace.hydrate
sandbox.start
dependencies.install
checkpoint
deployment.build
deployment.provision
deployment.upload
deployment.healthcheck
maintenance.reconcile
```

Use structured events for meaningful state transitions/checkpoints, such as:

```text
workspace.ready
workspace.failed
workspace.destroyed
checkpoint.completed
checkpoint.failed
deployment.queued
deployment.activated
deployment.failed
maintenance.orphan_detected
maintenance.resource_deleted
```

Do not emit noisy start/complete log pairs for every internal function when a span expresses the duration better.

## Capture boundary

Establish the rule:

> Errors are enriched as they cross boundaries but captured/logged as an error once at the top-level platform boundary.

Avoid catch-log-rethrow duplication.

Expected domain errors may still produce low-severity structured events but must not be treated like platform defects.

## Sensitive-data policy

Telemetry must be allowlist-driven and safe by default.

Do not emit by default:

```text
Authorization headers
cookies
OAuth/GitHub/Sandbox/provider tokens
secret or environment-variable values
request bodies
user prompts or LLM conversations
customer source code
raw stdout/stderr
email addresses or names
full URLs containing sensitive query strings
```

`workspace.exec` telemetry should capture operational metadata such as executable, duration, exit code/outcome when safe, not arbitrary command output.

Customer-application logs/browser-console output remain a separate trust domain from VibeEasy platform telemetry.

## Platform release context

Every platform telemetry event/span should be able to identify:

```text
service
environment
release (Git commit SHA or equivalent immutable release identifier)
```

## Lifecycle coverage

Instrument enough of the existing/queued critical paths to establish the pattern, including at least:

- request/MCP ingress context
- app/workspace identifiers once authorized
- `workspace.ensure`
- `workspace.checkpoint`
- deployment path where currently implemented
- maintenance path when it exists

Do not block this task on future feature implementations; add the reusable instrumentation and cover current paths.

## Tests

Add focused tests proving:

- correlation context propagates through nested service calls
- retry/continuation can preserve `operation_id` while using a new request/trace attempt
- emitted fields use the canonical names
- sensitive fields are redacted/not emitted
- raw source/stdout/stderr are not accidentally included by generic logging helpers
- one propagated error is not captured repeatedly by nested layers
- platform telemetry remains separate from customer-app logs

## Documentation impact

Update `docs/architecture.md` with durable observability/correlation invariants. Update `docs/local-development.md` only if local log/trace configuration or commands change.

## Verification

Run focused observability/platform tests first, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No Sentry project configuration.
- No OTLP exporter configuration.
- No analytics/funnel tracking.
- No custom log storage.
- No Grafana/Prometheus/Loki/Tempo stack.
