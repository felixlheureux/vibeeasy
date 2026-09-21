# Task 14 — Canonical Error Contract

**Priority: P1 — pre-beta release blocker**

## Goal

Define one stable VibeEasy error model that REST, MCP, the future control panel, Workflows, and observability all consume without duplicating semantics.

Error codes are contracts. Human-readable messages are not.

This task establishes the contract only. Do not add Sentry or broad telemetry instrumentation here.

## Required invariants

Every VibeEasy domain/public error must have one canonical definition with:

- stable machine-readable `code`
- default human-safe title/detail
- HTTP status mapping when exposed through REST
- explicit retry classification
- reporting classification (`expected` vs reportable platform failure)

Use retry semantics that can represent at least:

```text
never
safe
backoff
inspect_first
after_user_action
```

Preserve the existing `workspace.exec` rule: if a command may have started before timeout, the outcome is unknown and callers must inspect state before retrying side-effectful work.

## Public vs internal information

Public errors may include safe fields such as:

```text
code
error_id
operation_id
retry
next_action
```

Do not expose provider response bodies, stack traces, SQL, secrets, tokens, internal resource IDs, or arbitrary causes.

Provider-specific failures should normally map to VibeEasy semantic errors. Keep provider details in internal safe context rather than making provider names part of the stable public error namespace.

## REST mapping

REST error responses must use one canonical adapter. Prefer RFC 9457 `application/problem+json` semantics with VibeEasy extension fields for `code`, `operation_id`, `retry`, and `next_action`.

Do not hand-build unrelated error envelopes in individual routes.

## MCP mapping

MCP tools must map the same underlying VibeEasy error definition into tool failures without reimplementing retry/business semantics.

Normal domain/tool failures are not MCP protocol failures.

## Suggested ownership

Keep shared public error primitives small and cross-runtime, likely under `packages/protocol` when both REST/MCP/dispatch or future clients need them. Keep platform-only construction/cause handling in the platform app.

Do not turn `packages/protocol` into a generic platform business-logic package.

## Minimum initial error families

Cover the currently implemented/queued product paths, including at least:

```text
auth.*
request.*
app.*
workspace.*
execution.*
source.*
preview.*
deployment.*
capability.* when the capability surface exists
provider.rate_limited or equivalent normalized transient provider failure
internal.unexpected
```

Do not invent codes for hypothetical features solely to fill the namespace.

## Tests

Add focused tests proving:

- every exported/public error code has exactly one definition
- every public error has retry semantics
- every REST-exposed error has an HTTP status
- REST and MCP preserve the same code/retry semantics from the same underlying error
- unknown exceptions become a safe `internal.unexpected` response
- internal causes/provider payloads are not exposed publicly
- `execution.outcome_unknown` remains distinguishable from known failure/completion

## Documentation impact

Re-check and update `docs/architecture.md` because this establishes a public cross-transport error contract and retry semantics.

## Verification

Run focused protocol/platform tests first, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No Sentry integration.
- No OpenTelemetry exporter setup.
- No product analytics.
- No custom observability backend.
- No provider-generic cloud abstraction.
