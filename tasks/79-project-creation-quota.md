# Task 79 — Project Creation Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 project-count limit transactionally before any provider provisioning.

```text
- AppsService + PostgreSQL integration
- <=2 milestones
- one race/failure model
- no browser/deployment quotas
```

## Goal

Prevent concurrent project creates from materially bypassing the configured beta project cap and ensure rejected requests create no GitHub repository.

## Why now / dependency

Depends on Tasks 62 and 78.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/62-convergent-project-create-recovery.md
tasks/78-beta-quota-policy-foundation.md
apps/platform/src/apps/service.ts
packages/db/src/schema/apps.ts
```

## Locked decisions / invariants

```text
- durable platform state decides project count;
- quota claim/check is race-safe before provider side effects;
- archived/tombstoned counting policy is explicit;
- rejection maps to one canonical expected error;
- no provider provisioning occurs for a rejected create;
- this is a beta safety cap, not billing.
```

## Scope

Expected: AppsService, DB integration/tests, canonical error if missing. Do not change browser/deployment quotas or GitHub naming.

# Implementation playbook

## Milestone 1 — transactional quota claim/check

Implement the race-safe DB path around Task-62 create intent and define archived counting semantics.

**Gate:** concurrent PostgreSQL test cannot exceed the cap.

## Milestone 2 — provider-side-effect proof

Prove rejected creates do not call/provision GitHub and REST/MCP expose the same canonical denial.

# Tests

```text
under limit succeeds
at limit rejects
concurrent creates respect cap
rejected create performs zero provider provisioning
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Acceptance criteria

- [ ] project cap is race-safe;
- [ ] rejected create produces no provider resource;
- [ ] counting policy is explicit;
- [ ] REST/MCP denial semantics match;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when project creation cost is bounded; do not implement other quotas.

# Non-goals

```text
- No browser/deployment quotas.
- No billing/usage metering.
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
