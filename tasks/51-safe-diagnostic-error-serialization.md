# Task 51 — Safe Diagnostic Error Serialization

**Priority:** P0 — implement after Tasks 40, 49, and 50

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: preserve materially useful internal exception diagnostics without leaking unsafe data or logging the same failure repeatedly.

Expected size:

```text
- 2 tightly coupled boundaries: VibeEasyError diagnostic context + top-level telemetry capture
- 2 implementation milestones
- one diagnostic-serialization failure model
- one reviewable PR-sized diff
```

If implementation expands into broad provider-adapter rewrites, Sentry/OTLP, or log querying, stop. Task 52 and Task 16 own those concerns.

## Goal

Make reportable platform failures emit one bounded, redacted, queryable diagnostic record containing safe exception identity/context while preserving public error redaction.

## Why now / dependency

Tasks 14–15 established safe public errors and structured observability. Task 49 hardens the public error schema; Task 50 makes telemetry events typed. The remaining debugging weakness is that `platform.error` currently records little beyond `error_id` and `error_code`, which is safe but often insufficient to diagnose a failure quickly.

This task must run after Task 40 because Task 40 owns typed safe error details/boundaries currently in flight.

## Required context

Read:

```text
- docs/architecture.md
- docs/code-architecture.md
- apps/platform/src/errors.ts
- apps/platform/src/errors.test.ts
- apps/platform/src/observability.ts
- apps/platform/src/observability.test.ts
- current provider/runtime adapter error boundaries
- completed Tasks 49 and 50 implementations/tests
- completed Task 40 error-detail implementation
```

## Current implementation / starting map

Today:

```text
VibeEasyError
  code + cause

normalizeError(error)
  canonical public semantic error

Telemetry.capture(error)
  generates error_id
  logs platform.error for reportable errors
  intentionally does not serialize cause/message
```

This prevents leaks, but a reportable `internal.unexpected` often lacks enough safe evidence to identify the failing layer/callsite.

## Locked decisions / invariants

```text
- public REST/MCP errors remain safe and do not gain stack/cause/provider payloads;
- diagnostic context is internal telemetry only;
- error_id identifies one concrete failure occurrence;
- one propagated error is captured/logged once at the top-level platform boundary;
- nested layers enrich and rethrow; they do not catch-log-rethrow;
- diagnostic context is allowlisted and typed, never Record<string, unknown>;
- generic serializers never include request bodies, source code, prompts, stdout/stderr, cookies, Authorization, tokens, env values, SQL, or provider response bodies;
- logging/serialization failure must never replace the original application error.
```

## Implementation decisions still open

```text
- exact bounded message/stack lengths;
- exact safe exception field names, preferably compatible with OpenTelemetry exception conventions;
- exact context carrier/enrichment mechanism, provided it preserves the original error identity where practical;
- whether stack capture is enabled in all environments or bounded differently in production.
```

## Scope

This task includes:

```text
- typed internal DiagnosticContext;
- safe error enrichment across selected current boundaries;
- bounded/redacted exception serializer;
- richer typed platform.error telemetry emitted once;
- tests proving useful diagnostics and non-leak behavior.
```

### Expected to change

```text
apps/platform/src/errors.ts
apps/platform/src/errors.test.ts
apps/platform/src/observability.ts
apps/platform/src/observability.test.ts
small number of current provider/runtime boundary adapters used to prove enrichment
```

### May change if required

```text
small adjacent internal diagnostic types/helpers
Task-40-created safe error-detail helpers
```

### Do not change in this task

```text
public protocol error envelope semantics from Task 49
typed event architecture from Task 50 except adding the diagnostic fields needed by platform.error
all provider adapters across the repository
Cloudflare log-query tooling
Sentry/OTLP exporters
customer application log capture
```

# Implementation playbook

## Milestone 1 — Typed diagnostic context and safe exception serializer

### Deliverable

Internal errors can carry bounded, explicitly safe diagnostic context, and a single serializer converts unknown exceptions into a sanitized diagnostic shape.

### Implementation direction

Define a small allowlisted `DiagnosticContext`, conceptually containing fields such as:

```ts
interface DiagnosticContext {
  phase?: string;
  app_id?: string;
  workspace_id?: string;
  deployment_id?: string;
  provider?: string;
  provider_operation?: string;
  provider_request_id?: string;
  attempt?: number;
}
```

Use the final Task-40 typed IDs/shapes where available.

Extend `VibeEasyError` or add the smallest repository-consistent enrichment helper so boundaries can preserve context without creating unrelated wrapper hierarchies.

Create a safe exception serialization shape, preferably aligned where useful with:

```text
exception.type
exception.message
exception.stacktrace
```

Rules:

```text
- exception type/class name may be retained when bounded;
- message must be bounded and passed through explicit redaction/safety rules;
- stack must be bounded, sanitized, and contain no arbitrary attached objects;
- cause traversal maximum depth 2 or 3;
- do not serialize enumerable properties from arbitrary Error/provider objects;
- do not JSON.stringify arbitrary cause objects;
- unknown non-Error throws get a safe generic representation;
- serializer itself is non-throwing.
```

Do not assume every exception message is safe. Implement conservative redaction for obvious secrets/credentials and prefer dropping a questionable message over leaking it.

### Validate before continuing

Tests must prove:

```text
- safe Error type/message/stack survive within bounds;
- secrets/tokens/cookies/Authorization-like values are absent;
- arbitrary provider response objects are not traversed/serialized;
- cause depth is bounded;
- serializer never throws on hostile/circular/odd input;
- publicError/restError/mcpToolError output remains unchanged except intentional Task-49 fields.
```

**Gate:** diagnostic serializer tests must be green before adding boundary enrichment.

## Milestone 2 — Enrich at boundaries, capture once

### Deliverable

Top-level reportable error telemetry contains enough safe context to identify the failing operation without duplicate nested error logs.

### Implementation direction

Update the Task-50 `platform.error` event schema to accept the safe diagnostic fields owned by this task.

At selected existing volatile boundaries, enrich and rethrow rather than log. Prioritize only enough paths to establish and prove the pattern, for example:

```text
Cloudflare Sandbox/runtime boundary
GitHub provider boundary
DB/readiness boundary if currently represented through platform error flow
```

Do not migrate the entire repository in this task.

At `Telemetry.capture()` or the final response/protocol boundary:

```text
normalize semantic error
→ assign/reuse error_id
→ serialize safe diagnostic exception/context
→ emit one typed platform.error event if reportable
→ return error_id for public correlation
```

Expected/domain errors may remain low severity/no defect capture according to existing reporting classification.

Preserve the current duplicate-capture protection or improve it if Task 40 changed error wrapping behavior.

### Validate before continuing

Tests must prove:

```text
- one propagated reportable failure produces exactly one platform.error;
- nested span/boundary enrichment does not create repeated error events;
- platform.error contains error_id + error_code + correlation context + safe exception identity;
- provider/phase context is present when explicitly enriched;
- unsafe provider payload/source/output never appears;
- original thrown error/result semantics are preserved if telemetry serialization fails.
```

# Cross-cutting implementation rules

```text
- enrich low, capture high;
- do not log and rethrow at provider/domain layers;
- no arbitrary object spreading into diagnostic context;
- no generic JSON serialization of Error/cause/provider response objects;
- public and internal error shapes remain separate trust domains;
- diagnostic usefulness must not come from weakening redaction.
```

# Failure / recovery cases to implement

```text
- Error with circular/custom properties serializes safely;
- non-Error throw serializes generically;
- nested causes stop at configured depth;
- sanitizer failure does not replace the original application failure;
- same propagated error captured twice reuses the original error_id and does not duplicate defect logging.
```

# Tests

Required focused coverage:

```text
- safe exception serializer unit tests;
- secret/redaction tests;
- bounded cause/stack tests;
- single-capture regression tests;
- selected provider-context enrichment test;
- public error non-leak regression tests.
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
```

Update the durable internal error/observability rules if the implemented enrichment/capture contract changes them.

# Acceptance criteria

- [x] internal diagnostic context is typed and allowlisted;
- [x] reportable failures emit bounded safe exception identity/context;
- [x] arbitrary error/provider objects are never generically serialized;
- [x] public error responses remain redacted and schema-valid;
- [x] one propagated failure is defect-logged once;
- [x] selected provider/runtime boundaries demonstrate enrich-and-rethrow without duplicate logging;
- [x] serializer/logging failure cannot replace product behavior;
- [x] focused validation and `corepack pnpm check` are green.

# Stop condition

Stop when a reportable platform failure produces one useful, safe internal diagnostic event correlated to the public `error_id`.

# Non-goals

```text
- No diagnose CLI/log querying; Task 52 owns it.
- No migration of every provider adapter.
- No Sentry/OTLP exporter setup.
- No customer-app/source/stdout/stderr ingestion.
- No raw provider response capture.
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
