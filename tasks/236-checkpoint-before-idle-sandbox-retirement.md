# Task 236 — Checkpoint-Before-Idle Sandbox Retirement

**Status:** Complete — 2026-10-05

**Priority:** P0  
**Parent:** [233 — Automatic Development Checkpointing and Idle Sandbox Retirement](233-automatic-development-checkpointing.md)  
**Depends on:** [235 — Durable Automatic Checkpoint Scheduler](235-durable-automatic-checkpoint-scheduler.md)

## Task-size gate — must pass before implementation

One outcome: VibeEasy's normal idle lifecycle explicitly retires physical Sandbox compute only after automatic checkpoint state is safe and no newer activity appeared.

Verify:

~~~text
[x] automatic checkpoint scheduling already exists from Task 235
[x] checkpoint protocol already exists from Task 234
[x] this task owns only idle decision + physical retirement + fallback relationship
[x] no Container snapshot feature
[x] <=3 milestones
~~~

If implementing retirement requires redesigning ProjectCoordinator lease ownership, split the defect rather than weaken its fencing.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Physical compute owner:

~~~text
ProjectSandbox
→ container lifecycle
→ setInactivityTimeout
→ destroyCompute
~~~

Private control owner:

~~~text
WorkspaceOperations
→ CloudflareWorkspaceComputeControl
→ ProjectSandbox.destroyCompute
~~~

Durability/scheduling:

~~~text
ProjectMaintenance from Task 235
→ automatic checkpoint intent
→ DevelopmentCheckpointService from Task 234
~~~

Provider inactivity timeout is currently configured through SANDBOX_SLEEP_AFTER and re-applied by ProjectSandbox running-container setup.

## B. Known-good repository pattern

Reuse typed ComputeDestruction attribution, private WorkspaceOperations, ProjectMaintenance durable state and current ProjectSandbox lifecycle checks.

Do not destroy compute directly from an alarm through raw Container APIs outside ProjectSandbox.

## C. State, race, and retry model

Idle retirement sequence:

~~~text
maintenance alarm reaches idle-retirement decision
→ if target epoch dirty, reconcile/complete checkpoint first
→ verify maintenance checkpointedEpoch covers target epoch
→ re-read maintenance activity epoch/timestamp
→ ask ProjectSandbox for atomic retire-if-still-idle decision
→ ProjectSandbox checks its own current physical activity/fences
→ mark destroying before external destroy await
→ destroy physical compute
→ record retirement outcome
~~~

Any activity after the checkpoint target was captured but before retirement invalidates retirement.

Required behavior:

~~~text
new activity during checkpoint
→ no retirement

new activity after checkpoint but before destroy admission
→ no retirement

destroy response lost
→ inspect compute before retry
→ never assume stopped

container already stopped by fallback
→ treat as cold observation
→ never fabricate that pre-stop checkpoint succeeded
~~~

## D. Trust and data-boundary model

Retirement is internal lifecycle control by trusted Project identity.

No public user/agent can supply:

~~~text
destruction purpose
correlation ID
idle cutoff
maintenance epoch
checkpoint intent
~~~

Telemetry records only safe phase/reason/timing identifiers.

## E. External guarantees vs observations

Cloudflare current lifecycle facts:

~~~text
runtime does not wake DO merely because Container stopped
internal Container processes do not count as provider activity
inactivity timeout is not a before-stop hook
DO restart may require timeout to be re-applied
alarms should run before intended idle stop and can keep work alive
~~~

Re-check current official Sandbox lifetime/save/stop docs before coding.

## F. Configuration and constant ownership

Normal idle policy belongs in RuntimeConfig/maintenance owner from Task 235.

Provider inactivity remains a separate fallback coordinate.

Required relationship:

~~~text
normal VibeEasy idle-retirement deadline
< provider inactivity fallback deadline

automatic durability alarm must have enough headroom to run before fallback

fallback remains long enough that ordinary alarm retry/checkpoint work is expected to run first
~~~

Do not choose values by making tests pass. Record the final defaults and rationale.

Do not increase checkpointTimeoutMs as part of this task.

## G. Applicable contract/developer rules

~~~text
Lifecycle decision → ProjectMaintenance + ProjectSandbox narrow inspection/retire API
Durability → Task-234/235 checkpoint state, not Container filesystem observation
Destruction → existing WorkspaceOperations/CloudflareWorkspaceComputeControl owner
Configuration → RuntimeConfig + existing environment/provider coordinate owner
Testing → deterministic race tests + native physical destroy/recovery proof
~~~

---

## Goal

Make VibeEasy explicitly checkpoint and retire idle Project Sandbox compute before the provider inactivity fallback normally fires.

## Why now / dependency

Task 235 bounds data loss with automatic checkpoints but leaves provider inactivity as the normal stopping mechanism. Cloudflare explicitly does not provide a reliable pre-stop callback, so VibeEasy needs to own the normal idle-retirement sequence.

This is the final child of parent 233.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
tasks/233-automatic-development-checkpointing.md
tasks/235-durable-automatic-checkpoint-scheduler.md
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/operations.ts
apps/platform/src/sandbox/runtime.ts
packages/config/src/policy.ts
current generated Wrangler/environment configuration
~~~

Official:

~~~text
https://developers.cloudflare.com/sandbox/files/save-a-sandbox-automatically/
https://developers.cloudflare.com/sandbox/manage/run-code-when-a-sandbox-stops/
https://developers.cloudflare.com/sandbox/concepts/lifetime/
https://developers.cloudflare.com/durable-objects/api/alarms/
~~~

## Current implementation / starting map

ProjectSandbox currently uses provider inactivity timeout and an alarm only for finite active-work holds. Expiry of that hold intentionally does not destroy compute. There is no checkpoint-before-idle retirement contract.

## Locked decisions / invariants

~~~text
- VibeEasy owns normal idle retirement
- checkpoint/current durable state is authority, not physical filesystem existence
- activity after checkpoint target cancels retirement
- physical destroy remains ProjectSandbox-owned
- provider inactivity remains fallback only
- lost destroy response is inspect-first
- unexpected fallback stop cannot be treated as successful checkpoint
- no Container snapshot durability
~~~

## Implementation decisions still open

~~~text
- exact idle-retirement default within Task-235 RuntimeConfig maintenance group
- exact narrow ProjectSandbox retire-if-idle input/state representation
- whether fallback SANDBOX_SLEEP_AFTER default needs adjustment to preserve required headroom
- exact safe retirement telemetry event names
~~~

## Scope

This task includes:

~~~text
idle retirement scheduling/decision
ProjectSandbox atomic physical-idle check
typed idle destruction purpose
fallback inactivity relationship/config
native destroy/recovery proof
~~~

### Expected to change

~~~text
ProjectMaintenance task-235 module/tests
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/operations.ts/runtime compute control
packages/config/src/policy.ts
environment/config projection if fallback changes
native lifecycle tests
~~~

### May change if required

~~~text
apps/platform/src/env.ts
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
~~~

### Do not change in this task

~~~text
checkpoint source/D1 protocol
automatic activity-epoch semantics except retirement integration
public MCP/REST APIs
Container snapshot feature
production/dispatch
~~~

## External research questions

Before coding answer:

1. Does the current provider still not deliver a reliable stop callback?
2. What events/provider calls reset Sandbox inactivity?
3. What happens to inactivity timeout across DO restart on the pinned runtime?
4. What alarm/fallback timing relationship is required to give automatic checkpoint retries useful headroom?
5. What exact observation proves physical compute is already cold after a lost destroy response?

Record official/pinned behavior separately from local observations.

---

# Engineering proof obligations

Safe idle:

~~~text
clean + idle
→ explicit destroy

dirty + idle
→ automatic checkpoint
→ verified target epoch
→ final no-new-activity check
→ explicit destroy
~~~

Race protection:

~~~text
activity during checkpoint
→ no destroy

activity between checkpoint and retirement
→ no destroy

active preview/request/work hold
→ no destroy
~~~

Unknown outcome:

~~~text
destroy response lost
→ inspect exact ProjectSandbox compute state
→ cold = converged success
→ still running/unknown = no blind second destructive action
~~~

Fallback:

~~~text
normal healthy path
→ VibeEasy retirement occurs before provider inactivity

maintenance/alarm path unavailable long enough
→ provider fallback may stop compute
→ next ensure restores latest durable checkpoint
→ no false claim that latest dirty epoch was saved
~~~

Restart:

~~~text
ProjectSandbox DO restart with running Container
→ inactivity fallback policy re-applied
→ maintenance state remains in separate durable owner
~~~

## Implementation playbook

### Milestone 1 — atomic retirement admission

Add the narrow ProjectSandbox physical-idle observation/admission required to reject retirement when activity/work is current. Add idle_retirement to typed destruction attribution if needed.

Gate: deterministic races prove activity wins over retirement.

### Milestone 2 — checkpoint then retire

Extend ProjectMaintenance alarm handling:

~~~text
idle due
→ checkpoint if required
→ verify epoch still unchanged
→ retire through private lifecycle owner
→ reconcile lost destroy response
~~~

Gate: automatic checkpoint + physical destroy passes with activity-during-checkpoint negative case.

### Milestone 3 — fallback/native recovery + full gate

Set/validate normal-retirement versus provider-fallback timing through canonical config, then prove physical cold recovery from latest automatic checkpoint.

# Cross-cutting implementation rules

~~~text
- no raw Container.destroy outside ProjectSandbox
- no stop callback assumption
- no filesystem-is-durable assumption
- no blind destroy retry
- no activity race ignored across await
- no arbitrary sleeps
- no timeout increase to fix tests
~~~

# Failure / recovery cases to implement

~~~text
checkpoint fails/unknown at idle
new activity during checkpoint
new activity immediately before destroy
preview WebSocket/request remains active
destroy completes but response is lost
provider fallback stops compute first
ProjectSandbox DO restarts while Container remains running
~~~

# Tests

Use deterministic DO/activity race tests and actual native Container destruction + subsequent ensure/DirectoryBackup+D1 recovery.

A mocked destroy is not physical recovery proof.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm test:native
corepack pnpm check
git diff --check
~~~

If a real-cloud lifecycle fact cannot be reproduced locally and is required for correctness, add the narrow explicit cloud acceptance command rather than weakening the invariant.

# Documentation impact

Update architecture/code architecture/configuration/testing/local development to state:

~~~text
manual checkpoint is optional for normal durability
automatic checkpoint bounds unsaved development state
VibeEasy owns normal idle retirement
provider inactivity timeout is fallback only
latest completed checkpoint is the crash-recovery boundary
~~~

Do not claim zero-loss crash recovery; work after the latest completed automatic checkpoint can still be lost under sudden physical failure.

# Acceptance criteria

- [x] idle dirty Project checkpoints before normal retirement;
- [x] idle clean Project can retire without redundant checkpoint;
- [x] final activity recheck prevents destroy after newer work;
- [x] active preview/request/work fences prevent unsafe retirement;
- [x] lost destroy response is inspect/reconcile, not blind retry;
- [x] normal VibeEasy retirement precedes provider inactivity fallback under configured policy;
- [x] fallback stop recovers from latest completed checkpoint without false durability claims;
- [x] ProjectSandbox restart re-applies fallback inactivity policy;
- [x] physical native cold recovery proves source+D1 restoration;
- [x] focused/worker/native/full gates pass;
- [x] docs/config ownership is updated.

# Stop condition

Stop when normal idle lifecycle is checkpoint-first and platform-controlled.

Do not add Container snapshot acceleration or production rollout.

# Non-goals

~~~text
- No Container snapshot cache
- No zero-loss promise for sudden host/OOM failure
- No global maintenance Cron
- No production rollout
- No agent-side checkpoint logic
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
Idle-retirement policy:
Provider-fallback policy:
Activity-race proof:
Lost-destroy reconciliation:
Physical recovery proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Implementation evidence — 2026-10-05

Implemented:
- ProjectMaintenance now schedules checkpoint-first idle retirement; clean idle state uses a separate retirement intent without another source/D1 capture.
- The private WorkspaceMaintenance continuation calls WorkspaceOperations → CloudflareWorkspaceComputeControl → ProjectSandbox under the existing Project lease. Verified dirty checkpoints retire before restarting writers.

Engineering evidence:
- authoritative path reused: DevelopmentCheckpointService, PostgreSQL checkpoint ledger, DirectoryBackup/R2 source and D1 snapshot services; existing ProjectCoordinator and physical compute control.
- invariants/atomicity/concurrency model: the intent captures an activity epoch; final maintenance coverage and physical activity must agree. Native calls, active holds, streaming requests and preview sockets veto retirement. The physical fence is published synchronously before persistence/provider awaits. A veto is persisted before restarting writers so ready-intent replay cannot retire older source after a lost response.
- config/constant ownership: RuntimeConfig owns maintenance delays; environment provider coordinates own SANDBOX_SLEEP_AFTER; generated Wrangler projection owns the private self-service binding.
- applicable contract/frontend/developer rules and proof: fresh PostgreSQL Project authorization after admission, one checkpoint protocol, bounded native streaming, observation without waking compute, typed destruction attribution and unchanged cold-preview behavior.
- shortcuts explicitly avoided: no raw alarm destroy, second checkpoint implementation, Container snapshots, timeout increase, global Cron, public API change or production rollout.

Research:
- Official [automatic-save guidance](https://developers.cloudflare.com/sandbox/files/save-a-sandbox-automatically/), [stop handling](https://developers.cloudflare.com/sandbox/manage/run-code-when-a-sandbox-stops/), [lifetime semantics](https://developers.cloudflare.com/sandbox/concepts/lifetime/), [alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) and [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) were reviewed against pinned Sandbox 1.0.0, Wrangler 4.147.0 and October 1 workerd/types.
- Documented guarantees: a Container stop does not wake its DO; processes alone do not count as provider activity; DO requests/streams/sockets do; running-container timeout must be reapplied after restart; alarms are at-least-once with finite automatic retries. Explicit watchdog rescheduling retains the durable intent beyond provider retries.
- Physical `container.running === false` establishes cold compute, not checkpoint success; a running container does not establish application readiness. Native tests establish local behavior separately from hosted provider evidence.

Idle-retirement policy:
- 90 seconds since explicit mutable activity. Existing 30-second checkpoint debounce, 60-second maximum dirty age and 30-second retry remain unchanged. Synthetic background dirtiness cannot postpone the idle deadline. A failed/unknown checkpoint retains its intent and cannot authorize destruction.

Provider-fallback policy:
- SANDBOX_SLEEP_AFTER changes from 2 minutes to 10 minutes in all environments. Configuration validates fallback strictly exceeds idle delay + admission budget + checkpoint budget + retry delay (90 + 60 + 300 + 30 = 480 seconds). Checkpoint timeout remains 300 seconds. This gives normal bounded work useful headroom; it is not a guarantee under provider failure or sustained contention.

Activity-race proof:
- Workerd tests cover new activity during capture and after coverage, duplicate alarms, synthetic dirty intervals, clean retirement, failed checkpoint and persisted veto across response loss/eviction.
- ProjectSandbox tests cover activity across awaited checks, native calls, active holds, requests/sockets, actual preview response streams and lifecycle restart. Stream accounting releases on EOF, cancellation and error without buffering.

Lost-destroy reconciliation:
- ProjectSandbox persists the exact retirement receipt before destroy. Cold inspection completes that receipt; warm uncertainty stays fenced and never repeats destroy. Constructor cold reconciliation precedes replacement work. Replaying a retired receipt cannot destroy replacement compute. Receipt persistence failures cannot request blind lease-recovery destruction; unexpected cold fallback clears a pre-destroy fence safely.

Physical recovery proof:
- Two independently owned native cases use the real manual/automatic checkpoint services, PostgreSQL, DirectoryBackup/R2, D1 and physical Container destroy/ensure. One completes actual idle destruction then injects response loss and proves one destroy; the other simulates unexpected physical stop after an uncheckpointed edit and proves that edit is absent after recovery. Both restore the latest automatic source and D1 pair; passive old/current intent replay neither wakes compute nor creates artifacts. Final local phase measurements: retirement manual capture 59.039s, automatic capture/retirement 55.677s, cold recovery 40.441s; unexpected-stop manual capture 60.023s, automatic capture 46.278s, physical destroy 0.375s, cold recovery 39.178s.

Tests:
- `corepack pnpm check --summarize`: 26/26 uncached tasks, 1,192 tests passed in 1m9.439s, including Platform unit 460, PostgreSQL integration 218, workerd 53 and configuration 24. Log: `/tmp/task236-check-completed.log`.
- Focused ProjectSandbox unit lifecycle tests: 35/35; bounded preview-stream tests: 3/3; workerd maintenance suite: 15/15 within the full gate.
- `git diff --check` passed. `corepack pnpm test:native --summarize`: 53/53 tests passed (7 PostgreSQL/native DB + 46 foundation); owned cleanup verified 18 DB and 95 foundation creations with zero residue. Duration: 16m17.232s, two uncached tasks. Log: `/tmp/task236-native-accepted.log`.

Failure/recovery evidence:
- First combined native journey hit its unchanged 240-second outer bound after one cold recovery and during the second. Evidence is preserved in `/tmp/task236-native.log`; owned cleanup verified 15 creations and zero residue. The two recovery scenarios now own independent fixtures with one complete recovery each and the original 240-second bound. Source/D1 assertions remain intact; no timeout increased.
- The initial F1/F5 native lease failure passed unchanged in isolation (2/2, 53.93 seconds; 6 owned creations, zero residue), recorded in `/tmp/task236-native-lease-isolated.log`. No historical I/O root-cause claim is made.
- A subsequent aggregate found a real keepalive admission regression (45/46 foundation tests, 95 owned creations, zero residue), preserved in `/tmp/task236-native-final.log`. Removing the premature destruction rejection restores coordinator effect admission and its established recycle fence. The unchanged failing test passed (1/1, 3.78 seconds; 3 owned creations, zero residue) in `/tmp/task236-native-keepalive.log` before the final aggregate.
- An earlier filtered native command exited without acceptance/cleanup summary and is not counted as proof. Sandbox-restricted workerd startup failed loopback permission; the authorized escalated run passed. Initial formatting failures were corrected; subsequent deterministic gates passed.

Provider/cloud/AX evidence:
- Native acceptance uses real local workerd/Container/DirectoryBackup/D1/PostgreSQL boundaries. Binding composition seams supply local DB coordinates and real private operations, rather than replacing capture, destroy or recovery. No hosted deployment or hosted lifecycle result is claimed. UI is unchanged; browser/AX acceptance is not required for this private lifecycle change.

Docs impact:
- Architecture, code architecture, configuration, testing and local-development docs now describe platform-owned idle retirement, optional explicit checkpoints, fallback headroom, conservative automatic durability and recovery from the latest completed source/D1 pair. Sudden failure may lose work after that pair; zero-loss recovery is not promised.

Deviations from task:
- The checkpoint service gains an internal verified continuation so writers remain quiesced through retirement under the existing lease. Source/D1 verification and PostgreSQL cutover semantics are unchanged. Native retirement/fallback scenarios use independent owned fixtures to avoid placing two full recovery journeys under one test clock.

Follow-ups intentionally not done:
- Container snapshots, production deployment/reset, hosted rollout, global maintenance scheduling and agent-side checkpoint behavior.

Completion: Task 236 and parent 233 are complete. The operator requested report/closure on 2026-10-05; the deterministic and native acceptance gates passed before closure. No deployment or reset was performed.
