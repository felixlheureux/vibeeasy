# Task 148 — Public Error / Private Diagnostic Separation

**Priority:** P0

## Task-size gate

One outcome: replace the current suppressive private error-capture pipeline with a simple native-exception diagnostic boundary while preserving the public REST/MCP error contract.

```text
- errors.ts + observability.ts + focused contracts/tests
- <=3 milestones
- one privacy/diagnostic fidelity model
- no repository-wide callsite migration yet
```

## Goal

Make private operator logging preserve the original exception, stack, and cause chain with correlation context and targeted credential redaction, independently from public `normalizeError()`/safe response shaping.

## Required context

Read:

```text
tasks/147-private-observability-simplification.md
tasks/143-diagnostic-evidence-integrity.md
tasks/50-typed-telemetry-event-contracts.md
tasks/51-safe-diagnostic-error-serialization.md
tasks/110-worker-otel-export-and-correlation.md
tasks/111-sentry-defect-capture-and-source-maps.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/errors.ts
apps/platform/src/observability.ts
packages/contracts/src/errors.ts
apps/platform/src/http/api.ts
apps/platform/src/mcp/server.ts
```

## Locked decisions

```text
- publicError/restError/mcpToolError remain strict and safe;
- normalizeError remains a public/product semantic mapper, not the private diagnostic serializer;
- private capture receives the original thrown value/error before public normalization;
- native Error stack/cause identity is preserved whenever runtime APIs expose it;
- target only known credential/secret material for redaction;
- do not redact SQL syntax, Git commit SHAs, ordinary filesystem paths, provider request IDs, or arbitrary 40+ character hex merely because they could look sensitive;
- do not reject/drop an operator error log because one context field fails a narrow regex/enum;
- logging failure never changes the returned product error;
- structured correlation/context fields stay bounded enough for operational safety, but unknown diagnostic fields may be omitted individually rather than rejecting the entire event;
- no raw request bodies, auth headers/cookies, customer source bodies, browser DOM, DB rows, prompts, or command output are attached by default.
```

## Research questions

Verify current official guidance:

```text
1. OpenTelemetry: recommended native exception recording/log fields and severity guidance for handled vs unhandled exceptions.
2. Cloudflare Workers Logs: structured JSON/error logging behavior and practical field-size/privacy considerations.
3. Sentry Workers/JS: recommended captureException usage and native cause/stack handling.
4. Which redaction should happen before logging versus via observability backend controls?
```

## Engineering proof obligations

Prove:

```text
- a representative nested Error → cause → root cause retains useful native messages and stacks in private capture;
- the same error produces the existing safe public semantic response;
- known Authorization/Cookie/token/private-key/database-password values are absent/redacted;
- SQL syntax, Git SHA, useful provider paths/request IDs, and ordinary provider error text survive private capture;
- an unusual/new provider diagnostic value cannot turn the error event into only telemetry.invalid or drop it;
- private capture can attach semantic error_code as metadata without replacing the original exception;
- capture failure/sink failure does not replace or mutate the product exception;
- expected pure domain errors with no underlying exception need not create noisy exception events;
- handled provider/runtime exceptions can still be logged/captured even when their public error code is an expected/retryable product outcome.
```

# Implementation playbook

## Milestone 1 — define the simple private diagnostic shape

### Deliverable

One small private log/capture API that accepts:

```text
event/severity
original error (optional)
correlation context
small structured operational fields
```

Prefer a boring API such as:

```ts
telemetry.warn("workspace.ensure.failed", { error, provider, phase })
telemetry.error("request.failed", { error, error_code })
```

Exact names may differ.

The implementation should safely serialize native errors for console/Workers Logs only as required by runtime behavior, but must not transform the error through the public semantic catalog first.

### Validate before continuing

Focused tests prove useful native exception fidelity and targeted redaction.

## Milestone 2 — decouple public error shaping

### Deliverable

Public response mapping remains independent:

```text
original error
→ private capture(original error)
→ normalizeError(original error)
→ public safe response
```

If `reporting` or `cause` metadata remains in contracts, document its exact public/product purpose. It may not be the gate that destroys private evidence.

### Validate before continuing

REST/MCP contract snapshots/tests remain stable while private capture contains richer evidence.

## Milestone 3 — remove obsolete suppressive internals owned by this boundary

Candidates to remove/simplify if no longer needed:

```text
serializeDiagnosticError custom flattening
broad redactDiagnosticString patterns
strict runtime Telemetry event rejection for error evidence
telemetry.invalid fallback for private error capture
reporting-based suppression of real infrastructure exceptions
duplicate cause WeakMap bookkeeping used only to reconstruct flattened exceptions
```

Do not remove code still needed by unrelated structured metrics/events without first migrating its caller in Task 149.

## Prohibited shortcuts

```text
- console.error(error) plus arbitrary request/body objects;
- disabling all redaction because logs are private;
- preserving public provider bodies in REST/MCP;
- keeping normalizeError as the first step of private capture;
- replacing strict schemas with JSON.stringify(anything) on the whole request/runtime object;
- adding a new logging framework/package;
- moving Sentry/OTel implementation from Tasks 110–111 into this task.
```

## Tests

```text
nested native error fidelity
safe public error unchanged
known credential redaction
SQL/Git SHA/provider diagnostic preservation
novel diagnostic field does not drop error
sink failure non-interference
handled provider error still privately visible
pure validation/domain error remains low-noise
```

## Verification

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm check:architecture
corepack pnpm check
```

## Acceptance criteria

- [ ] private capture preserves useful original exception identity/message/stack/cause;
- [ ] public REST/MCP error safety is unchanged;
- [ ] targeted credential redaction remains;
- [ ] broad diagnostic destruction/redaction is removed from the private path;
- [ ] novel diagnostic values cannot silently discard the whole error event;
- [ ] focused tests and full deterministic gate pass.

## Stop condition

Stop when the foundation is correct. Do not migrate every application/provider callsite here.

## Completion report

Report exactly:

```text
Implemented:
Private diagnostic model:
Public error contract proof:
Redaction policy:
Native exception/cause proof:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
