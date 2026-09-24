# Task 50 — Typed Telemetry Event Contracts

**Priority:** P0 — implement after Tasks 40 and 49

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: replace free-form platform telemetry events with a small typed, schema-validated event catalog that is safe by construction.

Expected size:

```text
- 2 tightly coupled boundaries: telemetry contract + current platform emitters
- 2 implementation milestones
- one logging-contract failure model
- one reviewable PR-sized diff
```

If the task expands into stack/cause serialization, Sentry/exporters, provider-wide instrumentation, or log-query tooling, stop. Those belong to Tasks 51–52 and Task 16.

## Goal

Make platform telemetry event names and fields compile-time checked, runtime sanitized, and non-throwing in production.

## Why now / dependency

Task 15 established structured observability context but still exposes `event: string` plus one broad `TelemetryFields` bag. Task 49 hardens the public error contract. This task turns internal telemetry itself into a stable operational contract before more product flows depend on it.

Task 40 must be complete first so this work uses the final architecture/error boundaries rather than racing them.

## Required context

Read:

```text
- docs/architecture.md
- docs/code-architecture.md
- apps/platform/src/observability.ts
- apps/platform/src/observability.test.ts
- current critical telemetry callsites
- completed Task 49 implementation/tests
- completed Task 40 architecture changes
```

If Auth Worker already has or gains an equivalent logger after Task 40, inspect it too, but do not force cross-worker package extraction unless duplication is real and small enough to justify it.

## Current implementation / starting map

Today `Telemetry` accepts:

```ts
info(event: string, fields?: TelemetryFields)
warn(event: string, fields?: TelemetryFields)
span(event: string, action: () => Promise<T>)
```

This provides one safe allowlist, but it still permits:

```text
misspelled event names
fields that are valid globally but nonsensical for a specific event
missing fields that should be mandatory for a specific event
ad-hoc event shape drift
```

The current sanitizer is valuable and should remain conceptually allowlist-first.

## Locked decisions / invariants

```text
- structured objects through Worker console methods remain the transport;
- no Pino or Node logging framework by default;
- telemetry is machine-first, not interpolated prose;
- customer source/stdout/stderr/browser output stays outside generic platform telemetry;
- logging must never make a healthy product request fail in production;
- invalid telemetry should fail loudly in tests/development and degrade safely in production;
- correlation semantics from Task 15 remain: request_id, trace_id, operation_id, error_id are distinct;
- capture/log an error once at the top-level boundary;
- event schemas are internal operational contracts, not public @vibeeasy/protocol contracts.
```

## Implementation decisions still open

```text
- whether event definitions remain inside platform or move to a tiny internal shared package if both Workers demonstrably need them;
- exact generic TypeScript mapping from event name to field schema;
- exact behavior for invalid telemetry in local/dev versus production.
```

Do not create `packages/observability` solely for aesthetic symmetry. Extract only if both Workers actually consume the same contract and the package remains tiny.

## Scope

This task includes:

```text
- a canonical event-name -> field-schema registry for current critical platform events;
- compile-time event-specific fields;
- runtime schema validation/sanitization;
- production non-throwing invalid-telemetry behavior;
- migration of current critical telemetry callsites to the typed contract.
```

### Expected to change

```text
apps/platform/src/observability.ts
apps/platform/src/observability.test.ts
current platform callsites that emit telemetry
```

### May change if required

```text
small internal observability files adjacent to observability.ts
apps/auth observability only if equivalent current functionality already exists and can share the same tiny contract cleanly
```

### Do not change in this task

```text
public error schemas from Task 49
exception stack/cause serialization
provider error mapping architecture
Cloudflare log query tooling
Sentry/OpenTelemetry exporter setup
broad instrumentation of every function
```

# Implementation playbook

## Milestone 1 — Define the typed event catalog and safe emitter

### Deliverable

Telemetry event names map to event-specific schemas/types rather than one free-form string + global field bag.

### Implementation direction

Create the smallest registry that covers current meaningful events, for example conceptually:

```ts
const telemetryEvents = {
  "workspace.ensure": z.object({
    app_id: AppIdSchema.optional(),
    duration_ms: z.number().nonnegative(),
    outcome: OutcomeSchema,
    error_code: ErrorCodeSchema.optional(),
  }),
  "workspace.ready": z.object({
    app_id: AppIdSchema,
  }),
  "workspace.checkpoint": z.object({
    app_id: AppIdSchema,
    duration_ms: z.number().nonnegative(),
    outcome: OutcomeSchema,
    error_code: ErrorCodeSchema.optional(),
  }),
  "platform.error": z.object({
    error_id: z.string(),
    error_code: ErrorCodeSchema,
  }),
} as const;
```

Exact schemas must reflect current code rather than this illustration.

Preserve canonical base/correlation context separately from event-specific fields.

`emit()` / `info()` / `warn()` / `span()` should become generically typed so invalid fields fail TypeScript.

Runtime behavior:

```text
test/local/dev:
  invalid event payload -> deterministic failure

production:
  invalid event payload -> never throw into product flow
  emit one minimal safe observability-contract violation event or drop with a bounded console warning
  never serialize the rejected values
```

Avoid recursion if the telemetry-contract violation event itself is invalid.

### Validate before continuing

Tests must prove:

```text
- misspelled event name is a TypeScript error or otherwise impossible through the typed API;
- event-specific required fields are enforced;
- unrelated allowed fields cannot be attached to the wrong event without an explicit schema decision;
- invalid runtime payload cannot leak rejected values;
- production-safe path does not throw.
```

**Gate:** event registry/emitter tests must be green before migrating callsites.

## Milestone 2 — Migrate current critical callsites

### Deliverable

Current platform critical operations use typed events and no longer rely on arbitrary event strings/field bags.

### Implementation direction

Migrate only existing meaningful events, prioritizing:

```text
request/MCP ingress where currently instrumented
workspace.ensure
workspace.checkpoint
workspace.exec metadata when already logged
platform.error
provider operation events that already exist
```

Do not add dozens of new events merely because the catalog exists.

Keep span semantics for duration-bearing operations. A span should emit one canonical completion/failure event rather than noisy start/complete pairs unless there is a concrete diagnostic need.

Remove obsolete generic event regex-only validation if the typed catalog supersedes it; retain any useful runtime identifier safety constraints.

### Validate before continuing

Run focused platform tests and confirm emitted JSON remains compatible with Cloudflare Workers structured logs.

# Cross-cutting implementation rules

```text
- telemetry schemas are internal, not public protocol surface;
- allowlist/sanitization remains mandatory even with Zod;
- generic helpers never accept arbitrary request/error/provider objects;
- no raw body, source, prompt, stdout, stderr, token, cookie, Authorization header, or arbitrary URL query in event payloads;
- no catch-log-rethrow duplication;
- no broad instrumentation campaign.
```

# Failure / recovery cases to implement

```text
- invalid event name/payload is caught deterministically in tests;
- production telemetry validation failure does not fail the user request;
- rejected unsafe values are not reflected in fallback logging;
- span failure preserves the original application error.
```

# Tests

Required focused coverage:

```text
- event-name typing/schema tests;
- event-specific field validation tests;
- production non-throwing fallback test;
- sensitive-field non-leak regression test;
- correlation propagation regression tests from Task 15 remain green.
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

# Documentation impact

Re-check:

```text
docs/architecture.md
docs/code-architecture.md
docs/local-development.md
```

Update only if durable logging/event conventions or developer workflows change.

# Acceptance criteria

- [ ] telemetry event names come from one typed catalog;
- [ ] event-specific fields are compile-time checked;
- [ ] runtime event payloads are schema-validated/sanitized;
- [ ] invalid production telemetry cannot break product execution;
- [ ] invalid telemetry fallback cannot leak rejected values;
- [ ] current critical telemetry callsites use the typed contract;
- [ ] existing correlation/redaction tests remain green;
- [ ] focused validation and `corepack pnpm check` are green.

# Stop condition

Stop when current critical platform telemetry is typed, schema-validated, safe, and non-throwing.

# Non-goals

```text
- No safe exception stack/cause serializer; Task 51 owns it.
- No diagnose CLI; Task 52 owns it.
- No Sentry/OTLP exporter setup.
- No logging framework dependency.
- No instrumentation of every service/function.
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
