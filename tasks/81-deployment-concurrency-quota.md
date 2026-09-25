# Task 81 — Deployment Concurrency Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: bound queued/executing production deployments per configured project/user policy without inventing a scheduler.

```text
- deployment durable state + Task-78 policy
- <=2 milestones
- one durable claim/concurrency failure model
- no builder/publisher/cancellation redesign
```

## Goal

Prevent agent loops and concurrent requests from queueing unlimited production deployments while distinguishing retry of one durable intent from a genuinely new deployment request.

## Why now / dependency

Depends on Task 78 and lands after Tasks 91–92 establish durable deployment intent + queued/executing state. If those prerequisites are not present, keep this task queued rather than inventing speculative deployment state.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/78-beta-quota-policy-foundation.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/TEMPLATE.md engineering-quality gate
docs/code-architecture.md
docs/testing.md
current deployment schema/service/workflow after Tasks 91–92
```

## Locked decisions / invariants

```text
- one executing deployment per project for beta;
- queued deployment count is bounded by Task-78 policy;
- the same durable deployment intent/replay is not counted twice;
- quota is enforced from authoritative durable deployment state, not Worker memory;
- queue/execution transitions and quota decisions use a real PostgreSQL concurrency invariant;
- no DB transaction remains open while a Workflow/provider/build/publisher call is in flight;
- a new intent rejected at the cap starts no Workflow/build/provider work;
- queued rows stuck by prior crash still count until the owning orchestration/reconciliation state machine proves they are terminal/recoverable; do not silently ignore them;
- cancellation semantics remain truthful and owned by Task 97;
- no supersession/fair scheduler is introduced.
```

## Implementation decisions still open

```text
- exact serialization point: project row lock, advisory lock, guarded counter, or serializable transaction after inspecting Tasks 91–92 state model;
- exact user/workspace-wide queued cap in addition to per-project execution cap, if Task-78 policy defines one;
- exact terminal statuses excluded from active count.
```

## Scope

### Expected to change

```text
deployment intent/state application-service path
small DB constraint/index only if needed for atomicity
canonical quota error/details
PostgreSQL concurrency integration tests
```

### Do not change in this task

```text
Workflow step implementation
builder/publisher
activation
cancellation state semantics
scheduler/priority/fairness
```

## Engineering proof obligations

Prove:

```text
- two concurrent new deployment intents for the same project cannot both enter executing state;
- concurrent new intents at queued cap cannot all persist/launch;
- a retry/replay of the same Task-91 durable intent returns that intent without another quota slot;
- quota denial happens before Task-92 Workflow start/provider/build invocation;
- transaction rollback releases the claim cleanly;
- transition from queued→running/terminal updates active accounting without race windows;
- current terminal/reconciling/cancel_requested states are counted according to explicit semantics rather than status-name guesswork;
- no database lock is held across Workflow/provider network operations.
```

# Implementation playbook

## Milestone 1 — atomic durable queue/execution guard

### Deliverable

Deployment intent creation/start transitions cannot exceed configured per-project/user active limits under concurrent requests/workers.

### Implementation direction

Reuse the durable deployment row/state machine from Tasks 91–92. Choose a small PostgreSQL-native serialization point. If enforcing exactly one executing deployment per project can be represented by a partial unique index over active execution statuses, prefer a DB constraint plus service mapping over an application-only pre-check. Use an owner/project lock for count-based queued caps when needed.

### Validate before continuing

Barrier-synchronized Testcontainers tests prove concurrent requests cannot exceed cap; tests should fail under naive count-then-insert/state-transition logic.

## Milestone 2 — retry/new-intent + no-side-effect proof

### Deliverable

Same-intent retries converge to existing deployment while distinct intents at cap fail canonically before orchestration begins.

### Validate before continuing

Fake Workflow/orchestrator asserts zero start/build/provider calls on quota denial; lost-response replay of existing intent remains successful.

# Prohibited shortcuts specific to this task

```text
- process-global queue count/mutex;
- SELECT COUNT then INSERT/UPDATE without lock/constraint/serializable protection;
- start Workflow then reject/delete deployment because quota was exceeded;
- hold DB transaction while starting Workflow/build/provider work;
- count same idempotent/durable intent twice;
- treat cancel_requested as free capacity before Task 97 proves work has stopped;
- add FIFO/priority/supersession scheduler just to enforce a hard cap.
```

# Failure / recovery cases to implement

```text
concurrent same-project start
concurrent distinct intents at queued cap
same-intent lost-response retry
transaction deadlock/serialization retry if mechanism can produce it
queued/running transition races
cancel_requested/reconciling counting policy
quota denial before orchestration side effect
```

# Tests

```text
one executing per project under true concurrency
bounded queued intents
same-intent replay does not consume duplicate slot
new intent at cap rejected
rejected intent starts no Workflow/provider/build work
terminal transition frees capacity only when state is truly terminal
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Acceptance criteria

- [ ] executing/queued deployments are bounded by durable PostgreSQL concurrency invariants;
- [ ] retry/replay is distinguished from new intent;
- [ ] quota denial triggers no orchestration/provider/build side effect;
- [ ] state transitions free capacity only when semantically terminal;
- [ ] no scheduler/supersession framework is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment queue growth/concurrency is bounded; do not redesign deployment orchestration.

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
Engineering evidence:
- durable atomic guard/constraint:
- concurrency fixture:
- no-side-effect denial proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
