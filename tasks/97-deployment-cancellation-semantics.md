# Task 97 — Deployment Cancellation Semantics

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add truthful cooperative cancellation intent/state to the durable deployment model without fabricating rollback or non-execution.

```text
- DeploymentService + Workflow cancellation/phase gates + public adapter
- <=3 milestones
- one cancellation-race failure model
- maintenance reconciliation remains separate
```

## Goal

Allow cancellation only where deployment execution can stop future work safely, while preserving truthful durable/provider state when cancellation races with already-completed side effects or activation.

## Why now / dependency

Depends on Tasks 92, 95, and 96. Task-34 children later reconcile unresolved provider truth over time.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
docs/agent-interface.md
docs/external-dependency-research.md
current deployment status schema
```

## Current implementation / starting map

Inspect current durable status enum and Cloudflare Workflow cancellation/termination capabilities. Add states only when they represent real persistent truth.

## Locked decisions / invariants

```text
- cancel requested != rollback;
- cancel requested != proof the operation never ran;
- already-completed provider effects remain real;
- queued/not-started work may become cancelled only when execution was truly prevented;
- running work stops future phases only where safe/supported;
- cancellation racing with activation cannot overwrite verified actual activation truth;
- uncertain cancellation/provider outcome remains reconcilable;
- protocol cancellation is an adapter over VibeEasy durable state, not source of truth.
```

## Implementation decisions still open

```text
- whether current schema needs `cancel_requested` and/or `reconciling` state;
- exact phases that support cooperative cancellation;
- exact Workflow API call/control signal for pinned version.
```

## Scope

### Expected to change

```text
deployment status/schema migration only if required
DeploymentService cancellation intent
Workflow phase cancellation gates
public cancellation adapter/metadata
focused race tests
```

### Do not change in this task

```text
maintenance provider reconciliation scheduler
build/publisher/activation architecture
project lifecycle
```

## External research questions

Verify pinned Cloudflare Workflow cancellation/termination semantics and whether in-flight step side effects can be interrupted/observed truthfully.

# Implementation playbook

## Milestone 1 — durable cancellation intent/state

Add only the minimal states/fields needed to distinguish request-to-stop from confirmed cancelled completion.

**Gate:** state-machine tests reject impossible transitions.

## Milestone 2 — cooperative phase gates

Stop future phases where safe. Queued work can become cancelled only after proving execution was prevented; running phases that cannot be stopped remain truthful.

**Gate:** already-completed effects are never rolled back/falsely erased by state change.

## Milestone 3 — activation/cancellation race tests + public semantics

Inject cancel while stage/activate completes and ensure final public state follows confirmed provider/domain truth or remains reconcilable.

# Failure / recovery cases to implement

```text
cancel before start
cancel during build
cancel during upload/health
cancel racing with activation
repeated cancel request
provider/Workflow cancellation response unknown
```

# Tests

```text
queued cancellation prevents execution when supported
running cancel does not imply rollback
activation race never becomes false cancelled
uncertain outcome remains reconcilable
public effect/retry metadata truthful
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run provider cancellation/race fixture where current APIs make deterministic testing feasible.

# Documentation impact

Update agent-interface/deployment docs for final cancellation semantics.

# Acceptance criteria

- [ ] cancellation is durable stop intent, never rollback semantics;
- [ ] queued/running phase behavior is explicitly truthful;
- [ ] cancellation/activation race follows actual provider outcome or remains reconcilable;
- [ ] impossible false `cancelled` states are prevented;
- [ ] public metadata/result semantics match implementation;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment cancellation semantics are truthful; do not build the maintenance reconciler here.

# Non-goals

```text
- No rollback engine.
- No generic cancellation framework.
- No maintenance sweep.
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
