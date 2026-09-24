# Task 92 — Durable Deployment Workflow Orchestration

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: execute Task-91 deployment intents through a durable Cloudflare Workflow-owned orchestration path with persisted phase state.

```text
- Workflow binding/class + DeploymentService phase persistence
- <=3 milestones
- one retry/resume failure model
- no concrete build/publisher implementation beyond ports
```

## Goal

Make deployment execution survive request/Worker loss by running through durable orchestration that resumes idempotent phases and persists meaningful deployment phase/state in PostgreSQL.

## Why now / dependency

Depends on Task 91. Tasks 93–95 plug clean build, publishing, and activation capabilities into this orchestrator.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
docs/code-architecture.md
docs/external-dependency-research.md
current DeploymentService/provider ports
current Cloudflare Workflow bindings/config
```

## Current implementation / starting map

Inspect existing deployment state machine and any Task-22 durable-operation abstractions. Do not create a deployment microservice.

## Locked decisions / invariants

```text
- PostgreSQL deployment state is authoritative product state;
- Workflow internal history is not the public/source-of-truth state;
- public request returns once durable intent is safely stored/queued;
- Workflow/provider calls do not hold DB transactions open;
- phase steps are idempotent/resumable;
- uncertain external outcomes remain reconcilable, never guessed;
- Workflow provider IDs remain internal.
```

## Implementation decisions still open

```text
- exact persisted phase fields/states needed by current schema;
- exact Workflow step boundaries;
- exact instance-ID persistence for diagnostics/recovery.
```

## Scope

### Expected to change

```text
Cloudflare Workflow binding/class under apps/platform
DeploymentService execution/phase state
wrangler/config/generated types
focused retry/resume integration tests
```

### Do not change in this task

```text
clean builder implementation
Workers-for-Platforms publisher
D1 migration semantics
health/activation logic
public deployment history surface
```

## External research questions

Verify pinned Cloudflare Workflows APIs for instance creation, retries, step idempotency, error/resume semantics, cancellation/termination visibility, and bindings.

# Implementation playbook

## Milestone 1 — Workflow composition + durable queue/start

Bind a deployment Workflow in the platform Worker and start one instance for a durable Task-91 intent, storing only needed internal Workflow identity.

**Gate:** request loss after queue/start still leaves recoverable durable deployment state.

## Milestone 2 — persisted phase execution through existing ports

Model current high-level phases (source already resolved, build, resources/migrations, stage, health, activate) as resumable orchestration calls to narrow ports/stubs. Persist meaningful phase/state between external calls.

**Gate:** Workflow retry does not duplicate a completed semantic phase.

## Milestone 3 — crash/retry/resume tests

Inject failure after phase/provider success but before local phase persistence and prove the next Workflow attempt reconciles/resumes safely according to each port's contract.

# Failure / recovery cases to implement

```text
Workflow start response lost
Worker/request disappears after queue
step retried after local failure
provider phase success + persistence failure
Workflow retry after thrown error
```

# Tests

Use deterministic fake ports for orchestration semantics; concrete provider behavior belongs to Tasks 93–95.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update architecture/platform-infrastructure docs for Workflow ownership and PostgreSQL-vs-Workflow source-of-truth semantics.

# Acceptance criteria

- [ ] durable deployment intent starts one Workflow execution;
- [ ] request/Worker loss does not abandon the deployment;
- [ ] meaningful phase state is persisted in PostgreSQL;
- [ ] phase retries are idempotent/resumable;
- [ ] provider/Workflow IDs remain internal;
- [ ] no deployment microservice is added;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment orchestration is durable and provider-port-driven; do not implement build/publisher/activation details.

# Non-goals

```text
- No concrete build runtime.
- No publisher/health implementation.
- No public deployment API redesign.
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
