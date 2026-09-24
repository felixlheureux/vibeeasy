# Task 49 — Protocol Error Schema Hardening

**Priority:** P0 — implement after Task 40

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: make the serialized VibeEasy error contract runtime-validated and machine-actionable without changing the meaning of existing error codes.

Expected size:

```text
- 2 tightly coupled boundaries: @vibeeasy/protocol + platform/auth response adapters
- 2 implementation milestones
- one public-contract failure model
- one reviewable PR-sized diff
```

If implementation expands into telemetry/event architecture, provider-specific error normalization, or diagnostic log querying, stop. Those are Tasks 50–52.

## Goal

Make every public VibeEasy error envelope conform to one canonical Zod schema and include stable machine-readable recovery guidance where applicable.

## Why now / dependency

Task 14 established the canonical error registry and Task 40 is currently hardening typed safe error details. This task must run **after Task 40** so it builds on the final landed error shape rather than competing with in-flight architecture changes.

This task is the public-contract prerequisite for Tasks 50–52: logs and diagnostic tools need stable `error_code`, `error_id`, `operation_id`, retry semantics, and recovery guidance.

## Required context

Read:

```text
- docs/architecture.md
- docs/agent-interface.md
- docs/code-architecture.md
- packages/protocol/src/errors.ts
- packages/protocol/src/index.ts
- apps/platform/src/errors.ts
- apps/platform/src/errors.test.ts
- apps/auth/src/index.ts
- completed Task 40 implementation/tests
```

Inspect current code before editing. If Task 40 already implemented part of this outcome, keep the correct implementation and fill only the remaining gaps.

## Current implementation / starting map

Today:

```text
packages/protocol/src/errors.ts
  - owns stable error code definitions
  - uses TypeScript `satisfies`
  - does not expose runtime Zod schemas for serialized public errors

apps/platform/src/errors.ts
  - normalizes internal errors
  - builds REST/MCP public error objects manually
  - serialized output is not validated against one protocol schema

apps/auth/src/index.ts
  - /ready currently returns raw Error.message on DB failure
```

The existing registry is good and remains authoritative. The gap is runtime contract enforcement at serialization boundaries.

## Locked decisions / invariants

```text
- existing ErrorCode values remain stable unless Task 40 intentionally changed them;
- messages/title/detail are human-readable, not compatibility contracts;
- codes/retry/next_action are machine-readable contracts;
- provider bodies, SQL, stack traces, secrets, tokens, raw causes, and internal IDs never enter public error responses;
- REST and MCP derive from the same canonical error definition;
- unknown exceptions become safe internal.unexpected;
- execution.outcome_unknown keeps inspect-before-retry semantics;
- do not use Zod inside every throw site or internal function call;
- validation happens at contract/serialization boundaries and in tests.
```

## Implementation decisions still open

```text
- exact `NextAction` enum names, provided they are stable, terse, and action-oriented;
- exact schema split between errors.ts and a small adjacent file;
- whether registry validation runs at module load in tests only or through a dedicated contract test.
```

## Scope

This task includes:

```text
- Zod schemas for public error/retry/recovery contracts;
- registry validation tests;
- schema-backed REST/MCP serialization;
- machine-readable next_action where useful;
- removal of raw DB error text from Auth /ready public responses.
```

### Expected to change

```text
packages/protocol/src/errors.ts
packages/protocol/src/index.ts
packages/protocol/src/*.test.ts
apps/platform/src/errors.ts
apps/platform/src/errors.test.ts
apps/auth/src/index.ts
```

### May change if required

```text
apps/auth tests covering /ready
Task-40-created safe error-detail types, only to compose with the final public schema
```

### Do not change in this task

```text
apps/platform/src/observability.ts event architecture
provider-specific adapter normalization
Sentry/OpenTelemetry exporters
Cloudflare log querying
the broader auth/session architecture
Task 40 implementation while it is in flight
```

# Implementation playbook

## Milestone 1 — Canonical runtime schemas for public errors

### Deliverable

`@vibeeasy/protocol` exports runtime schemas and inferred types for the stable public error contract.

### Implementation direction

Keep the existing `errors` registry as the semantic source of truth. Add Zod around the values that cross transport/process boundaries, conceptually:

```ts
RetrySchema
ReportingSchema // only if useful internally; do not expose reporting publicly
NextActionSchema
ErrorCodeSchema
PublicErrorSchema
ProblemDetailsSchema
```

`NextActionSchema` should represent recovery actions such as, where applicable:

```text
authenticate
reauthorize
correct_request
choose_different_name
retry_with_backoff
inspect_workspace_before_retry
```

Do not invent actions for errors that do not need one.

Validate that every registry entry has:

```text
valid status
valid retry value
valid reporting value
valid next_action when present
```

Preserve Task-40 typed safe public details if they exist; compose them into the schema instead of replacing them with an untyped `Record<string, unknown>`.

### Validate before continuing

Run focused protocol tests and typecheck.

Assert:

```text
- every ErrorCode is accepted by ErrorCodeSchema;
- invalid error codes/retry/next_action values fail schema validation;
- every registry entry is runtime-valid;
- execution.outcome_unknown retains inspect_first + inspect_workspace_before_retry or equivalent.
```

**Gate:** fix protocol contract failures before changing transport adapters.

## Milestone 2 — Enforce schemas at public response boundaries

### Deliverable

REST/MCP public errors are produced from the canonical protocol schema, and Auth readiness never exposes raw internal error text.

### Implementation direction

Update platform public-error construction so:

```text
VibeEasyError / normalized error
        ↓
canonical public error object
        ↓
PublicErrorSchema / ProblemDetailsSchema validation
        ↓
REST or MCP adapter serialization
```

Do not parse every internal error repeatedly; validate the object when it becomes a public serialized contract.

For Auth `/ready` failure, return only safe status/service/environment fields required by the readiness contract. Log/diagnostic detail belongs in internal observability, not the response body.

### Validate before continuing

Focused platform/auth tests must prove:

```text
- REST and MCP preserve the same code/retry/next_action semantics;
- public errors validate against protocol schemas;
- unknown errors serialize as internal.unexpected;
- raw causes/provider payloads/DB messages never appear publicly;
- Auth /ready does not reflect Error.message.
```

# Cross-cutting implementation rules

```text
- Zod is a boundary validator, not an internal control-flow mechanism;
- ErrorCode remains a compile-time union derived from the registry;
- no transport invents its own retry/recovery semantics;
- no generic error framework/package;
- no raw `Record<string, unknown>` public error details unless Task 40 already defines a safe typed bounded shape.
```

# Failure / recovery cases to implement

```text
- malformed registry definition fails deterministic tests;
- unknown exception becomes safe internal.unexpected;
- public serializer cannot emit an unknown retry/next_action value;
- readiness dependency failure never leaks internal message text.
```

# Tests

Required focused coverage:

```text
- protocol registry/schema contract tests;
- platform REST/MCP error parity tests;
- unknown-error redaction test;
- Auth /ready failure redaction test.
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/protocol typecheck
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm check
```

If the auth package does not expose one of the exact commands above, use its current package scripts and report the equivalent command.

# Documentation impact

Re-check:

```text
docs/architecture.md
docs/agent-interface.md
docs/code-architecture.md
```

Update only if the implemented public error/recovery contract changes durable semantics.

# Acceptance criteria

- [ ] canonical Zod schemas exist for serialized public VibeEasy errors;
- [ ] the static registry remains the single semantic source of truth;
- [ ] stable machine-readable `next_action` exists where recovery guidance is needed;
- [ ] REST and MCP serialize through the canonical contract;
- [ ] Auth `/ready` exposes no raw dependency error message;
- [ ] unsafe cause/provider/internal data cannot enter public envelopes through the generic path;
- [ ] focused validation and `corepack pnpm check` are green;
- [ ] no telemetry/provider-normalization work from Tasks 50–52 is pulled into this diff.

# Stop condition

Stop when public errors are schema-valid, machine-actionable, and safely serialized across current public boundaries.

# Non-goals

```text
- No typed telemetry event catalog.
- No stack/cause logging.
- No provider-wide error-normalization migration.
- No log query CLI.
- No Sentry/OTLP setup.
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
