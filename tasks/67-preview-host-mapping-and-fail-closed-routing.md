# Task 67 — Preview Host Mapping and Fail-Closed Routing

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: introduce canonical per-app preview host mapping and make platform host classification fail closed.

```text
- protocol ID/host helper + top-level platform routing
- <=3 milestones
- no cookie/bootstrap or DNS infrastructure work
- one routing failure model
```

## Goal

Make each app map deterministically to `app-<public-id-payload>.<preview-base-host>` and make the platform Worker route only canonical API and preview hosts while rejecting unknown/malformed hosts.

## Why now / dependency

Depends on Tasks 64–66 only for current public-contract stability. Task 68 will bind preview authorization to the canonical host identity.

## Required context

Read:

```text
tasks/27-per-app-preview-origins.md
docs/architecture.md
docs/testing.md
packages/protocol/src/ids.ts
apps/platform/src/index.ts
apps/platform/src/ide/preview-token.ts
current preview routing tests
```

## Current implementation / starting map

Inspect the current shared `SANDBOX_HOSTNAME` route and public app-ID codec. Preserve existing preview proxy security until Task 68.

## Locked decisions / invariants

```text
- hostname identity uses public app ID payload, never internal UUID or display slug;
- canonical form is lowercase and round-trippable;
- rename does not change preview origin;
- API host and preview host classification is explicit;
- unknown/malformed hosts fail closed;
- no preview cookie/token can turn an unknown host into a valid preview route.
```

## Implementation decisions still open

```text
- exact helper names;
- exact trusted base-host config name;
- narrow localhost/dev classification strategy.
```

## Scope

### Expected to change

```text
packages/protocol/src/ids.ts or adjacent preview-host helper
apps/platform/src/index.ts
focused protocol/routing tests
small generated config/type rename if required
```

### Do not change in this task

```text
preview bootstrap cookies
preview token semantics
wildcard DNS/Worker Route
HMR/browser acceptance
Sandbox proxy behavior
```

# Implementation playbook

## Milestone 1 — canonical host build/parse helper

Implement deterministic public-ID ↔ preview-host mapping and reject uppercase/noncanonical/wrong-base/extra-label variants.

**Gate:** protocol tests pass before routing changes.

## Milestone 2 — explicit host classifier

Route canonical API host to control plane, valid preview host to preview handler with trusted app identity, and everything else to fail-closed 404/rejection. Keep local-dev exceptions explicit and config-bound.

## Milestone 3 — routing regression tests

Prove API/preview/unknown host behavior through the real Worker handler.

# Failure / recovery cases to implement

```text
malformed app payload
wrong base host
uppercase/noncanonical host
unknown platform host
local-dev host misclassification
```

# Tests

```text
round-trip mapping
rename-independent origin
unknown host rejection
valid preview host selects exactly one app identity
```

# Verification ladder

```bash
# focused protocol/routing tests
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Documentation impact

Update preview-origin architecture docs only for implemented canonical host/routing semantics.

# Acceptance criteria

- [ ] canonical per-app preview host mapping exists;
- [ ] internal UUID/display name never appears in host identity;
- [ ] unknown/malformed hosts fail closed;
- [ ] API and preview host routing is explicit;
- [ ] local behavior does not weaken deployed validation;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when host identity/routing is deterministic; do not implement bootstrap cookies or infrastructure.

# Non-goals

```text
- No wildcard DNS.
- No cookie/token redesign.
- No HMR acceptance.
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
