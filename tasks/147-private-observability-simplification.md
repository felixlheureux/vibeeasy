# Task 147 — Private Observability Simplification — Parent Plan

**Priority:** P0 — execute before Phase H

**Status:** Completed through Tasks 148–149. The deterministic repository gate passed. Real-cloud failure injection was not run because this workspace has no cloud test configuration.

> **Parent plan — do not assign directly.**
>
> The current error/telemetry system correctly protects public responses, but private operator diagnostics have accumulated too much public-safety shaping: strict event validation, aggressive message redaction, bounded custom exception serialization, reporting-based capture suppression, and multiple fallback layers can hide the original failure. This refactor affects the whole Platform codebase and test suite, so it is split into focused executable children.

## Goal

Separate **public error sanitization** from **private operator observability** so REST/MCP responses remain strict and safe while private logs/Sentry/OTel preserve useful native exception identity, message, stack, cause chain, and correlation context with targeted credential redaction instead of broad diagnostic flattening.

## Why before Phase H

Phase H introduces D1, R2, Git, Sandbox, and PostgreSQL partial-failure/reconciliation paths. Those flows will be difficult to operate safely if the private logs hide the underlying provider/runtime failures.

Complete this gate before `36-development-d1-preview-state.md` / Tasks 84–87 so new cross-resource code is built on the simpler observability model rather than extending the current one.

## Core design

Two distinct boundaries:

```text
original thrown Error
        │
        ├── PRIVATE OBSERVABILITY
        │     native exception/cause/stack
        │     request/operation/project/provider/phase context
        │     targeted credential redaction
        │     Workers Logs / future Sentry / OTel
        │
        └── PUBLIC RESPONSE
              normalizeError()
              VibeEasy semantic error
              strict safe details
              REST/MCP problem/result
```

The public path stays defensive. The private path is diagnostic-first.

## Locked product invariants

```text
- public REST/MCP error contracts remain strict, stable, provider-neutral, and safe;
- public safe-details schemas remain the only structured details allowed across the wire;
- original exceptions must not be normalized away before private capture;
- private observability may retain native error type/message/stack/cause chain;
- private logs still must not intentionally include auth headers, cookies, access/refresh/session tokens, private keys, database passwords, provider credentials, full request bodies, prompts, customer source bodies, DB row contents, browser DOM/body dumps, or command output unless an owning feature explicitly logs a bounded safe derivative;
- redact known credentials/secret-bearing fields and known token formats; do not broadly erase SQL syntax, Git SHAs, arbitrary long hex values, paths, or ordinary words merely because they might resemble secrets;
- structured context/correlation remains: request_id, trace_id, operation_id, project_id, workspace_id, deployment_id, provider, phase/operation, attempt where useful;
- logging must be best-effort and must never replace the original product failure;
- private log validation must not discard the event merely because one diagnostic field is novel or malformed;
- compile-time typing is desirable; runtime rejection of operator evidence is not;
- provider adapters should preserve/wrap causes rather than converting them into opaque categorical strings too early;
- expected domain outcomes do not need exception capture when no real exception occurred;
- handled infrastructure/provider failures may be WARN with the actual exception;
- unexpected application failures are ERROR with the actual exception;
- do not introduce a generic logging framework, event bus, or new observability service package;
- Tasks 110–113 build Sentry/OTel/control-panel/alerts on this simpler private diagnostic model.
```

## Existing behavior to reconsider

Review, do not mechanically delete:

```text
apps/platform/src/observability.ts
  telemetryEvents runtime Zod rejection
  telemetry.invalid fallback
  Telemetry.capture() reporting suppression
  WeakMap capture deduplication
  custom exception flattening

apps/platform/src/errors.ts
  DiagnosticContext strict runtime schema
  redactDiagnosticString()
  serializeDiagnosticError()
  cause traversal/message/stack caps
  enrichError() WeakMap
  normalizeError() public semantics

packages/contracts/src/errors.ts
  reporting: expected|reportable
  cause policy
```

Important distinction:

```text
CausePolicy may still be useful for semantic/public error construction.
It must not be used to destroy the original private diagnostic evidence.

Reporting classification may still help severity/noise policy.
It must not suppress a real infrastructure exception solely because the public outcome is "expected".
```

## External best-practice basis to revalidate

Before implementation, check current authoritative guidance:

```text
OpenTelemetry exception semantic conventions
OpenTelemetry logs/exception guidance
Cloudflare Workers Logs structured logging guidance
Sentry JavaScript/Workers exception capture guidance
Cloudflare Workers privacy/logging behavior relevant to retained payloads
```

Use official docs/specs/source. Record concrete implementation consequences.

## Executable children

1. [`148-public-error-private-diagnostic-separation.md`](148-public-error-private-diagnostic-separation.md) — establish the simple private logging/error-capture model while preserving the existing public error contract.
2. [`149-observability-callsite-migration-and-regression.md`](149-observability-callsite-migration-and-regression.md) — migrate provider/application call sites and tests, remove obsolete suppressive machinery, and prove useful errors survive end to end without leaking known credentials.

## Parent completion condition

Task 147 is complete when Tasks 148–149 are complete and:

```text
- public REST/MCP errors remain unchanged except intentional compatible fixes;
- private logs retain the original useful exception/stack/cause for representative Sandbox, GitHub, auth/database, browser, and internal failures;
- known credentials/secrets are still redacted/not attached;
- unusual diagnostic values cannot silently discard the whole error event;
- provider/application call sites use one consistent simple logging/capture pattern;
- corepack pnpm check is green;
- current cloud failure diagnostics still capture useful evidence before cleanup;
- Tasks 110–113 can consume the simplified model without recreating exception serialization.
```

Do not implement this parent directly.
