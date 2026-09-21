# Task 16 — Sentry and OpenTelemetry Export

**Priority: P1 — pre-beta release blocker, but defer until core product flows are implemented/stable enough to instrument**

## Sequencing

Do **not** implement this immediately after Tasks 14–15 if doing so would interrupt core product work.

Tasks 14 and 15 establish the error/logging/correlation contract now so all subsequent features integrate correctly from the start. This task wires the external observability backend after the major Sandbox, REST/MCP, deployment, maintenance, and control-panel flows that need instrumentation actually exist.

Complete this task before private beta, and before Task 17.

## Goal

Wire production error reporting and trace/log export for VibeEasy using the canonical error contract and structured observability context from Tasks 14 and 15.

The objective is to make beta failures diagnosable quickly without introducing a custom observability backend.

## Required integrations

Use:

- Sentry for reportable platform errors and frontend/control-panel errors when that UI exists
- Cloudflare Workers observability for Worker logs/traces
- OpenTelemetry/OTLP export where appropriate
- source maps and immutable release identification

Do not make Sentry the source of truth for business state. Durable operation/deployment/resource state remains in PostgreSQL/provider-native runtime state.

## Platform reporting policy

Report unexpected/platform failures such as:

```text
unknown exceptions
broken invariants
unexpected provider 5xx/SDK failures
workspace lifecycle failures that should not normally occur
deployment infrastructure failures
maintenance/reconciliation failures
```

Do not create noisy Sentry issues for expected domain outcomes such as:

```text
request.invalid
auth.unauthorized
auth.forbidden
app.not_found
workspace.busy
capability.setup_required
handled provider rate limiting
```

Use the canonical error definition/reporting classification from Task 14 rather than hand-maintained Sentry ignore lists spread across the codebase.

## Error grouping

Group/fingerprint primarily by stable VibeEasy error code and, only where useful, a narrow internal dimension such as provider operation.

Do not group by volatile error messages, app IDs, Sandbox IDs, or timing strings.

## Required tags/context

Report safe operational context when available:

```text
service
environment
release
request_id
trace_id
operation_id
error_id
error_code
actor_id (opaque internal ID only)
workspace_id
app_id
deployment_id
provider
provider_operation
```

Never send secrets or arbitrary customer content.

## Source maps and releases

Production reports must identify the deployed VibeEasy release with an immutable source revision (normally Git SHA) and resolve Worker/browser stack traces back to readable source via source maps.

## Frontend/control-panel

If the control panel exists when this task is implemented, add browser Sentry instrumentation there too.

At minimum capture:

- uncaught application errors
- failed VibeEasy API interactions when they represent platform defects
- release/environment

If Session Replay is enabled, use conservative sampling and ensure sensitive screens/inputs are masked. Session Replay is not required to complete this task if the control panel is not yet present.

## Cloudflare observability

Enable/configure the relevant Worker logging/tracing support for beta operation and connect export to the selected backend without creating duplicate error capture paths.

Cloudflare-native request/binding tracing should be reused rather than manually wrapping every low-level call.

Add custom spans around VibeEasy product operations where they add semantic value.

Do not replace the Task 15 thin structured logger with Pino merely to integrate Sentry. Sentry/OTel consume the established telemetry contract; they do not redefine it.

## Alerts

Configure or document a minimal beta alert set for:

```text
new/high-severity platform exception
platform 5xx spike
workspace.ensure failure spike
deployment failure spike
maintenance/reconciliation repeated failure
MCP OAuth/auth failures when useful
```

Keep alerting intentionally small.

## Tests / verification

Prove at least:

- an unexpected platform exception is reported once with `release`, `error_code`, `error_id`, and `operation_id`
- expected domain errors are not reported as Sentry defects
- sensitive headers/tokens/content are absent from captured events
- source maps/release metadata are configured for production builds
- platform/customer-app failures remain separated

Use provider test hooks or a safe staging path; do not fabricate success by mocking the final integration contract if a real provider verification is feasible.

## Documentation impact

Update:

- `docs/architecture.md` for observability/error-reporting boundaries and customer-app separation
- `docs/local-development.md` for required local/deployed observability configuration
- `docs/platform-infrastructure.md` if long-lived provider/project/exporter resources are introduced

Document required secret names, not secret values.

## Verification

Run relevant focused tests/config validation, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No custom observability database.
- No self-hosted Sentry.
- No Grafana/Prometheus/Loki/Tempo stack.
- No product analytics implementation.
- No ingestion of arbitrary customer application logs into the VibeEasy platform Sentry project.
