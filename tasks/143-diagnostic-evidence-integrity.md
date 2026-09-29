# Task 143 — Diagnostic evidence integrity and error-causality preservation

**Priority:** P0

## Task-size gate

One dominant outcome:

> When VibeEasy returns a diagnostic correlation ID, that ID must identify a retrievable, bounded, safe diagnostic occurrence, and typed provider/runtime evidence must survive the full path to `pnpm diagnose`.

This is a corrective follow-up to completed Tasks 50–52. It does not replace Tasks 110–113 and does not add customer-application log ingestion.

## Why now

Task 141 exposed a project-wide debugging weakness while chasing a low-frequency Cloudflare Sandbox failure. Waiting for that provider fault to recur is not an effective test when the diagnostic pipeline itself can lose the evidence.

Known concrete failures:

- `Telemetry.capture()` can allocate and return an `error_id` even when no queryable `platform.error` record was emitted.
- Production telemetry validation/sink failures are intentionally swallowed so observability cannot break product execution, but `capture()` still returns the candidate ID.
- Expected/domain errors may receive an `error_id` even when reporting policy intentionally suppresses `platform.error`.
- Task 141 emits safe fields such as `provider_failure_kind`, `sandbox_reason`, `retry_after_ms`, `remaining_ms`, and `phase_duration_ms`, but `scripts/diagnose` currently drops them.
- Semantic wrapping can make an operator see `internal.unexpected` or `VibeEasyError` while the useful provider cause/context is difficult or impossible to recover.

Do not reproduce rare cloud failures merely to compensate for a lossy diagnostic pipeline. Prove this task with deterministic fault injection.

## Required context

Read `AGENTS.md`, `docs/code-architecture.md`, `docs/testing.md`, Tasks 50–52 and 141, `apps/platform/src/errors.ts`, `apps/platform/src/observability.ts`, `apps/platform/src/mcp/runner.ts`, `apps/platform/src/http/api.ts`, and `scripts/diagnose/**`.

## Locked invariants

- Public REST/MCP errors remain provider-neutral and leak no stack/provider payload.
- `error_id` is optional. Returning no ID is better than returning a dangling ID.
- If an `error_id` is returned, one safe queryable diagnostic occurrence must have been accepted for emission for that ID.
- One propagated failure is captured once at the response/protocol boundary.
- Lower layers enrich and rethrow; they do not log-and-rethrow.
- Diagnostic context is typed and allowlisted.
- Never serialize arbitrary provider objects, request bodies, source, prompts, stdout/stderr, cookies, Authorization, tokens, env values, SQL, or query strings into generic telemetry.
- Telemetry failure never replaces the original product error.
- Defect reporting policy and diagnostic-correlation policy are separate concerns.
- `pnpm diagnose` must preserve every safe diagnostic field the platform intentionally emits.
- No new logging framework dependency.

## Architecture decision

Keep these concepts separate:

```text
public error semantics
→ code/title/detail/retry/next_action

diagnostic occurrence
→ one safe queryable record + optional error_id

defect reporting policy
→ expected vs reportable; controls severity/export/escalation
```

A caller-visible `error_id` must be evidence-backed.

## Milestone 1 — Make capture IDs truthful

Current `Telemetry.capture(error)` allocates an ID before it knows whether the diagnostic event was accepted. Refactor the internal emitter so capture can observe a non-throwing status such as `emitted | rejected | sink_failed`.

Preferred behavior:

```text
reportable failure
→ allocate candidate error_id
→ build rich safe platform.error
→ validate + emit

rich record emitted
→ cache capture identity
→ return error_id

rich record rejected
→ attempt one minimal independently safe fallback occurrence

fallback emitted
→ cache identity
→ return error_id

no occurrence emitted
→ return undefined
→ preserve original product error
```

Expected/domain errors with no diagnostic-occurrence policy should return no `error_id`.

The fallback must not recursively reuse the invalid payload. It may contain only independently safe values: `error_id`, `error_code`, known-good base correlation IDs, and a safe exception type/provider/phase only when already independently validated.

If the sink throws, do not pretend a record exists.

Duplicate capture semantics:

- same successfully captured propagated error twice → one event and same ID;
- failed first capture → do not cache a dangling ID; a later boundary may attempt capture again.

Update REST/MCP callers to accept `string | undefined`. Do not invent placeholder IDs.

## Milestone 2 — Preserve typed causality end-to-end

Update `scripts/diagnose/types.ts`, `model.ts`, `render.ts`, and focused diagnose tests so current `platform.error` context is not silently discarded.

Carry through at least:

```text
provider_failure_kind
sandbox_reason
retry_after_ms
remaining_ms
phase_duration_ms
```

Plain output should expose these fields concisely, for example:

```text
Provider: cloudflare / sandbox.ensure
Failure: not_started (container_starting)
Attempt: 4
Retry after: 250ms
Remaining budget: 0ms
Phase: workspace_ensure.container_admission
Phase duration: 30000ms
```

JSON output must retain the same structured fields.

Review `serializeDiagnosticError()` and provider wrappers. A semantic wrapper such as `new VibeEasyError("workspace.unavailable", { cause: providerError })` is correct only if the diagnostic record still preserves the bounded safe provider cause type/message.

Provider-specific details must be explicitly extracted into typed categorical fields at adapter boundaries. Never spread or JSON-stringify arbitrary provider errors.

## Milestone 3 — Deterministic integrity proof

Do not depend on Cloudflare producing a rare failure.

Required tests:

1. Rich valid diagnostic → exactly one `platform.error`, capture returns ID, diagnose finds it, provider/cause fields survive.
2. Rich diagnostic validation failure → one minimal safe fallback occurrence when possible; rejected values absent.
3. Sink throws → original product semantics unchanged and capture returns `undefined`.
4. Expected/domain error without occurrence policy → no meaningless `error_id`.
5. Same successfully captured error twice → one event and same ID.
6. Failed first capture → no cached dangling ID.
7. In-memory event containing every current Task-141 field survives normalize → report → plain render → JSON render.
8. Synthetic provider error wrapped by `VibeEasyError` preserves bounded cause/root-cause identity while credentials/arbitrary properties remain absent.

## Focused repository audit

Search for `catch`, `normalizeError`, `new VibeEasyError`, `telemetry.capture`, `console.error`, `console.warn`, and generic `throw new Error` sites. Fix only directly related evidence-loss cases:

- provider/runtime error replaced without `cause`;
- correctness-affecting failure caught and silently ignored;
- typed provider classification discarded before capture;
- `internal.unexpected` introduced before the top-level capture boundary;
- public diagnostic ID created without occurrence evidence.

If a subsystem needs a larger recovery redesign, create a focused follow-up instead of expanding Task 143.

## Logging policy

```text
info  → successful lifecycle/operational milestones
warn  → expected/recoverable degraded conditions worth operational evidence
error → reportable failure occurrence
```

Do not log the same propagated exception at every layer. Use enrich-low → capture-once. Retry attempts may emit typed lifecycle events, but not duplicate final stacks.

## Cloudflare best practices

Keep Workers structured console events small and machine-oriented: stable event names, bounded strings, low-cardinality categorical fields, and correlation IDs. Do not emit giant exception JSON or customer/runtime content.

VibeEasy can synchronously guarantee only that an ID is returned after its typed emitter/sink accepted the occurrence. Do not claim synchronous durability in Cloudflare Observability storage/querying.

## Verification ladder

```bash
corepack pnpm exec vitest run apps/platform/src/observability.test.ts apps/platform/src/errors.test.ts tests/diagnose.test.ts tests/diagnose-cloudflare-adapter.test.ts tests/diagnose-target.test.ts
corepack pnpm check:architecture
corepack pnpm check
```

No rare real-cloud provider failure is required to pass this task.

## Acceptance criteria

- [ ] No public `error_id` is returned unless a safe diagnostic occurrence was accepted for emission.
- [ ] Telemetry validation/sink failure remains non-throwing and produces no dangling correlation ID.
- [ ] Same successfully captured error produces exactly one occurrence and reusable ID.
- [ ] Expected/domain failures without occurrence policy do not receive meaningless IDs.
- [ ] Rich diagnostic rejection has one minimal safe fallback path when possible.
- [ ] Task-141 provider fields survive telemetry → diagnose model → plain/JSON output.
- [ ] Provider cause identity survives semantic wrapping within explicit bounds/redaction.
- [ ] No arbitrary provider/error object serialization is introduced.
- [ ] Small directly related evidence-loss catch sites are corrected or split into focused follow-ups.
- [ ] Focused tests, architecture checks, and `corepack pnpm check` pass.

## Stop condition

Stop when diagnostic occurrence IDs are truthful and typed error causality survives end-to-end. Do not expand into Sentry, OTel exporters, alerting, customer runtime logs, or a logging-framework migration.

## Completion report

Report: capture contract before/after; dangling-ID cases removed; fallback behavior; expected-error ID policy; cause-chain preservation; provider fields preserved; diagnose plain/JSON proof; evidence-loss catch sites fixed; tests/checks; docs updated; follow-ups.
