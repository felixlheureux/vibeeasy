# Task 236 — Checkpoint-Before-Idle Sandbox Retirement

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

- [ ] idle dirty Project checkpoints before normal retirement;
- [ ] idle clean Project can retire without redundant checkpoint;
- [ ] final activity recheck prevents destroy after newer work;
- [ ] active preview/request/work fences prevent unsafe retirement;
- [ ] lost destroy response is inspect/reconcile, not blind retry;
- [ ] normal VibeEasy retirement precedes provider inactivity fallback under configured policy;
- [ ] fallback stop recovers from latest completed checkpoint without false durability claims;
- [ ] ProjectSandbox restart re-applies fallback inactivity policy;
- [ ] physical native cold recovery proves source+D1 restoration;
- [ ] focused/worker/native/full gates pass;
- [ ] docs/config ownership is updated.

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
