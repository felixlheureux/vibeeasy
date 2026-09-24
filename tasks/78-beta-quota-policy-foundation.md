# Task 78 — Beta Quota Policy Foundation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: centralize closed-beta safety limits in one typed validated policy without enforcing unrelated domain behavior yet.

```text
- config/policy module + validation/tests
- <=2 milestones
- no provider/domain enforcement changes
- one startup/config failure model
```

## Goal

Create one authoritative typed beta-limit policy for project count, browser sessions, deployment concurrency, workspace command/output bounds, browser/code result bounds, provider operation timing, and development DB snapshot bounds.

## Why now / dependency

This is the first executable child of Task 30. Tasks 79–83 and Task-36 children consume these values instead of scattering constants.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
docs/architecture.md
docs/local-development.md
current typed config loaders from Task 43
current Workspace/Browser/Code/Deployment limit constants
```

## Current implementation / starting map

Inspect Task-43 config patterns and existing per-surface constants. Do not create a generic entitlements/feature-flag framework.

## Locked decisions / invariants

```text
- one source of truth for tunable beta limits;
- typed validation/defaulting at startup/config generation;
- conservative defaults for ~20–30 testers;
- limits are safety guardrails, not billing/pricing;
- domain-specific enforcement remains in owning services/tasks;
- invalid configuration fails clearly.
```

## Implementation decisions still open

```text
- exact module/file location;
- exact conservative default values after inspecting provider/account limits;
- which values are deploy-time vars vs fixed product constants.
```

## Scope

### Expected to change

```text
platform typed config/policy module
config projection/schema/tests
wrangler/generated types only if vars are introduced
docs/local-development.md for tunable values
```

### Do not change in this task

```text
project/browser/deployment quota enforcement
workspace runtime timeout behavior
Task-36 snapshot implementation
billing/entitlements
```

# Implementation playbook

## Milestone 1 — typed quota/guardrail policy

Define validated values for the beta domains currently planned. Keep names product-level, not provider-plan abstractions.

**Gate:** invalid/missing/out-of-range configuration tests pass.

## Milestone 2 — migrate existing duplicate constants only where mechanical

Point obvious existing limit readers at the central policy when doing so is mechanical and does not introduce new enforcement behavior. Report independently meaningful migrations as follow-ups.

# Failure / recovery cases to implement

```text
invalid negative/zero limits
inconsistent min/max values
malformed duration/size configuration
missing required deploy-time value
```

# Tests

Focused config validation/default tests; no provider network access.

# Verification ladder

```bash
# focused config tests
corepack pnpm check
```

# Documentation impact

Document only deploy-time tunable beta-limit variables and the fact that this is not a billing system.

# Acceptance criteria

- [ ] one typed beta-limit policy exists;
- [ ] invalid configuration fails clearly;
- [ ] conservative defaults are explicit/tested;
- [ ] no generic entitlements/billing framework is introduced;
- [ ] enforcement remains owned by follow-up domain tasks;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when child tasks can consume one validated limit policy.

# Non-goals

```text
- No quota enforcement in this task.
- No pricing/plans.
- No usage dashboard.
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
