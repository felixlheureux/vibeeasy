# Task 17 — Pre-Beta Observability Validation

**Priority: P1 — final pre-beta release gate; implement only after Task 16 and the critical beta product flows exist**

## Sequencing

This is intentionally a late validation task.

Do not interrupt normal product implementation to run it before the Sandbox, MCP/REST, deployment, maintenance, and control-panel paths that it is supposed to validate exist.

Tasks 14 and 15 are the early architectural foundation. Task 16 wires the external observability backend once the major product paths are present. This task is the final integrated observability gate immediately before inviting private-beta users.

## Goal

Prove that VibeEasy is diagnosable under realistic beta failures before inviting external testers.

This is a validation task. It should exercise the canonical error model, correlation context, structured logs, Sentry/reporting path, and critical product flows together.

## Required scenarios

Run realistic staging/real-cloud checks covering at least:

### Workspace startup failure

Force or safely simulate a real `workspace.ensure` failure at a provider/runtime boundary.

Verify:

- caller receives a safe canonical error code
- response includes an `error_id` and `operation_id`
- Sentry contains one reportable platform issue/event when appropriate
- trace/logs identify where startup failed
- no secrets/provider payloads leak publicly or into unsafe telemetry fields

### Exec timeout / unknown outcome

Exercise a command whose execution may outlive the request timeout.

Verify:

- result remains `execution_outcome: "unknown"` (or canonical equivalent)
- agent-facing retry semantics are `inspect_first`
- telemetry does not falsely classify it as a known failed command
- raw output is not copied into platform error telemetry by default

### Deployment failure

Cause a controlled deployment failure at a meaningful stage (build, provision, upload, or healthcheck).

Verify:

- durable deployment state records failure
- previous active production deployment remains live
- `operation_id`, `deployment_id`, and `error_id` correlate across logs/reporting
- human-facing error is safe and useful
- internal trace identifies the failing stage

### Expected error noise

Exercise expected failures such as validation/auth/not-found/conflict where practical.

Verify these do not create Sentry defect noise.

### Customer-app failure separation

Cause a generated/customer app browser/runtime error.

Verify it is available through app/agent observability where applicable but is not grouped as a VibeEasy platform defect in the platform Sentry project.

## Operator runbook

Document a very short beta-debugging workflow for the maintainer:

```text
1. Get project/app name or error reference from tester.
2. Resolve to app_id/error_id/operation_id.
3. Inspect Sentry issue/trace and Cloudflare structured logs.
4. Identify failing VibeEasy stage/provider operation.
5. Confirm durable state in PostgreSQL when relevant.
```

Do not create a giant operations manual. The goal is that a beta report such as “preview failed” can be investigated quickly.

## Beta release gate

Do not consider the private beta observability-ready unless all of the following are demonstrated:

- reportable platform exception reaches Sentry with readable source and release SHA
- `error_id` can be used to find the failure
- `operation_id` correlates the logical operation across meaningful boundaries
- critical workspace/deployment traces are understandable
- expected errors do not flood Sentry
- redaction tests pass
- customer-app failures remain separated from platform failures
- alerts for critical platform failures are active/tested or explicitly verified through the selected notification path

## Documentation impact

Update the relevant active docs/runbook location without creating a second implementation-status source. Keep this task as the temporary validation checklist; durable invariants belong in active docs.

## Verification

Run the real/staging checks required above plus:

```bash
corepack pnpm check
```

Record exact pass/fail/skipped results in the task completion report.

## Non-goals

- No product analytics/funnel system.
- No comprehensive SLO program.
- No custom metrics warehouse.
- No new observability vendor evaluation unless the selected integration proves unusable.
