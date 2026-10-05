# Task 92 — Durable Deployment Workflow and Step Orchestration

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [250 — Cloudflare Long-Running Operation Workflow Foundation](250-cloudflare-long-running-operation-workflow-foundation.md), [91 — Checkpoint-Derived Automatic Deployment Intent](91-production-source-transition-and-deployment-intent.md), [253 — Production Migration Pre-Apply Recovery](253-production-migration-pre-apply-recovery.md)
**Successor:** [81 — Deployment Execution Concurrency and Backlog Bounds](81-deployment-concurrency-quota.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: one deployment-specific Cloudflare Workflow with durable product step state and safe retry boundaries
[x] no concrete build/D1/publish provider implementation beyond narrow phase ports
[x] one retry/restart/supersession model
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
deployment row + desired pointer
→ deterministic DeploymentWorkflow instance
→ deployment step records in PostgreSQL
→ narrow DeploymentService phase methods
→ later Tasks 93/88/89/94/95 providers
~~~

Workflow state is orchestration evidence; PostgreSQL deployment + deployment-step rows are product truth.

## B. Known-good repository pattern

Reuse Task-250 Workflow control, explicit domain service methods, short DB transitions around external work, fixed step keys, compare-and-set state, and safe error categories.

## C. State, race, and retry model

Use a small fixed step set:

~~~text
build
database
migrate
publish
health
activate
~~~

Each Workflow step:

~~~text
reload deployment + desired/cancel state
→ if no longer eligible: mark skipped/superseded/cancelled as truthful
→ atomically enter domain step running/attempt
→ execute one narrow phase outside DB tx
→ persist succeeded OR failed/reconciling
~~~

Workflow retry/restart may re-enter a phase callback; the domain method must inspect its durable/provider effect and converge rather than blindly repeat unknown side effects.

## D. Trust and data-boundary model

Workflow params carry only deployment internal ID + schema/version marker. Step results contain bounded internal descriptors, never source bodies, migration SQL, build logs, credentials or provider secrets.

## E. External guarantees vs observations

Cloudflare Workflows provides queued/running/waiting lifecycle, durable `step.do`, retries, restart from a named step, terminate/control and concurrency limits. None imply exactly-once external provider mutation.

## F. Configuration and constant ownership

Workflow step retry/timeouts should be explicit per semantic phase using current provider behavior, but concrete phase values may land with owning Tasks 93/88/89/94/95. Do not make all step settings generic env variables.

## G. Applicable contract/developer rules

~~~text
Workflow lifecycle → Task-250 foundation
deployment/step truth → PostgreSQL deployment domain
phase execution → narrow DeploymentService methods/ports
public status → later Task 96 projection from PostgreSQL
testing → Workflows runtime + real PostgreSQL
~~~

## Goal

Create one durable deployment Workflow that exposes stable product steps, survives retries/restarts, respects latest-desired/cancellation gates, and gives later phase tasks safe idempotency/reconciliation seams.

## Why now / dependency

Task 91 creates automatic release intents; Task 250 provides Workflows control. Task 253 makes the existing Task-89 migration phase safe to re-enter after a persisted run but before provider-apply admission. This task turns those prerequisites into a durable queued execution skeleton before remaining expensive/provider phases are implemented.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
tasks/250-cloudflare-long-running-operation-workflow-foundation.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/253-production-migration-pre-apply-recovery.md
tasks/81-deployment-concurrency-quota.md
tasks/97-deployment-cancellation-semantics.md
packages/db/src/schema/deployments.ts
apps/platform/src/deployments/service.ts
~~~

## Current implementation / starting map

Task 91 now commits ready checkpoint-linked intent and desired/superseded truth before deterministic Workflow handoff. `workflow_started_at` records accepted handoff only; it is not phase execution or product success. Pending delivery is reconcilable through `DeploymentIntentService.handoff`. `DeploymentWorkflow` still fails closed. Legacy caller-SHA `DeploymentService.create/execute` has no production composition and rejects checkpoint-linked intents; remove it when replacing execution ownership rather than keeping a parallel path.

## Locked decisions / invariants

~~~text
- one deployment → one deterministic Workflow
- Cloudflare Workflow queued state is the execution queue; no Cloudflare Queue
- fixed deployment-specific step keys, not arbitrary jobs
- PostgreSQL owns deployment + per-step status/attempt/error/timestamps
- Workflow first/each step reloads desired pointer and cancellation state
- superseded deployment never starts a new external phase
- superseded deployment never activates
- completed external effect + lost local write becomes reconciling, not blind replay
- step retry/restart uses exact same deployment/provider identities
- Workflow complete/error/terminated does not directly overwrite product state
- Workflow IDs/events remain internal
~~~

## Implementation decisions still open

~~~text
- exact deployment_steps schema versus compact fixed columns; prefer a table if it materially simplifies status/history/retry
- minimal high-level deployment statuses versus phase/step statuses
- exact first-step behavior for already-superseded queued Workflow
- safe policy for automatic retry counts before a step becomes operator/user retryable
~~~

## Scope

### Expected to change

~~~text
DeploymentWorkflow class/binding
deployment step/status schema
DeploymentService phase orchestration API
remove inline execute ownership
Workflow/PostgreSQL integration tests
~~~

### May change if required

~~~text
safe deployment telemetry
Task-250 helper additions proven genuinely reusable
~~~

### Do not change in this task

~~~text
concrete build
D1 provider calls
WfP upload
health/routing
public UI/API
~~~

## External research questions

1. Reconfirm step naming/retry/restart semantics against pinned Workflows.
2. Reconfirm local Workflows testing support for retry/restart/termination.
3. Determine the minimum persisted step fields needed for user-visible progress and safe retry.

# Engineering proof obligations

~~~text
two start attempts → same Workflow
Cloudflare queues because concurrency full → product remains queued
Workflow starts superseded deployment → exits/skips without provider phase
new desired release arrives between phases → no next external phase
step provider success + DB success → step succeeded once
provider success + DB write loss → step reconciling, later phase blocked
Workflow callback crashes after step persisted success → retry skips/reuses completed phase
restart from failed safe step → prior succeeded steps remain succeeded
Workflow status contradiction → PostgreSQL product truth wins
~~~

# Implementation playbook

## Milestone 1 — deployment step schema/state machine

Define fixed step keys/statuses and guarded transitions with product-level deployment status projection.

## Milestone 2 — DeploymentWorkflow skeleton

Implement deterministic Workflow using Task 250 and narrow fake phase ports, with desired/cancel gate before every external semantic phase.

## Milestone 3 — retry/restart/unknown-outcome proof

Inject step retries, process loss, provider-success/local-write-loss and supersession. Prove no blind replay/activation.

# Cross-cutting implementation rules

~~~text
- no Cloudflare Queue
- no generic job table
- no one giant Workflow step
- no Workflow status as public truth
- no provider call in DB transaction
- no replay of reconciling external effect
~~~

# Failure / recovery cases to implement

~~~text
Workflow create loss
Workflow process interruption
step retry
provider success/local persistence failure
provider outcome unknown
superseded before start
superseded between phases
Workflow runtime error after product terminal state
~~~

# Tests

Use real PostgreSQL + Cloudflare Workflows runtime with deterministic fake phase ports. Concrete providers are later tasks.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document fixed release steps, PostgreSQL/Workflow truth split, supersession gates and restart semantics.

# Acceptance criteria

- [ ] deployment-specific Workflow replaces inline executor;
- [ ] fixed per-step PostgreSQL state exists;
- [ ] Workflow queued execution requires no Cloudflare Queue;
- [ ] desired/superseded gates run before every new external phase;
- [ ] unknown provider outcomes block replay/next phase;
- [ ] restart/retry reuses prior completed steps safely;
- [ ] Workflow status remains internal evidence;
- [ ] focused/full gates pass.

# Stop condition

Stop when phase ports can be filled by Tasks 93/88/89/94/95 without changing orchestration semantics.

# Non-goals

~~~text
- No concrete providers
- No public deployment UI
- No generic jobs framework
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- step state machine:
- Workflow retry/restart:
- supersession/unknown outcome:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
