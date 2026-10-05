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

Before this task there was no Project-level durable scheduler for automatic checkpointing. ProjectMaintenance now owns that scheduling independently. ProjectSandbox uses its own alarm for finite work-hold keepalive; releaseWork can delete that ProjectSandbox alarm without affecting maintenance.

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

- [x] ProjectMaintenance owns durable Project-scoped checkpoint scheduling;
- [x] mutable activity is marked before uncertain side effects;
- [x] idle debounce automatically creates a verified checkpoint;
- [x] maximum uncheckpointed age automatically creates a verified checkpoint;
- [x] at-least-once alarms reuse one durable pending intent;
- [x] activity during checkpoint remains dirty after completion;
- [x] checkpoint failure never marks the target epoch durable;
- [x] manual and automatic paths share Task-234 checkpoint service;
- [x] focused/worker/native/full gates pass;
- [x] docs/config ownership is updated.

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

## Implementation evidence — 2026-10-05 (completed)

Implemented:
- ProjectMaintenance owns Project-keyed SQLite activity/checkpoint epochs, first-dirty/last-mutable times and one pending checkpoint intent. Its alarm is independent of ProjectSandbox work holds and ProjectCoordinator leases.
- WorkspaceMaintenance is a private named WorkerEntrypoint, with a generated self-service binding and appended SQLite migration v7. AutomaticDevelopmentCheckpointService admits once, opens/closes a fresh DB scope, verifies active Project truth and delegates to Task 234's DevelopmentCheckpointService using the admitted lease.

Engineering evidence:
- Authoritative path reused: existing coordinator admission, Task-234 intent observation/capture/reconciliation and verified DirectoryBackup + D1 + PostgreSQL finalization. No second checkpoint protocol or schema was introduced.
- Invariants/atomicity/concurrency model: marking state and scheduling the alarm commit together in one DO storage transaction before runtime effects. Pending intent and watchdog persist before RPC. Completion acknowledges only the captured target epoch; the first newer activity time survives the await. No provider call spans a DB transaction.
- Config/constant ownership: RuntimeConfig.maintenance owns 30-second idle debounce, 60-second maximum first-dirty age and 30-second retry interval, with positive safe integer/cross-field validation and no new environment variables. Existing operation, admission, checkpoint, inactivity and test bounds are unchanged.
- Applicable contract/frontend/developer rules and proof: fresh user authorization precedes marking/provider access; internal system callers recheck active Project truth after admission. IDs/intents/epochs remain private; customer request/source/DB data is absent from maintenance storage. Tests retain real PostgreSQL and native artifact proof.
- Shortcuts explicitly avoided: no global Cron, generic scheduler/event bus, second checkpoint path, public maintenance route/schema, unknown-command replay, timeout increase, compute destruction or Container snapshots.

Research:
- Checked current official alarm API, DO rules, automatic Sandbox save guidance, Workers best practices, service-binding RPC, DO ID/name behavior and release/migration notes against Sandbox 1.0.0, Wrangler 4.147.0, Vitest plugin 1.3.6 and the October-1 local runtime. Compatibility date/flags stay unchanged.
- One alarm per DO; at-least-once delivery; thrown handlers have exponential backoff from two seconds with six retries. setAlarm replaces the schedule; retry applies to the most recent schedule. Explicit catch/reschedule preserves future work beyond the built-in retry budget; a pre-RPC watchdog covers interruption/lost response. No exact-time/exactly-once assumption is made.
- Current documentation supports ctx.id.name in new alarms created through getByName (alarms before March 15, 2026 lack the name). This new owner exclusively uses the trusted canonical internal Project UUID and named lookup.
- Current release notes offer declarative exports but explicitly retain existing migrations. The pinned configuration schema supports new_sqlite_classes; existing migration history is preserved and v7 appended. Local/types/deploy projections and generated binding types are checked.
- Preview forwarding is exclusively ProjectSandbox.fetch to the generated application port; GET, POST and WebSocket handshakes can mutate D1. Private semantic-port forwarding is not public preview. Authorized IDE reads may hydrate/install/start executable code, so all admitted source operations are conservatively marked.
- Official references: [alarms](https://developers.cloudflare.com/durable-objects/api/alarms/), [DO rules](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/), [automatic saves](https://developers.cloudflare.com/sandbox/files/save-a-sandbox-automatically/), [DO IDs](https://developers.cloudflare.com/durable-objects/api/id/), [release notes](https://developers.cloudflare.com/durable-objects/release-notes/), [RPC bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/).

Maintenance state:
- Fixed-size per-Project state stores activityEpoch, checkpointedEpoch, firstUncheckpointedAt, lastMutableActivityAt and pendingCheckpoint (intentId, targetEpoch, reason, retryAt and first newer activity time). No source/DB/provider payload is stored.

Activity hooks:
- HeadlessIdeService marks after fresh post-admission authorization and before entering admitted operations. State/log/process/preview-URL observation stays unmarked/non-waking. ProjectSandbox marks authorized warm preview requests before forwarding, without retaining content.
- After a completed checkpoint, running physical compute conservatively begins another dirty interval: background application code, unmanaged processes and established sockets can mutate without HTTP. No permanent monitor or runtime timer is added.

Alarm/retry model:
- Earliest idle/max-age deadline wins. Subsequent activity debounces idle but preserves first-dirty maximum age. A persisted pending intent dominates subsequent scheduling; retries reuse it.
- Failure/unknown/terminal rejection never advances checkpointedEpoch or discards dirty state. Explicit retries are bounded in rate; a terminal/unresolved intent stays fail-closed rather than minting a new identity. Success with newer activity schedules the next checkpoint.
- Automatic capture checks warm physical compute before preparation; it does not wake an empty runtime after unexpected loss. Completed intent observation still permits cold replay.

Automatic checkpoint proof:
- Real workerd/SQLite tests cover idle and max-age triggers, intent/watchdog persistence before the call, seven failed deliveries with eviction and same-intent recovery, newer activity during the checkpoint await, duplicate/early alarm and background intervals.
- Real PostgreSQL integration proves one automatic current pair and whole-service lost-return replay without capture/export/pointer rollback. Archived Project rejection precedes runtime work. Durable mark failure blocks admitted runtime effects.
- Preliminary native DB/fencing lane passed 6/6 with 14 owned Docker creations cleaned and zero residue. The final aggregate passed 52/52, including strengthened new-source/new-D1 automatic capture and cold replay assertions; the exact-source checkpoint case passed in 151.805 seconds within its unchanged 240-second test bound.

Tests:
- Platform unit: 443/443 (`/tmp/task235-unit.log`). Platform PostgreSQL integration: 212/212 (`/tmp/task235-integration-final.log`). Repository Worker lanes: seven successful tasks (`/tmp/task235-worker.log`). Final scheduler/entrypoint workerd file: 8/8 (`/tmp/task235-alarm-final.log`).
- Full deterministic gate: 1,161 tests, 26/26 successful tasks, zero cache hits, 1m19.955s (`/tmp/task235-check-complete.log`, repeated after mandatory activity capability and native fixture edits). Configured typechecks, AX/root, builds, architecture, lint, docs, configuration, starter D1 and Sandbox parity passed. Final static gate and whitespace check passed after native fixture cleanup edits.
- Preliminary native DB: 6/6, 4m12.239s, retry zero (`/tmp/task235-native-db.log`). Final full native aggregate: 52/52 (46 foundation + 6 DB), two successful tasks, zero cache hits, 13m12.353s (`/tmp/task235-native-final.log`). Cleanup verified 95 foundation + 14 DB owned creations, zero residue. All native retries remain zero.
- Initial integration had seven MCP transport failures because its explicit Env fixture lacked the new maintenance binding; supplying the narrow binding fixed them without changing assertions (`/tmp/task235-integration.log`).
- Initial scheduler fixture used test-context I/O inside another DO and due wall-clock alarms competing with helper delivery. DO-owned bindings/storage plus explicit helper delivery corrected the fixture (`/tmp/task235-alarm.log`, `/tmp/task235-alarm2.log`, `/tmp/task235-alarm3.log`). No product/test timeout was increased.
- Initial full gate failed because the pinned pool reports expected remote entrypoint rejections as unhandled errors (`/tmp/task235-check.log`). Direct owning-entrypoint invocation under real workerd retains both validation assertions and passes; no error suppression/filter was added.
- An exploratory filtered native invocation exited without a test/cleanup summary and is not counted as acceptance (`/tmp/task235-native-focused.log`). The complete DB lane provided actual test/cleanup evidence. Initial sandboxed workerd startup lacked loopback permission; the supported escalated local invocation passed.

Failure/recovery evidence:
- Failures retain one intent and dirty state through repeated delivery/eviction; successful completion acknowledges only its original epoch. Existing Task-234 PostgreSQL/native loss/reconciliation/fencing tests remain intact. Newly started background intervals prevent false clean state while application code runs.

Provider/cloud/AX evidence:
- Actual native image remains sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a. Native tests substitute the private binding call with the same production automatic-service composition and an owned PostgreSQL scope; they retain actual coordinator, DirectoryBackup, R2, local D1 and checkpoint protocol.
- No hosted/cloud acceptance, deployment or reset was performed. Existing deterministic AX assertions passed in the full gate; public REST/MCP schemas remain unchanged.

Docs impact:
- Updated architecture.md, code-architecture.md, configuration.md and testing.md for the maintenance owner, activity epochs, automatic policy, private composition, retry/failure semantics and proof boundaries. Updated agent-interface.md to remove the obsolete ordinary manual-checkpoint requirement while preserving explicit verified-save guidance. Idle retirement is not documented as implemented.

Deviations from task:
- Marking all admitted source operations is intentionally conservative because reads can hydrate/install/start customer code. Running compute starts another dirty interval to cover background writes; it uses the same alarm/policy, without a generic bus or second scheduler.
- Native preview fixtures now use canonical UUIDv7 Project selectors and shared lease-fixture cleanup removes maintenance state/alarms. The private-entrypoint validation test invokes its owner directly to avoid pinned remote expected-error reporting.

Follow-ups intentionally not done:
- Task 236 checkpoint-before-idle retirement and parent-233 closeout remain. No idle compute destruction, inactivity-policy change, Container snapshots, deployment or deferred runtime-plumbing simplification was implemented.
