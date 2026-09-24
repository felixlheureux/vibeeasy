# Task 111 — Sentry Defect Capture and Source Maps

**Priority:** P1

## Task-size gate — must pass before implementation

One outcome: make reportable unexpected auth/platform defects appear exactly once as useful Sentry issues/events with immutable release identity and verified source maps.

```text
- Task-51 reportable error boundary + Sentry issue path + build/source maps
- <=3 milestones
- one duplicate/redaction/symbolication failure model
- no browser instrumentation/alert policy
```

## Goal

Turn canonical `reportable` VibeEasy failures into actionable Sentry defects with stable grouping and readable source locations without double-reporting the same exception through both SDK and Cloudflare OTel paths.

## Required context

Read:

```text
tasks/TEMPLATE.md
tasks/16-sentry-and-otel-export.md
tasks/49-protocol-error-schema-hardening.md
tasks/51-safe-diagnostic-error-serialization.md
tasks/110-worker-otel-export-and-correlation.md
docs/external-dependency-research.md
current auth/platform error boundaries and deployment build tooling
```

## External research questions

Before choosing an SDK path, verify current Sentry behavior for:

```text
- whether Cloudflare OTLP-exported error logs create the Issue/grouping workflow required by this task;
- current official Sentry Cloudflare Workers SDK/integration if explicit `captureException` remains necessary;
- source-map upload/debug-ID/release process for current Worker bundling;
- whether SDK tracing would duplicate Cloudflare automatic traces from Task 110;
- PII/default integration settings that could capture request bodies/headers/local variables.
```

Choose the smallest integration that gives the required Issue + source-map behavior. If direct OTLP logs already satisfy the Issue workflow reliably, do not add an SDK solely from habit. If an SDK is needed for error Issues, disable/avoid redundant tracing/log capture paths.

## Locked decisions / invariants

```text
- Task-49/51 reporting classification and safe serializer decide what is reportable;
- one logical exception is captured once;
- expected auth/domain errors do not become Sentry Issues;
- grouping/fingerprint uses stable error code/service/provider operation only where useful, never volatile message/user/app ID;
- raw provider/customer/request bodies and credentials are excluded;
- source maps are uploaded for the exact deployed Worker artifact/release before production traffic relies on them;
- source maps do not need to be publicly served after successful upload;
- auth/platform deploy artifacts remain separately identifiable even at same Git SHA;
- observability SDK/config failure does not change product error response semantics.
```

## Engineering proof obligations

Prove:

```text
- one injected unexpected auth error yields one Sentry defect with service=auth;
- one injected unexpected platform error yields one defect with service=platform;
- canonical expected errors yield zero defects;
- same error code groups stably while unrelated service/code does not collapse incorrectly;
- stack frame symbolicates to repository source line for both Workers;
- event payload contains release/error_id/operation_id safe context and excludes prohibited fields;
- OTel + SDK combination, if any, does not duplicate the same defect/event path.
```

## Prohibited shortcuts

```text
- `captureException(error)` at every catch block;
- Sentry ignore list duplicating canonical reporting classification;
- fingerprints containing app/user/provider IDs or raw messages;
- request-body/header attachment by default;
- browser/public DSN or auth token reuse for server source-map upload credentials;
- claiming source maps work because files were uploaded without triggering/inspecting a symbolicated event.
```

# Implementation playbook

## Milestone 1 — choose and wire one reportable-defect path

Connect the top-level Task-51 capture-once boundary to the researched Sentry Issue mechanism. Preserve application response/error behavior and avoid duplicate OTel/SDK reporting.

## Milestone 2 — immutable release + source-map pipeline

Production build/deploy emits source maps/debug IDs and uploads them using CI/deploy-only credentials for the exact auth/platform artifact. Release identity includes immutable repo SHA plus service/artifact distinction where needed.

## Milestone 3 — staging defect/symbolication proof

Trigger controlled reportable errors in auth/platform staging, inspect Sentry events/issues, and verify grouping, source line, redaction, and no duplicate event.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm config:scan
corepack pnpm check
# real staging Sentry issue + symbolication verification
```

# Acceptance criteria

- [ ] reportable unexpected auth/platform defects appear once in Sentry;
- [ ] expected errors do not create noisy issues;
- [ ] grouping is stable and safe;
- [ ] exact deployed releases symbolicate correctly for both Workers;
- [ ] sensitive/customer data is absent;
- [ ] no duplicate SDK/OTel defect pipeline exists;
- [ ] real staging proof passes;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when server-side defects are actionable and symbolicated. Do not add browser instrumentation or alerts.

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
