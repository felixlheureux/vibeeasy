# Task 235 — Durable Automatic Checkpoint Scheduler

**Priority:** P0  
**Parent:** [233 — Automatic Development Checkpointing and Idle Sandbox Retirement](233-automatic-development-checkpointing.md)  
**Depends on:** [234 — Reusable Caller-Identified Development Checkpoint Service](234-reusable-development-checkpoint-service.md)  
**Successor:** [236 — Checkpoint-Before-Idle Sandbox Retirement](236-checkpoint-before-idle-sandbox-retirement.md)

## Task-size gate — must pass before implementation

One outcome: automatic Project-scoped alarms create verified checkpoints after mutable activity without requiring an agent/client to call workspace.checkpoint.

Verify:

~~~text
[x] checkpoint protocol itself already belongs to Task 234
[x] no idle compute destruction in this task
[x] one new scheduling owner, Project-scoped
[x] one primary recovery model: at-least-once alarm + durable pending intent
[x] <=3 milestones
~~~

If supporting preview/application activity requires a generic event bus or global scheduler, stop. Use the narrow Project-scoped owner.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Durability:

~~~text
DevelopmentCheckpointService from Task 234
→ ProjectCoordinator lease
→ existing DirectoryBackup + D1 + PostgreSQL checkpoint
~~~

Existing physical keepalive:

~~~text
ProjectSandbox
→ WORK_KEY active-work
→ one ProjectSandbox alarm
→ refreshWork
→ setInactivityTimeout
~~~

Do not overload this existing ProjectSandbox work alarm with application-level checkpoint orchestration.

New scheduling owner:

~~~text
ProjectMaintenance Durable Object
→ keyed by trusted internal Project UUID
→ durable activity/checkpoint state
→ one alarm for automatic checkpoint deadlines
→ private WorkspaceMaintenance WorkerEntrypoint
→ DevelopmentCheckpointService
~~~

A separate maintenance DO avoids re-entering ProjectSandbox or ProjectCoordinator from their own alarms.

## B. Known-good repository pattern

Reuse ProjectCoordinator-style Project-keyed DO ownership, typed generated bindings, named private WorkerEntrypoint pattern from WorkspaceOperations, and Task-234 application service.

Do not use a global Cron scan.

## C. State, race, and retry model

Persist conceptually:

~~~text
activityEpoch
checkpointedEpoch
firstUncheckpointedAt
lastMutableActivityAt
pendingCheckpoint {
  intentId
  targetEpoch
  reason
}
~~~

Rules:

~~~text
potential mutation begins
→ durable mark first
→ activityEpoch++

first dirty epoch
→ set firstUncheckpointedAt

later mutation
→ update lastMutableActivityAt
→ do not move firstUncheckpointedAt

alarm due
→ persist pending intent before RPC
→ call private maintenance entrypoint with same intent on retry

checkpoint succeeds for targetEpoch
→ checkpointedEpoch advances only through targetEpoch

activityEpoch > targetEpoch
→ Project remains dirty
→ next alarm scheduled

alarm/RPC fails or response lost
→ inspect/reconcile same intent
→ no blind new checkpoint ID
~~~

Mark before side effects that may become outcome-unknown.

## D. Trust and data-boundary model

Only internal Project IDs and maintenance intent/epoch values cross the private maintenance RPC.

No public caller can choose:

~~~text
maintenance epoch
checkpoint intent ID
alarm time
automatic reason
internal Project UUID
~~~

Preview/customer HTTP content remains untrusted and is never stored in maintenance state.

## E. External guarantees vs observations

Cloudflare guarantees relevant here:

~~~text
one alarm per Durable Object
at-least-once alarm execution
bounded automatic alarm retries
alarms wake the DO without requests
alarm handlers must be idempotent
storage state persists across DO restart
~~~

Re-check current official alarm docs and current Workers runtime before coding.

Do not infer alarm exactly-once or exact-time execution.

## F. Configuration and constant ownership

Add automatic checkpoint timing to RuntimeConfig under one coherent maintenance/checkpoint group.

Required semantic values:

~~~text
idleCheckpointDelayMs
maxUncheckpointedAgeMs
alarmRetryDelayMs or equivalent only if explicit rescheduling is required
~~~

Relationships:

~~~text
idleCheckpointDelayMs > 0
maxUncheckpointedAgeMs > idleCheckpointDelayMs
values are independent from Vitest/test timeout budgets
checkpointTimeoutMs remains the checkpoint operation bound
~~~

Do not add environment-variable overrides unless current configuration policy demonstrates an actual operator need.

No timeout value may be increased because tests run slowly.

## G. Applicable contract/developer rules

~~~text
Scheduling state → ProjectMaintenance DO storage → deterministic DO tests
Checkpoint semantics → Task-234 DevelopmentCheckpointService → real PostgreSQL/native proof
Private RPC → named WorkerEntrypoint, no HTTP route
Runtime config → @vibeeasy/config RuntimeConfig
Provider lifecycle → Cloudflare alarm docs/current pinned runtime
Testing → explicit DO alarm tests + existing checkpoint/native lanes
~~~

---

## Goal

Automatically checkpoint Project development state after mutable activity becomes idle and before it remains uncheckpointed beyond a configured maximum age.

## Why now / dependency

Task 234 makes checkpointing reusable and idempotent enough for a system caller. This task removes agent/client responsibility for normal durability.

It blocks Task 236.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
tasks/233-automatic-development-checkpointing.md
tasks/234-reusable-development-checkpoint-service.md
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/operations.ts
apps/platform/src/index.ts
apps/platform/src/ide/service.ts
packages/config/src/policy.ts
wrangler/generated configuration ownership
~~~

Official:

~~~text
https://developers.cloudflare.com/durable-objects/api/alarms/
https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/
https://developers.cloudflare.com/sandbox/files/save-a-sandbox-automatically/
~~~

## Current implementation / starting map

There is currently no Project-level durable scheduler for automatic checkpointing. ProjectSandbox already uses its own alarm for finite work-hold keepalive; releaseWork can delete that ProjectSandbox alarm. This task must not couple maintenance correctness to that alarm.

## Locked decisions / invariants

~~~text
- ProjectMaintenance is Project-scoped, not global
- its alarm is separate from ProjectSandbox work alarm
- automatic checkpoint calls the Task-234 service
- mutable activity is marked before uncertain side effects
- preview requests are conservatively treated as potentially mutating development DB state
- at-least-once alarm uses one persisted pending intent
- activity during checkpoint stays dirty
- no idle destroy in this task
- no Container snapshot durability
~~~

## Implementation decisions still open

~~~text
- exact maintenance DO class/file names
- exact activity-hook helper/API
- exact initial RuntimeConfig defaults, subject to documented relationships and current Sandbox inactivity policy
- exact retry scheduling after Cloudflare's built-in alarm retry budget
- whether non-mutating IDE reads also update a separate last-observed activity value for Task 236
~~~

## Scope

This task includes:

~~~text
ProjectMaintenance DO + binding/migration/types
durable activity epoch/state
automatic-checkpoint alarm
private WorkspaceMaintenance entrypoint
mutation/activity hooks
runtime config + tests
~~~

### Expected to change

~~~text
new ProjectMaintenance DO module/tests
apps/platform/src/index.ts exports
apps/platform/src/sandbox/operations.ts or a narrow maintenance entrypoint module
apps/platform/src/ide/service.ts mutation hooks
apps/platform/src/sandbox/project-sandbox.ts preview activity hook only
packages/config/src/policy.ts
Wrangler generated/config ownership + worker types
~~~

### May change if required

~~~text
apps/platform/src/env.ts
architecture/config tests
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
~~~

### Do not change in this task

~~~text
checkpoint protocol internals from Task 234 except narrow caller integration
ProjectSandbox work-hold alarm semantics
compute destruction
SANDBOX_SLEEP_AFTER/fallback inactivity policy
Container snapshot support
public MCP/REST schemas
~~~

## External research questions

Before coding answer:

1. What are current alarm retry limits/backoff semantics?
2. What happens when setAlarm is called during/after a retry?
3. What is the safest pattern to preserve indefinite future retry after the provider's bounded retry budget?
4. What generated Wrangler migration/config changes are required for another SQLite-backed DO?
5. Which current preview/request paths can mutate D1 without a workspace source mutation?

Record exact current docs/pinned behavior and implementation consequence.

---

# Engineering proof obligations

Activity:

~~~text
edit/write/exec potential mutation
→ activity marked before provider side effect

preview request
→ conservatively marks mutable activity before forwarding

unknown mutation outcome
→ epoch remains dirty
~~~

Scheduling:

~~~text
first mutation schedules idle and max-age due time
later mutations debounce idle but not first-dirty/max-age
alarm chooses the earliest due durability trigger
~~~

Concurrency:

~~~text
activity during checkpoint increments epoch
completed checkpoint acknowledges only targetEpoch
newer activity remains dirty
~~~

At-least-once/restart:

~~~text
duplicate alarm
DO eviction/restart
lost maintenance RPC response
→ same pending checkpoint intent inspected/reconciled
→ no blind new intent
~~~

Failure:

~~~text
checkpoint terminal/transient/unknown failure
→ no checkpointedEpoch advancement
→ pending/dirty state retained
→ bounded reschedule/retry
~~~

## Implementation playbook

### Milestone 1 — durable maintenance state + activity hooks

Create the ProjectMaintenance DO and typed client/helper. Persist epoch/timestamps transactionally. Wire only the concrete mutation/preview paths proven relevant.

Gate: deterministic DO tests prove debounce/max-age state transitions and activity-during-await behavior.

### Milestone 2 — alarm + private checkpoint invocation

Add WorkspaceMaintenance private RPC composition that creates/closes DB resources and calls Task-234 service by trusted internal Project ID + persisted intent ID.

Alarm persists intent before RPC and reconciles same intent after loss/retry.

Gate: real PostgreSQL checkpoint integration proves one automatic current checkpoint.

### Milestone 3 — native/restart/full proof

Exercise DO eviction/retry and actual DirectoryBackup+D1 checkpoint path; then full gate.

# Cross-cutting implementation rules

~~~text
- no global Cron
- no public maintenance endpoint
- no alarm exactly-once assumption
- no mutation marked clean before verified checkpoint completion
- no blind new intent after RPC loss
- no arbitrary sleeps
- no timeout increase
~~~

# Failure / recovery cases to implement

~~~text
alarm fires twice
alarm handler throws before RPC
checkpoint commits but RPC response is lost
ProjectMaintenance evicted with pending intent
activity arrives while checkpoint is running
checkpoint fails before/after provider durable side effect
built-in alarm retries near exhaustion
~~~

# Tests

Use Cloudflare Vitest DO alarm tooling for scheduler semantics and existing real PostgreSQL/native lanes for actual checkpoint behavior.

Mocks may prove pure scheduler transitions, not checkpoint durability.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm test:native
corepack pnpm check
git diff --check
~~~

A skipped native DirectoryBackup/D1 checkpoint path is not acceptance.

# Documentation impact

Update architecture/code architecture/configuration/testing with the new maintenance owner, activity-epoch semantics, automatic checkpoint policy and explicit statement that manual checkpoint is no longer required for ordinary durability.

Do not document idle retirement until Task 236.

# Acceptance criteria

- [ ] ProjectMaintenance owns durable Project-scoped checkpoint scheduling;
- [ ] mutable activity is marked before uncertain side effects;
- [ ] idle debounce automatically creates a verified checkpoint;
- [ ] maximum uncheckpointed age automatically creates a verified checkpoint;
- [ ] at-least-once alarms reuse one durable pending intent;
- [ ] activity during checkpoint remains dirty after completion;
- [ ] checkpoint failure never marks the target epoch durable;
- [ ] manual and automatic paths share Task-234 checkpoint service;
- [ ] focused/worker/native/full gates pass;
- [ ] docs/config ownership is updated.

# Stop condition

Stop when automatic checkpoints are reliable while compute remains running.

Do not destroy idle compute; Task 236 owns retirement.

# Non-goals

~~~text
- No idle Sandbox destruction
- No Container snapshots
- No global scheduler
- No agent reminders
- No public maintenance API
- No production rollout
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Maintenance state:
Activity hooks:
Alarm/retry model:
Automatic checkpoint proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
