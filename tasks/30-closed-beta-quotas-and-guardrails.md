# Task 30 — Closed-Beta Quotas and Guardrails

**Priority: P0 — cost/safety blocker before inviting external users**

## Goal

Add deliberately small, enforceable limits that protect the closed beta from accidental runaway agent loops and provider cost explosions without building a billing or usage-metering product.

This task is about **hard safety boundaries**, not monetization.

## Beta policy

Choose conservative defaults appropriate for ~20–30 technical testers and make them configuration, not scattered constants.

At minimum define limits for:

```text
projects per user
active browser sessions per user/app
concurrent/queued deployments per app/user
workspace command timeout
workspace command output size
browser event/result size
semantic-code result size
provider-backed ephemeral resource age
development DB snapshot bytes
development DB export/import/transfer duration
retained development DB snapshot count/age
```

Where Sandbox concurrency is already serialized per app by `AppCoordinator`, preserve that invariant rather than adding a competing concurrency system.

## 1. One authoritative quota policy

Create a small platform policy/config module that owns beta limits.

Do not add a generic feature-flag/entitlements framework.

Values that need deploy-time tuning may come from Worker vars, but validation/defaulting must be centralized and typed. Regenerate Wrangler types when bindings change.

## 2. Project creation limit

Before provisioning GitHub, enforce the project-count limit through durable platform state.

Requirements:

- archived/tombstoned project counting policy is explicit;
- concurrent creates cannot race past the limit materially;
- denial is a canonical expected error with `after_user_action` or `never` semantics as appropriate;
- no GitHub repository is provisioned for a request rejected by quota.

Use PostgreSQL/transactional claiming where required; do not perform a count check followed by an unprotected external create.

## 3. Browser-session limit

Enforce a small number of active Browser Run sessions.

Prefer reuse of an existing healthy app browser session over silently creating many duplicates where the public semantics allow it.

If the limit is reached, return a useful canonical error rather than killing a random active session.

Task 34 provides stale-session cleanup.

## 4. Deployment concurrency

Prevent agent loops from queueing unlimited builds.

At minimum:

```text
one executing deployment per app
bounded queued deployment count per app/user
```

Define what happens when a newer deployment intent arrives while one is running. For beta, rejecting with a safe retry/user-action signal is preferable to building a complex supersession scheduler unless existing workflow semantics make cancellation simple and correct.

Do not conflate idempotent retry of the same deployment with a new deployment request.

## 5. Execution and output bounds

Review all expensive/large agent surfaces and make bounds explicit:

```text
workspace.exec timeout
stdout/stderr max bytes/lines
workspace.logs max bytes/lines
file read/write existing 1 MiB contract
browser inspect event count/text size
screenshot dimensions/size where controllable
code outline/reference/diagnostic limits
development DB snapshot export/import size
```

Return:

```text
truncated
next_cursor when applicable
known/unknown execution outcome
```

Never truncate silently in a way that changes retry semantics.

## 6. Development DB snapshot bounds

Task 36 introduces checkpointed logical D1 snapshots stored in platform-owned object storage. Bound them explicitly.

At minimum configure:

```text
max_snapshot_bytes
max_export_duration
max_import_duration
max_transfer_duration
max_retained_snapshots_per_app or equivalent age policy
```

Requirements:

- size must be checked before/while upload where practical;
- an oversized checkpoint fails with a canonical expected error instead of partially succeeding silently;
- failed/aborted uploads do not accumulate without Task 34 reconciliation;
- limits are measured on trusted platform-side metadata, not values supplied by customer code;
- customer SQL/data never enters quota telemetry.

This is a beta safety guardrail, not a pricing limit.

## 7. Provider-operation timeouts

Provider calls that can hang agent/product operations need bounded request time and semantic error mapping.

Review at least:

```text
GitHub provisioning/token operations
Sandbox ensure/hydration
Browser Run session creation
development DB export/import/object transfer
D1 production provisioning/migration calls
Workers for Platforms stage/activation
production health checks
```

Respect provider retry/rate-limit metadata. Do not retry aggressively just because a timeout exists.

## 8. Telemetry

Emit low-cardinality structured events for guardrail hits:

```text
quota.project_limit
quota.browser_limit
quota.deployment_limit
quota.dev_db_snapshot_limit
execution.output_truncated
execution.timeout
```

Do not include source/command output/customer content/database rows in quota telemetry.

These expected denials should not become noisy Sentry defects.

## 9. Tests

Use real PostgreSQL where durable claims/counts are involved.

Prove:

- concurrent project creates cannot bypass the configured cap;
- rejected create performs no provider provisioning;
- browser session cap is enforced/reusable according to contract;
- deployment queue/execution limit is race-safe;
- command timeout retains `unknown` execution semantics when appropriate;
- all large outputs expose explicit truncation;
- development DB snapshot size/time limits fail cleanly and do not report checkpoint success;
- invalid quota configuration fails startup/config generation clearly;
- expected quota errors map consistently through REST and MCP;
- guardrail hits are not reportable platform defects.

## Documentation impact

Update:

- `docs/architecture.md` for beta guardrail/limit semantics where durable;
- `docs/local-development.md` for configurable limit vars;
- `docs/platform-infrastructure.md` only if provider account-level limit assumptions matter.

Do not create a pricing/plan document.

## Verification

Run focused concurrency/output tests plus:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Acceptance criteria

- project/browser/deployment runaway paths are bounded;
- command and result sizes are bounded everywhere relevant;
- Task 36 development DB snapshot size/duration/retention are bounded;
- quota checks are race-safe where provider resources/cost are involved;
- configuration has one source of truth;
- REST/MCP expose the same semantic errors;
- quota denials do not create Sentry defect noise;
- no billing/entitlements system is introduced.

## Non-goals

- No payments or subscription plans.
- No per-token/model metering.
- No detailed customer usage dashboard.
- No dynamic rate-plan engine.
- No public abuse-prevention system beyond what the closed beta needs.
