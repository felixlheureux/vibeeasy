# Task 143 — Diagnostic evidence integrity and error-causality preservation

**Priority:** P0

**Status:** Completed 2026-09-29. The first pass fixed capture/diagnose transport integrity; the reopened pass added catalog-enforced cause policy and migrated operational wrappers.

**Current private diagnostic policy:** Tasks 147–149 supersede this task's strict private serializer, rich-event rejection fallback, and reporting-based exception suppression. Public safe error contracts and cause policy remain. Active behavior is documented in `docs/architecture.md` and `docs/code-architecture.md`.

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


## Reopened finding — VibeEasyError must enforce cause policy

The remaining defect is upstream of telemetry: callers can still write:

```ts
catch {
  throw new VibeEasyError("preview.unavailable");
}
```

Once that happens, no observability or diagnose code can recover the provider exception. This is currently present in Browser Run/runtime paths and is the same class of defect that made Task 141 difficult to diagnose.

This must not remain a convention.

### Required catalog-level policy

Add an explicit cause policy to the canonical error catalog, conceptually:

```ts
export const CausePolicySchema = z.enum(["required", "optional", "forbidden"]);

export const errors = {
  "request.validation_failed": {
    cause: "optional",
    // existing public semantics...
  },
  "project.not_found": {
    cause: "forbidden",
    // existing public semantics...
  },
  "preview.unavailable": {
    cause: "required",
    // existing public semantics...
  },
  "workspace.unavailable": {
    cause: "required",
  },
  "workspace.outcome_unknown": {
    cause: "required",
  },
  "auth.unavailable": {
    cause: "required",
  },
  "browser.outcome_unknown": {
    cause: "required",
  },
  "deployment.failed": {
    cause: "required",
  },
  "internal.unexpected": {
    cause: "required",
  },
} as const;
```

The exact policy for every code must be reviewed from actual semantics; do not mechanically mark all `reportable` errors as required. The distinction is whether the error code represents a failure being semantically wrapped versus a first-class domain condition.

### Compile-time constructor enforcement

`VibeEasyError` options must be derived from the selected code's catalog policy.

Conceptually:

```ts
type CausePolicy<C extends ErrorCode> = (typeof errors)[C]["cause"];

type ErrorOptions<C extends ErrorCode> =
  CausePolicy<C> extends "required"
    ? { cause: unknown; details?: SafeDetailsFor<C>; diagnostic?: DiagnosticContext }
    : CausePolicy<C> extends "forbidden"
      ? { cause?: never; details?: SafeDetailsFor<C>; diagnostic?: DiagnosticContext }
      : { cause?: unknown; details?: SafeDetailsFor<C>; diagnostic?: DiagnosticContext };

constructor<C extends ErrorCode>(
  code: C,
  ...args: CausePolicy<C> extends "required"
    ? [options: ErrorOptions<C>]
    : [options?: ErrorOptions<C>]
)
```

The implementation can use an equivalent generic/factory shape if TypeScript constructor inference becomes awkward, but the call-site guarantee is mandatory:

```text
new VibeEasyError("preview.unavailable")
→ compile error

new VibeEasyError("preview.unavailable", { cause: error })
→ valid

new VibeEasyError("project.not_found")
→ valid
```

### Runtime/schema enforcement

Compile-time enforcement is not sufficient because errors can be constructed through casts, JS, or dynamic code. Validate the policy at runtime inside the constructor/factory:

```text
required + missing cause
→ fail loudly in test/development
→ in production preserve the original failure path without leaking data and emit the smallest safe invariant violation possible

forbidden + cause supplied
→ fail deterministic tests; do not silently accept an architecture smell
```

Do not let runtime policy validation recursively produce another `VibeEasyError`.

### Operational codes should not be dual-purpose

If one public code is currently used both as:

```text
A. a wrapper around an underlying provider/runtime failure
B. a causeless domain condition
```

resolve that ambiguity deliberately.

Preferred order:

1. If B is really an internal invariant failure, keep the public semantic code and provide a stable internal cause, e.g. `new Error("browser_page_missing")`.
2. If B is a genuine distinct domain condition, use/create the correct domain code instead of weakening the cause policy.
3. Do not mark an operational wrapper `cause: optional` merely because existing call sites lost the cause.

Stable synthetic internal causes must be low-cardinality identifiers/messages, not page content, URLs with tokens, source, provider response bodies, or user input.

### Initial cause-required candidates

Review and strongly prefer `required` for:

```text
workspace.unavailable
workspace.outcome_unknown
auth.unavailable
source.unavailable
preview.unavailable
browser.outcome_unknown
deployment.failed
provider.rate_limited
internal.unexpected
```

`execution.outcome_unknown` should also require a cause whenever VibeEasy itself constructs it from a timeout/interrupted operation. If there is a legitimate direct domain construction, split or model that explicitly rather than weakening the invariant.

### App-wide migration

After the schema is in place, TypeScript should identify the real migration surface automatically.

Audit both `apps/platform` and `apps/auth`; fix every cause-required construction.

Provider/runtime boundary pattern:

```ts
try {
  return await providerCall();
} catch (error) {
  throw new VibeEasyError("preview.unavailable", {
    cause: error,
    diagnostic: {
      provider: "cloudflare",
      phase: "browser.attach",
    },
  });
}
```

Where the raw provider error may contain unsafe page/source/user content, **do not simply discard it**. Preserve a safe cause identity instead:

```text
provider error
→ extract safe categorical classification/type at adapter boundary
→ optionally wrap with a stable internal cause
→ typed DiagnosticContext
→ VibeEasyError with required cause
```

The rule is not 'always retain raw provider message'. The rule is 'never erase causality'.

### Architecture regression

Add an automated architecture/type regression so this cannot drift again.

Required proof:

- Type-level tests (`tsd`, `expectTypeOf`, or repository-consistent compile fixtures) show cause-required codes cannot be constructed without `cause`.
- Cause-forbidden domain codes reject `cause`.
- `normalizeError(unknown)` still creates `internal.unexpected` with the original unknown error as cause.
- Provider adapters wrap failures with causes or typed safe surrogate causes.
- No broad lint regex is the sole enforcement; the constructor/catalog type system is authoritative.

An AST/architecture check may additionally flag `catch { throw new VibeEasyError(...) }` at volatile boundaries, but it is defense-in-depth, not the primary enforcement mechanism.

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

- [x] No public `error_id` is returned unless a safe diagnostic occurrence was accepted for emission.
- [x] Telemetry validation/sink failure remains non-throwing and produces no dangling correlation ID.
- [x] Same successfully captured error produces exactly one occurrence and reusable ID.
- [x] Expected/domain failures without occurrence policy do not receive meaningless IDs.
- [x] Rich diagnostic rejection has one minimal safe fallback path when possible.
- [x] Task-141 provider fields survive telemetry → diagnose model → plain/JSON output.
- [x] Provider cause identity survives semantic wrapping within explicit bounds/redaction.
- [x] No arbitrary provider/error object serialization is introduced.
- [x] Canonical error definitions declare a reviewed cause policy and `VibeEasyError` enforces it at compile time and runtime.
- [x] Cause-required operational errors cannot be constructed without preserving a real or safe surrogate cause.
- [x] Cause-forbidden domain errors cannot accidentally accumulate provider causes.
- [x] `apps/platform` and `apps/auth` cause-required call sites are migrated; Browser Run attach/open/screenshot/provider paths no longer use causeless wrappers.
- [x] Type/architecture regression proves causeless operational wrappers cannot be reintroduced.
- [x] Small directly related evidence-loss catch sites are corrected or split into focused follow-ups.
- [x] Focused tests, architecture checks, and `corepack pnpm check` pass.

## Stop condition

Stop when diagnostic occurrence IDs are truthful, `VibeEasyError` makes cause preservation an enforced catalog/type invariant, and typed error causality survives end-to-end across current platform/auth provider boundaries. Do not expand into Sentry, OTel exporters, alerting, customer runtime logs, or a logging-framework migration.

## Completion report

Report: capture contract before/after; dangling-ID cases removed; fallback behavior; expected-error ID policy; cause-chain preservation; provider fields preserved; diagnose plain/JSON proof; evidence-loss catch sites fixed; tests/checks; docs updated; follow-ups.
