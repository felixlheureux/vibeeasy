# Task 81 — Deployment Execution Concurrency and Backlog Bounds

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [92 — Durable Deployment Workflow and Step Orchestration](92-durable-deployment-workflow-orchestration.md)
**Successor:** [93 — Clean Exact-Checkpoint Deployment Builder](93-clean-exact-sha-deployment-builder.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: bound expensive automatic deployment execution without adding a scheduler/Queue
[x] Cloudflare Workflow concurrency + Project durable running claim/latest-wins backlog
[x] no provider/build logic
[x] <=2 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
explicit checkpoints
→ latest desired deployment pointer
→ deterministic Workflow instances
→ Cloudflare Workflow concurrency queues excess

per Project
→ at most one running deployment
→ at most one meaningful latest desired queued deployment
→ older queued deployments superseded
~~~

## B. Known-good repository pattern

Use Task-78 typed beta policy, Task-91 desired/supersession state, Task-92 guarded transitions, Cloudflare's native Workflow concurrency setting, and PostgreSQL uniqueness/CAS where per-Project serialization is product correctness.

## C. State, race, and retry model

Global execution capacity is the Workflow's configured concurrency. Per-Project execution is guarded durably before the first expensive phase. A new checkpoint does not add unbounded backlog because prior not-running desired deployments are superseded.

Queued Workflow instances for superseded deployments may still exist internally; when scheduled they immediately observe superseded state and exit. Optional terminate is optimization/control, not correctness.

## D. Trust and data-boundary model

Concurrency settings and internal Workflow queue positions are not public. Public status may say queued but does not expose account capacity/queue rank.

## E. External guarantees vs observations

Cloudflare Workflows current concurrency setting queues instances beyond the limit; waiting/sleeping do not consume running slots. Re-check provider limits/current configuration before final defaults.

## F. Configuration and constant ownership

Task-78 deployment execution concurrency is the VibeEasy product policy and should drive the Workflow concurrency configuration where practical. Provider account limits are ceilings, not defaults.

Per-Project one-running/latest-desired behavior is correctness and not operator-configurable.

## G. Applicable contract/developer rules

~~~text
global execution cap → Workflow binding config from typed policy
per-Project running claim → PostgreSQL deployment state
backlog coalescing → Task-91 desired pointer/supersession
~~~

## Goal

Bound automatic deployment resource use while keeping queue semantics simple: Cloudflare queues globally; VibeEasy coalesces each Project to the latest desired release and runs one at a time.

## Why now / dependency

Automatic checkpoint releases can occur faster than builds. Without latest-wins/backpressure, a Project could waste compute deploying obsolete checkpoints.

## Required context

~~~text
AGENTS.md
tasks/78-beta-quota-policy-foundation.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/250-cloudflare-long-running-operation-workflow-foundation.md
packages/config/src/policy.ts
deployment schema/service
Workflow config
~~~

## Current implementation / starting map

Old Task 81 assumed multiple durable queued deployment intents and explicitly avoided supersession/scheduling. New automatic releases make that assumption wasteful; Task 91 now provides latest-wins semantics.

## Locked decisions / invariants

~~~text
- one running deployment per Project
- one latest desired release per Project
- older not-running release intents are superseded
- Cloudflare Workflow concurrency is the global execution queue/cap
- no Cloudflare Queue
- no process-global semaphore
- no DB transaction held while Workflow/provider work runs
- superseded Workflow eventually exits without expensive provider work
- running older deployment cannot activate after desired pointer advances
~~~

## Implementation decisions still open

~~~text
- exact closed-beta global Workflow concurrency from Task-78 policy/current account ceilings
- exact durable running-claim representation if status alone is insufficient
- whether safely terminable queued superseded Workflow instances are proactively terminated or simply self-skip
~~~

## Scope

### Expected to change

~~~text
Task-78 deployment policy reader/enforcement
Workflow concurrency config
per-Project guarded queued→running transition
supersession/backlog tests
~~~

### Do not change in this task

~~~text
build/provider phases
cancellation/retry semantics
generic scheduling
Cloudflare Queue
~~~

## External research questions

1. Current Workflow account/plan concurrency ceiling and configured concurrency syntax.
2. Behavior of queued instance termination if optional optimization is used.
3. Measured closed-beta build duration/cost only if needed to choose a lower product default.

# Engineering proof obligations

~~~text
many explicit checkpoints same Project
→ only latest desired queued deployment remains meaningful
→ no more than one running

many Projects
→ running Workflow instances never exceed product concurrency

old queued Workflow later scheduled
→ observes superseded before expensive step

new desired deployment while older running
→ older cannot activate

crash/retry running claim
→ no two deployments for same Project concurrently enter expensive phase
~~~

# Implementation playbook

## Milestone 1 — product/global concurrency projection

Wire Task-78 deployment execution policy into Workflow configuration with startup/config validation.

## Milestone 2 — per-Project execution/backlog proof

Add guarded running transition and stress concurrent checkpoint/release/Workflow starts. Prove one-running/latest-wins semantics.

# Cross-cutting implementation rules

~~~text
- no Queue
- no generic scheduler
- no SELECT COUNT then act race
- no provider work before running claim
- no stale deployment activation
~~~

# Failure / recovery cases to implement

~~~text
concurrent Workflow starts same Project
Workflow queued then superseded
running worker crashes
desired pointer advances during running deployment
global concurrency full
~~~

# Tests

PostgreSQL concurrency tests plus actual Workflow concurrency/queued behavior where local runtime supports it.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm config:scan
corepack pnpm check
~~~

# Documentation impact

Document latest-wins per-Project backlog and Cloudflare Workflow as global queue/cap.

# Acceptance criteria

- [ ] one Project cannot run two deployments concurrently;
- [ ] stale queued releases are superseded;
- [ ] global execution uses configured Workflow concurrency;
- [ ] no Cloudflare Queue/custom scheduler exists;
- [ ] superseded deployments cannot consume expensive phases when later scheduled;
- [ ] full gates pass.

# Stop condition

Stop when automatic deployment load is bounded and coalesced. Do not implement build/provider phases.

# Non-goals

~~~text
- No generic priority scheduler
- No Queue
- No billing quotas
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- global concurrency:
- per-Project serialization:
- backlog supersession:
Research:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
