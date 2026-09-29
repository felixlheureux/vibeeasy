# Task 149 — Observability Callsite Migration and Regression

**Priority:** P0

## Task-size gate

One outcome: migrate the Platform codebase to the Task-148 private diagnostic model and remove obsolete error-squashing patterns without changing product behavior.

Because this touches many callsites, treat it as one mechanical migration over one established API. If implementation reveals multiple independently meaningful domain redesigns, split those domains rather than expanding this task.

## Goal

Make representative Platform failures across Sandbox/workspace, GitHub, auth/database, browser, deployments/current domains, and HTTP/MCP boundaries emit useful private diagnostics through the one Task-148 path while keeping public behavior/tests stable.

## Required context

Read:

```text
tasks/147-private-observability-simplification.md
tasks/148-public-error-private-diagnostic-separation.md completion report
docs/code-architecture.md
docs/testing.md
apps/platform/src/observability.ts
apps/platform/src/errors.ts
apps/platform/src/http/api.ts
apps/platform/src/mcp/server.ts
apps/platform/src/sandbox/**
apps/platform/src/browser/**
apps/platform/src/github/**
apps/platform/src/projects/**
tests/cloud/fixtures.ts
scripts/diagnose.ts if still active
```

Search current code for:

```text
capture(
normalizeError(
enrichError(
console.warn(
console.error(
telemetry.warn(
telemetry.error(
workspace.failed
checkpoint.failed
provider_failure_kind
catch { ... throw new VibeEasyError(...) }
```

## Locked decisions

```text
- do not rewrite correct public error/retry semantics;
- do not log customer source, command output, browser DOM/body, DB rows, prompts, auth material, or provider credential objects;
- provider adapters retain useful original causes when wrapping;
- application/transport boundary owns final request failure capture once;
- domain/provider phase logs may add WARN context for handled infrastructure failures without duplicating full exception events unnecessarily;
- use correlation fields instead of copy-pasting provider error messages into many event fields;
- remove broad catch-and-replace patterns that lose the original cause unless the error is intentionally converted into a pure domain outcome;
- CloudAcceptanceWorld failure diagnostics remain useful and redact actual credentials;
- no new event taxonomy ceremony merely to satisfy old typed telemetry tests.
```

## Engineering proof obligations

For representative paths prove:

```text
Sandbox/workspace failure:
  public workspace.unavailable/outcome_unknown stays safe
  private log contains original provider/runtime error + phase

GitHub/provider failure:
  public project/source semantic result stays safe
  private log preserves provider error/request identity when available

Auth/database failure:
  no credential/connection password leak
  useful driver/provider exception survives

Browser handled failure:
  expected product behavior remains
  provider/runtime exception is visible privately when a real exception caused it

Unexpected internal failure:
  one ERROR occurrence with original stack/cause and correlation IDs

Validation/domain conflict:
  no unnecessary exception spam when there is no underlying infrastructure exception
```

## Implementation playbook

### Milestone 1 — migrate provider/runtime boundaries

Update provider adapters to preserve the original `cause` and add small operational context instead of replacing exceptions with opaque strings.

Do not attach entire provider response/request objects.

### Milestone 2 — migrate application/transport capture

At HTTP/MCP owning boundaries:

```text
capture original error privately
normalize/map separately for public response
return safe response with error_id when available
```

Remove redundant intermediate error serialization/capture that only creates duplicate or degraded events.

### Milestone 3 — repository tests/docs cleanup

Update tests that currently assert over-sanitized private logs or `telemetry.invalid` behavior.

Add regression tests that assert both sides:

```text
public output contains no sensitive/internal data
private diagnostic contains useful original error evidence
```

Update durable docs and Task-143 language where necessary so "safe public errors" is no longer confused with "minimal private logs".

## Prohibited shortcuts

```text
- mass replace every catch block without understanding outcome semantics;
- log raw provider request/response objects;
- log generated application/source/DOM/DB contents to improve debugging;
- remove error IDs/correlation;
- turn expected user/domain conflicts into ERROR noise;
- alter retry/unknown-outcome behavior just to simplify logging;
- weaken tests by deleting privacy assertions instead of replacing them with targeted ones.
```

## Tests

At minimum include:

```text
public/private dual assertion for workspace failure
provider cause/stack preserved
known credentials absent
Git SHA/SQL/provider path no longer over-redacted
handled infrastructure WARN behavior
unexpected ERROR behavior
expected domain conflict low-noise
sink failure does not affect response
cloud failure diagnostic redaction remains intact
```

Run broad Platform tests because this migration affects shared error infrastructure.

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

If a configured cloud smoke is available, intentionally trigger/capture one safe failure and verify useful operator evidence before cleanup. Do not block deterministic completion on unrelated provider availability unless the task completion report explicitly requires it.

## Documentation impact

Update:

```text
docs/architecture.md
docs/code-architecture.md
docs/testing.md if private-log assertions change
docs/configuration.md only if actual logging config ownership changes
```

State the durable rule explicitly:

```text
public errors are sanitized product contracts;
private observability preserves original exceptions with targeted secret protection.
```

## Acceptance criteria

- [x] shared Platform callsites use the simplified private diagnostic path;
- [x] representative provider/runtime causes and stacks survive privately;
- [x] public error contracts/retry semantics remain stable;
- [x] targeted credential/privacy protections remain proven;
- [x] obsolete suppressive telemetry/error machinery has no live callers and is removed;
- [x] cloud failure diagnostics still preserve evidence before cleanup;
- [x] full deterministic repository gate passes.

## Stop condition

Stop when the codebase has one coherent private diagnostic pattern.

Do not implement Sentry/OTel export, dashboards, alerts, or Phase-H behavior.

## Completion report

Report exactly:

```text
Implemented:
Callsites migrated:
Useful error evidence restored:
Privacy/credential proof:
Public contract regression:
Tests:
Cloud diagnostic evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
