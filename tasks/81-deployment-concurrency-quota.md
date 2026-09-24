# Task 81 — Deployment Concurrency Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: bound queued/executing production deployments per configured app/user policy without inventing a scheduler.

```text
- deployment durable state + Task-78 policy
- <=2 milestones
- one concurrency/queue failure model
- no deployment workflow implementation beyond existing seams
```

## Goal

Prevent agent loops from queueing unlimited production deployments while distinguishing idempotent retry of one intent from a new deployment request.

## Why now / dependency

Depends on Task 78 and lands after the durable deployment service/orchestration children exist enough to expose queued/executing state. If prerequisites are not yet present, keep this task queued until then rather than adding speculative state.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/78-beta-quota-policy-foundation.md
tasks/32-production-deployment-workflow.md
current deployment schema/service after Task-32 children
```

## Locked decisions / invariants

```text
- one executing deployment per app for beta;
- queued count is bounded;
- a retry of the same durable intent is not counted as a new deployment;
- a genuinely new deployment intent at the cap is rejected with canonical semantics;
- no complex supersession scheduler is introduced;
- cancellation semantics remain truthful and owned by deployment workflow tasks.
```

## Scope

Expected: deployment service/durable claim tests/error mapping. Do not change builder/publisher/cancellation behavior.

# Implementation playbook

## Milestone 1 — durable concurrency/queue claim

Enforce the configured executing/queued limits around durable deployment intent creation using PostgreSQL-safe concurrency.

**Gate:** concurrent intent tests cannot exceed cap.

## Milestone 2 — retry/new-intent distinction

Prove duplicate retry returns/resumes the existing deployment while a distinct new intent at cap is rejected without starting provider/build work.

# Tests

```text
one executing per app
bounded queue
same-intent retry does not consume duplicate slot
new intent at cap rejected
rejected intent starts no provider/build work
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Acceptance criteria

- [ ] executing/queued deployments are bounded race-safely;
- [ ] idempotent retry is distinguished from new intent;
- [ ] rejected intent triggers no provider/build side effect;
- [ ] no scheduler/supersession framework is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment queue growth is bounded; do not redesign deployment orchestration.

# Non-goals

```text
- No deployment scheduler.
- No cancellation redesign.
- No browser/project quotas.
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
