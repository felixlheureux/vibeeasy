# Task 252 — Retirement-only automatic development checkpointing

**Status:** Ready — next executable task.

**Priority:** P0

**Depends on:** [233 — Automatic development checkpointing and idle Sandbox retirement](233-automatic-development-checkpointing.md), [234 — Reusable caller-identified development checkpoint service](234-reusable-development-checkpoint-service.md), [235 — Durable automatic checkpoint scheduler](235-durable-automatic-checkpoint-scheduler.md), [236 — Checkpoint-before-idle Sandbox retirement](236-checkpoint-before-idle-sandbox-retirement.md), and [251 — Workspace-scoped Project name and Unicode slug normalization](251-project-name-slug-normalization.md), all complete.

**Blocks:** the development-only subset of [35 — Closed-beta product golden E2E](35-closed-beta-product-golden-e2e.md), then Production D1 work.

## Task-size gate — must pass before implementation

This is one executable follow-up task. It does not reopen Tasks 233–236.

~~~text
[x] one dominant mergeable outcome:
    automatic checkpoints happen only as part of real idle retirement,
    never because active development has been quiet/dirty for 30/60 seconds

[x] tightly coupled implementation boundaries:
    ProjectMaintenance scheduling/state
    retirement-only internal checkpoint admission/veto
    maintenance RuntimeConfig + focused tests/docs

[x] <=3 implementation milestones

[x] one primary failure/recovery model:
    persisted retirement intent + same-intent retry/inspection under at-least-once alarms

[x] no new checkpoint/storage protocol
[x] no online SQLite/D1 snapshot project
[x] one reviewable PR-sized diff
~~~

If implementation starts requiring an online D1 snapshot protocol, a new source-write barrier, ProjectCoordinator redesign, or broad process-supervision changes, stop. Those are separate future architecture work, not this beta correction.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Re-read latest main before editing. Other agents may have pushed changes.

Current automatic maintenance path:

~~~text
potentially mutating Project activity
→ markProjectMutableActivity
→ ProjectMaintenance durable activity/checkpoint state
→ ProjectMaintenance alarm
→ WorkspaceMaintenance private binding
→ AutomaticDevelopmentCheckpointService
→ DevelopmentCheckpointService
→ ProjectCoordinator lease
→ hard local checkpoint quiescence
→ DirectoryBackup source + development D1 snapshot
→ PostgreSQL checkpoint finalization
→ optional checkpoint-covered idle retirement
~~~

Current manual path intentionally converges on the same checkpoint implementation:

~~~text
explicit workspace.checkpoint
→ admitted IDE service
→ DevelopmentCheckpointService
→ verified source + D1 pair
~~~

Current Task-235 scheduler behavior is the regression:

~~~text
dirty activity quiet for idleCheckpointDelayMs (30s)
OR
dirty for maxUncheckpointedAgeMs (60s)
→ automatic checkpoint
→ DevelopmentCheckpointService hard-stops the managed dev role
→ source + D1 checkpoint
→ restart dev role
~~~

Current Task-236 retirement behavior is the part to preserve:

~~~text
real idle-retirement deadline
→ if dirty, checkpoint the exact target epoch
→ final activity + physical-work checks
→ retire compute only when still safe
~~~

Desired beta path:

~~~text
activity
→ persist dirty/activity truth
→ schedule only the idle-retirement deadline

before retirement deadline
→ no automatic checkpoint
→ no dev-server quiescence
→ no checkpoint Project lease competing with ordinary development

retirement deadline
→ if clean:
     final retirement path, no checkpoint

→ if dirty:
     first prove retirement/checkpoint quiescence is currently eligible
     if active preview/request/socket/native work vetoes retirement:
       defer/re-arm
       DO NOT checkpoint
       DO NOT advance checkpointedEpoch

     otherwise:
       persist/reuse one retirement checkpoint intent
       checkpoint with retirement semantics
       verify exact source + D1 pair
       re-check activity/physical fences
       retire compute if still eligible
~~~

The beta change is about when the existing checkpoint is invoked. It is not permission to create a second checkpoint implementation.

## B. Known-good repository pattern

Reuse the existing Task-236 lifecycle:

- `apps/platform/src/sandbox/project-maintenance.ts` for Project-keyed durable scheduling and intent ownership;
- `apps/platform/src/sandbox/maintenance.ts` for the private WorkspaceMaintenance composition;
- `apps/platform/src/ide/automatic-checkpoint.ts` for trusted system checkpoint admission;
- `apps/platform/src/ide/development-checkpoint-service.ts` for the single checkpoint protocol;
- `ProjectSandbox.idleComputeAvailable()` as the pre-quiescence physical-activity veto;
- `ProjectSandbox.retireIdleCompute()` + `retirementAllowed()` for the final physical destruction fence;
- the existing unknown-outcome/same-intent reconciliation behavior.

Do not introduce a second scheduler, global Cron, alternate checkpoint service, generic job framework, or a new D1 locking subsystem.

A narrow internal result such as “checkpointed” versus “deferred/busy” may be introduced if that is the clearest way to prevent a veto from being mistaken for checkpoint success. Do not expose it publicly.

## C. State, race, and retry model

Authoritative state remains:

~~~text
ProjectMaintenance Durable Object
→ scheduling/activity epoch + pending retirement/checkpoint identity

PostgreSQL checkpoint ledger/current pointer
→ durable source + D1 checkpoint business truth

ProjectSandbox
→ physical activity/destruction/uncertainty truth
~~~

Required state semantics:

~~~text
explicit/mutating activity
→ activityEpoch advances
→ lastActivityAt advances
→ Project remains dirty until a verified checkpoint covers the epoch
→ alarm is scheduled for idle retirement, not an earlier safety checkpoint

retirement alarm + dirty epoch
→ persist/reuse one intent before remote/runtime work
→ pre-quiescence physical availability check

availability veto
→ no DevelopmentCheckpointService call
→ no dev/semantic stop
→ no checkpointedEpoch advance
→ no fake clean state
→ re-arm bounded retirement retry

checkpoint succeeds
→ only the captured target epoch becomes covered

new activity during checkpoint
→ retirement coverage fails
→ no physical retirement
→ runtime resumes under existing conservative semantics
→ newer epoch stays dirty
→ next retirement deadline follows the newer explicit activity

checkpoint/transport outcome unknown
→ preserve the exact intent/evidence
→ inspect/reconcile; never blindly create a fresh checkpoint or destroy compute

destroy outcome unknown
→ preserve Task-236 inspect-first fencing
~~~

A retirement attempt racing with a newly admitted user/agent operation may serialize at the existing Project lease. This task must eliminate routine 30/60-second checkpoint contention during active development; it must not weaken the lease or physical fences to make races disappear.

## D. Trust and data-boundary model

No public contract changes are required.

Trusted internal control data:

~~~text
internal Project UUID
maintenance epoch/timestamps
maintenance checkpoint/retirement intent
retirement boolean/outcome
ProjectCoordinator admission token
~~~

Untrusted/generated-application data remains untrusted:

~~~text
preview requests and bodies
source contents
D1 contents
process output
browser/HMR traffic
~~~

Do not make preview/application content choose checkpoint policy, retirement identity, epoch, or retry semantics.

## E. External guarantees vs observations

This task intentionally adds no new provider primitive.

Preserve the already established Cloudflare assumptions from Tasks 235–236:

~~~text
Durable Object alarms are at-least-once, not exactly-once
one scheduled alarm per Durable Object
provider inactivity is a fallback, not a pre-stop checkpoint callback
ProjectSandbox physical activity/fences remain the retirement authority
~~~

Before coding, re-read current pinned/runtime behavior only if the implementation changes alarm/provider lifecycle usage. Do not turn this task into a general Cloudflare/SQLite research project.

Repository completion records say Tasks 235–236 were not deployed. Re-check current main and current development rollout evidence before deciding whether persisted ProjectMaintenance compatibility is required. If another agent has since deployed this state shape, reconcile existing pending state conservatively; do not wipe Durable Object storage or invent a broad migration framework without evidence.

## F. Configuration and constant ownership

Read [configuration.md](../docs/configuration.md) before editing policy.

Current `RuntimeConfig.maintenance` owns:

~~~text
idleCheckpointDelayMs       = 30_000
maxUncheckpointedAgeMs      = 60_000
idleRetirementDelayMs       = 90_000
alarmRetryDelayMs           = 30_000
~~~

For the accepted beta policy, `idleCheckpointDelayMs` and `maxUncheckpointedAgeMs` no longer represent desired runtime behavior.

Implementation requirement:

~~~text
search every consumer first

if they become semantically unused:
→ remove them from RuntimeConfig schema/defaults/tests/docs
→ remove obsolete cross-field validation

do NOT:
→ set them to huge values
→ hide them behind a feature flag
→ leave dead public-ish runtime knobs "for later"
→ add environment overrides
~~~

Keep `idleRetirementDelayMs` and `alarmRetryDelayMs` under the existing maintenance RuntimeConfig owner.

The provider fallback relationship remains a separate environment/provider coordinate. `SANDBOX_SLEEP_AFTER` must remain longer than the normal idle-retirement/checkpoint/retry window. Do not change admission, checkpoint, browser, readiness, or provider inactivity timeouts merely to make this bug disappear.

Timeout investigation result:

~~~text
Expired clock:
Project admission can exhaust its existing 60-second wait behind an automatic checkpoint lease.

Failing phase:
interactive workspace operation waits behind periodic automatic checkpoint work.

Actual awaited invariant:
exclusive Project mutation lease, not legitimately slow user work.

Cause classification:
product/runtime scheduling correctness defect.

Why timeout change is not justified:
the checkpoint should not be running during active development in this beta policy.
~~~

## G. Applicable contract/frontend/developer rules

Applicable rules:

~~~text
Changed behavior/check
→ docs/testing.md
→ use the lowest-cost proof that demonstrates scheduler/retirement semantics,
  then a focused real-cloud preview regression because the original outage surfaced in cloud

Configuration
→ docs/configuration.md + packages/config/src/policy.ts
→ one maintenance policy owner; remove obsolete active-checkpoint knobs instead of duplicating them

Local/cloud runtime behavior
→ docs/local-development.md where affected
→ development deployment and cloud acceptance must target the explicit development/test environment
  with owned cleanup; never production

Errors/recovery
→ existing VibeEasyError + Task-236 unknown-outcome model
→ a retirement veto is not checkpoint success and unknown checkpoint/destroy outcomes remain fenced
~~~

Not applicable:

~~~text
no public REST/MCP schema change
no control-panel UI change
no new form/query/router behavior
no authentication change
no production deployment contract change
~~~

---

# Prohibited shortcut implementations

Do not satisfy this task by:

~~~text
- increasing any timeout;
- making automatic checkpoints merely less frequent;
- changing 30s/60s to very large values;
- adding a "disable checkpoints" environment variable;
- disabling checkpoint-before-retirement;
- treating a retirement availability veto as checkpoint success;
- advancing checkpointedEpoch when no verified checkpoint occurred;
- calling DevelopmentCheckpointService after idleComputeAvailable vetoes retirement;
- killing/restarting Vite merely to test whether retirement is possible;
- weakening ProjectCoordinator admission/fencing;
- weakening unknown-outcome handling or blindly retrying checkpoint/destroy effects;
- replacing the current quiesced D1 checkpoint with direct manipulation of Wrangler SQLite files;
- adding an online SQLite backup/write-barrier design;
- resetting ProjectMaintenance Durable Object storage to avoid state reconciliation;
- modifying completed Tasks 233–236 to rewrite their historical completion record;
- weakening/removing the preview/HMR or retirement race tests just to get green.
~~~

---

## Goal

Make automatic development checkpointing retirement-only for beta: active development remains uninterrupted, while dirty state is still verified and checkpointed immediately before VibeEasy-owned idle Sandbox retirement.

## Why now / dependency

Tasks 233–236 are complete and established a strong checkpoint and retirement protocol, but real-cloud development exposed a product regression in the Task-235 trigger policy.

Observed failure:

~~~text
browser document request
→ HTTP 200

automatic checkpoint begins
→ managed dev server is stopped

browser requests JS/modules
→ HTTP 503
→ application never renders

checkpoint finishes
→ dev server restarts
~~~

A separate interactive failure reproduced:

~~~text
workspace.exec
→ queued behind automatic checkpoint Project lease
→ existing 60-second admission wait exhausted
→ project_admission_stopped
~~~

The deterministic/local gates did not catch the user-visible cloud interruption. Increasing browser, admission, checkpoint, or readiness timeouts does not fix it.

Human beta decision:

~~~text
during active development
→ no periodic automatic checkpoint

explicit workspace.checkpoint
→ still available and unchanged

normal idle retirement
→ if dirty, checkpoint first
→ retire only after verified durability + final activity/physical checks

unexpected physical loss during an active session
→ may lose work since the latest completed manual/retirement checkpoint
→ accepted beta limitation
→ document truthfully; do not claim zero-loss durability
~~~

This task must land before the development-only Task-35 real-LLM/cross-assistant/mobile acceptance so that acceptance exercises the intended beta lifecycle.

## Required context

Read before editing:

~~~text
AGENTS.md
docs/task-authoring.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md only if provider behavior must be revalidated

tasks/233-automatic-development-checkpointing.md
tasks/234-reusable-development-checkpoint-service.md
tasks/235-durable-automatic-checkpoint-scheduler.md
tasks/236-checkpoint-before-idle-sandbox-retirement.md

apps/platform/src/sandbox/project-maintenance.ts
apps/platform/src/sandbox/maintenance.ts
apps/platform/src/ide/automatic-checkpoint.ts
apps/platform/src/ide/development-checkpoint-service.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/tests/runtime/project-maintenance.runtime.test.ts
packages/config/src/policy.ts
packages/config/tests/policy.test.ts
tests/cloud/preview-hmr.cloud.test.ts
tests/cloud/development-process-lifecycle.cloud.test.ts
~~~

Refresh all paths from current main before changing them.

## Current implementation / starting map

Primary implementation files:

~~~text
apps/platform/src/sandbox/project-maintenance.ts
→ due() chooses 30s idle / 60s max-age automatic checkpoints for dirty state
→ alarm() persists checkpoint intent and invokes WorkspaceMaintenance.checkpoint
→ successful background-active checkpoint creates another synthetic dirty interval
→ also owns Task-236 retirement state

apps/platform/src/ide/automatic-checkpoint.ts
→ acquires Project lease
→ checks retirement availability when retire=true
→ current veto path defers retirement but still continues into DevelopmentCheckpointService

apps/platform/src/sandbox/maintenance.ts
→ composes automatic checkpoint + retirement capabilities

apps/platform/src/sandbox/project-sandbox.ts
→ idleComputeAvailable() is the pre-quiescence active preview/request/socket/native/work-hold veto
→ retireIdleCompute() owns final physical destruction fencing

packages/config/src/policy.ts
→ owns 30s/60s periodic checkpoint timing plus 90s retirement/retry policy

apps/platform/tests/runtime/project-maintenance.runtime.test.ts
→ currently proves both periodic idle/max-age checkpoints and Task-236 retirement races
~~~

Known-good pattern to preserve:

~~~text
Task-236 retirement continuation
→ retirement intent
→ pre-quiescence physical veto
→ one DevelopmentCheckpointService call only when retirement may proceed
→ cover exact target epoch
→ final ProjectMaintenance + ProjectSandbox checks
→ inspect-first physical destroy
~~~

## Locked decisions / invariants

~~~text
1. No periodic automatic checkpoint while development is active.

2. No 30-second quiet checkpoint and no 60-second max-dirty-age checkpoint.

3. Automatic checkpoint-before-idle-retirement remains mandatory for dirty state.

4. Explicit workspace.checkpoint remains available and continues using DevelopmentCheckpointService.

5. A physical retirement veto applies to the checkpoint itself:
   active preview requests/sockets, native calls, work holds or retirement uncertainty
   must prevent automatic quiescence/checkpointing for that retirement attempt.

6. The current hard checkpoint quiescence remains valid for:
   - explicit manual checkpoint;
   - an actually eligible idle-retirement checkpoint.
   Do not redesign it in this task.

7. Activity during a retirement checkpoint cancels retirement and remains dirty.

8. Unknown checkpoint or destroy outcomes remain fenced/inspect-first.

9. Provider inactivity stays a longer fallback, never the normal checkpoint trigger.

10. Sudden/unexpected physical loss may lose active-session work after the latest completed checkpoint.
    That is an explicit beta trade-off, not a bug to hide with a zero-loss claim.

11. Retirement checkpoints are recovery/lifecycle durability only.
    Future production release work continues to use explicit checkpoint/release semantics;
    do not make an idle-retirement checkpoint a production deployment trigger.

12. Completed Tasks 233–236 remain historical records and are not rewritten.
~~~

## Implementation decisions still open

~~~text
- exact narrow internal result type for "retirement deferred; no checkpoint happened";
- whether obsolete maintenance state fields can be removed cleanly or should be retained temporarily
  solely for proven persisted-state compatibility;
- whether the existing PendingCheckpoint reason field can be simplified without obscuring replay semantics;
- exact focused test helper/fake-clock shape;
- whether a tiny private helper belongs in project-maintenance.ts or automatic-checkpoint.ts.
~~~

Prefer the smallest current architecture. Do not rename broad classes/services merely because “automatic checkpoint” now means a narrower lifecycle use.

## Scope

### Expected to change

~~~text
apps/platform/src/sandbox/project-maintenance.ts
apps/platform/src/ide/automatic-checkpoint.ts
apps/platform/tests/runtime/project-maintenance.runtime.test.ts
packages/config/src/policy.ts
packages/config/tests/policy.test.ts
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
~~~

### May change if required

~~~text
apps/platform/src/sandbox/maintenance.ts
tests/cloud/preview-hmr.cloud.test.ts
tests/cloud/development-process-lifecycle.cloud.test.ts
docs/testing.md
docs/local-development.md
architecture/configuration checks that encode the old 30s/60s policy
~~~

### Do not change in this task

~~~text
DevelopmentCheckpointService source+D1 protocol
WorkspaceManager checkpoint quiescence implementation
Wrangler/local-D1 snapshot format
ProjectCoordinator lease model or admission timeout
public REST/MCP schemas
control-panel UI
production D1/deployment code
Cloudflare Workflow work
completed task files 233–236
provider inactivity fallback unless current validation proves an existing relationship is broken
~~~

## External research questions

This task is intentionally internal-policy-first. Only research external behavior if the current code forces a provider decision.

If needed, record:

~~~text
1. Are the pinned Durable Object alarm at-least-once/one-alarm semantics still the same?
2. Is provider inactivity still only a fallback with no reliable pre-stop checkpoint callback?
3. Has Task-235/236 ProjectMaintenance state actually been deployed anywhere since their "no deployment" completion record?
~~~

If answers 1–2 are unchanged, do not broaden the task into Cloudflare or SQLite research.

---

# Engineering proof obligations

### Active-development non-interruption

~~~text
dirty Project
→ advance through the former 30-second quiet point
→ no automatic checkpoint RPC

dirty Project
→ advance through the former 60-second maximum-age point
→ no automatic checkpoint RPC

continued explicit activity
→ retirement deadline moves with activity
→ no periodic checkpoint intent accumulates
~~~

Do not keep obsolete 30/60 config only to write these tests. Prefer proving that the only scheduled non-retry deadline is `idleRetirementDelayMs`.

### Active preview/work retirement veto

~~~text
retirement deadline reached
+ Project dirty
+ active preview socket/request/native call/work hold

→ pre-quiescence retirement availability veto
→ DevelopmentCheckpointService is NOT invoked
→ managed dev/semantic roles are NOT stopped
→ checkpointedEpoch does NOT advance
→ retirement is deferred/retried
~~~

This closes the subtle gap where the current service can defer destruction yet still perform the disruptive checkpoint.

### Dirty idle retirement

~~~text
retirement deadline reached
+ no physical activity veto
+ dirty target epoch

→ one persisted/reused intent
→ one retirement checkpoint attempt
→ verified exact source + D1 pair
→ exact epoch coverage
→ final no-new-activity check
→ physical retirement
~~~

### Clean idle retirement

~~~text
retirement deadline reached
+ checkpointed state already covers current epoch

→ no redundant checkpoint
→ final retirement path only
~~~

### Race and unknown outcome

~~~text
new activity during checkpoint
→ no retirement
→ newer epoch stays dirty
→ runtime remains/resumes usable

checkpoint response lost/unknown
→ same intent retained
→ no false clean state
→ no blind new checkpoint

destroy response lost/unknown
→ existing Task-236 inspect-first fence remains
~~~

### Manual checkpoint

~~~text
explicit workspace.checkpoint
→ still quiesces and creates verified source+D1 pair
→ existing idempotency/unknown-outcome semantics unchanged
~~~

### Unexpected physical loss

~~~text
active uncheckpointed state disappears unexpectedly
→ do not fabricate a successful checkpoint
→ latest completed checkpoint remains recovery truth
→ beta documentation explicitly permits loss after that point
~~~

---

# Implementation playbook

## Milestone 1 — Make Project maintenance retirement-only

### Deliverable

ProjectMaintenance no longer creates automatic checkpoints from active-development quiet/max-age timers.

A dirty automatic checkpoint exists only as the durability step of an actual idle-retirement attempt.

### Implementation direction

1. Re-read current ProjectMaintenance state transitions and all activity-hook callsites.
2. Change normal due-time calculation so activity schedules the retirement deadline only.
3. Preserve pending retry deadlines for an already admitted retirement/checkpoint effect.
4. Remove creation of idle/max-age periodic checkpoint intents.
5. Remove the post-checkpoint synthetic “start another dirty interval so checkpoint again” loop; background/physical activity should veto retirement rather than cause periodic checkpoint churn.
6. Preserve clean-idle retirement.
7. Ensure a dirty retirement attempt uses `retire=true` semantics from creation, not a later heuristic based on current time.

### Expected touch points

~~~text
apps/platform/src/sandbox/project-maintenance.ts
apps/platform/tests/runtime/project-maintenance.runtime.test.ts
~~~

### Validate before continuing

~~~text
activity schedules idle retirement, not 30/60 checkpoint
early/duplicate alarms do not checkpoint
dirty retirement creates retirement checkpoint
clean retirement skips checkpoint
activity races remain dirty and cannot retire
same-intent retry survives eviction/lost response
~~~

## Milestone 2 — Make the retirement veto prevent checkpoint quiescence

### Deliverable

If ProjectSandbox says retirement is not currently available, the automatic retirement path performs no checkpoint at all.

### Implementation direction

In the trusted internal automatic caller:

~~~text
retire=true
→ acquire the existing admission/fresh Project truth as required
→ evaluate existing idleComputeAvailable pre-quiescence veto

if vetoed:
→ persist/communicate deferred state
→ return without DevelopmentCheckpointService
→ do not report checkpoint success

if eligible:
→ invoke the existing DevelopmentCheckpointService
→ preserve Task-236 verified continuation and retirement callback
~~~

Choose the smallest internal contract that lets ProjectMaintenance distinguish:

~~~text
verified checkpoint happened
vs
retirement/checkpoint deferred before side effects
~~~

Do not use an exception for ordinary “currently busy” flow if a typed internal outcome is clearer and avoids noisy error telemetry.

### Expected touch points

~~~text
apps/platform/src/ide/automatic-checkpoint.ts
apps/platform/src/sandbox/maintenance.ts only if its private return type must change
apps/platform/src/sandbox/project-maintenance.ts
apps/platform/tests/runtime/project-maintenance.runtime.test.ts
~~~

### Validate before continuing

~~~text
veto does not call DevelopmentCheckpointService/runtime checkpoint preparation
veto does not advance checkpointedEpoch
veto does not destroy compute
veto keeps one bounded future retirement attempt
~~~

## Milestone 3 — Remove obsolete policy, update truth, and prove cloud UX

### Deliverable

The repository contains no active-development automatic-checkpoint policy knobs or documentation, and the deployed development path no longer reproduces the preview/agent interruption.

### Implementation direction

1. Search all uses of `idleCheckpointDelayMs` and `maxUncheckpointedAgeMs`.
2. If no longer semantically required, remove them from RuntimeConfig schema/defaults/tests and old cross-field validation.
3. Keep `idleRetirementDelayMs`/`alarmRetryDelayMs` under the same owner.
4. Update active docs:
   - active development is not periodically checkpointed;
   - manual checkpoint is explicit;
   - idle retirement checkpoints dirty state first;
   - unexpected physical loss can lose active work since the latest completed checkpoint.
5. Preserve completed task history.
6. Run the deterministic gate before any development deployment.
7. Use the standard explicit development deployment path only after deterministic checks pass.
8. Run focused real-cloud preview/HMR and development-process acceptance against the deployed change with owned cleanup.

Do not fix the cloud test by increasing DOM/network/admission timing.

---

# Cross-cutting implementation rules

~~~text
- refresh main before editing and again before committing;
- preserve concurrent changes;
- no unrelated cleanup/refactor;
- no new dependencies unless a concrete implementation need is proven;
- no public API/schema changes;
- no DB migration unless a real durable schema change is unavoidable and justified;
- no Durable Object storage reset as "migration";
- do not weaken telemetry/privacy boundaries;
- do not log source, D1 rows, preview bodies, cookies, tokens, or raw customer output;
- do not change Task-236 physical retirement ownership;
- do not change manual checkpoint semantics.
~~~

---

# Failure / recovery cases to implement

~~~text
early/duplicate alarm
→ no premature retirement/checkpoint; preserve correct deadline

active preview/socket/native/work hold at retirement deadline
→ defer without checkpoint/quiescence

new Project activity while retirement checkpoint awaits
→ target may complete durably
→ retirement denied
→ new epoch remains dirty

automatic checkpoint response lost after possible commit
→ inspect/reconcile same intent
→ never generate a blind replacement intent

checkpoint outcome unknown
→ no checkpointedEpoch advance without verified evidence
→ no retirement

destroy response lost
→ retain Task-236 retirement uncertainty/receipt
→ inspect before retry

already-cold compute
→ never fabricate capture of lost dirty state
→ preserve current conservative recovery truth

service/DO eviction
→ durable pending retirement/checkpoint identity survives
~~~

---

# Tests

Update existing tests rather than creating a parallel maintenance harness.

Required deterministic coverage:

~~~text
apps/platform/tests/runtime/project-maintenance.runtime.test.ts

- activity schedules only idle-retirement deadline
- former idle/max-age checkpoint behavior is absent
- dirty idle retirement checkpoints exactly once
- clean idle retirement does not checkpoint
- physical retirement veto causes no checkpoint
- activity during checkpoint prevents retirement
- lost response/eviction reuses exact intent
- unknown outcomes never mark clean
~~~

Configuration coverage:

~~~text
packages/config/tests/policy.test.ts

- obsolete active-checkpoint fields removed if no longer used
- idle-retirement/retry validation remains coherent
- no new environment projection
~~~

Keep or adapt meaningful existing Task-236 race/unknown-outcome tests. Do not delete them because their old fixture assumed the Task-235 timer policy.

Cloud regression:

~~~text
tests/cloud/preview-hmr.cloud.test.ts
→ HTTP document/assets remain available
→ Vite HMR socket remains healthy
→ source edit still hot-updates without a checkpoint-caused 503/disconnect

tests/cloud/development-process-lifecycle.cloud.test.ts
→ explicit/manual checkpoint still works and runtime resumes correctly
~~~

If the existing cloud tests cannot prove the original interruption is gone, add the smallest focused assertion/journey in the existing suite. Do not introduce a generic soak-test framework.

---

# Verification ladder

# 1. focused unit/schema/domain tests

~~~bash
corepack pnpm --filter @vibeeasy/config test
~~~

# 2. focused integration/runtime tests for real runtime invariants

~~~bash
corepack pnpm --filter @vibeeasy/platform exec vitest run \
  --config vitest.runtime.config.ts \
  tests/runtime/project-maintenance.runtime.test.ts
~~~

Run any focused automatic-checkpoint/maintenance integration tests added by the implementation.

# 3. architecture/contract checks when relevant

~~~bash
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm config:scan
~~~

# 4. affected package tier(s)

~~~bash
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/platform typecheck
~~~

# 5. full deterministic repository gate

~~~bash
corepack pnpm check
~~~

No cloud deployment before this is green.

# 6. focused development-cloud acceptance

After the normal explicit development deployment and preflight succeed:

~~~bash
corepack pnpm test:cloud -- tests/cloud/preview-hmr.cloud.test.ts
corepack pnpm test:cloud -- tests/cloud/development-process-lifecycle.cloud.test.ts
~~~

If the repository's current cloud runner syntax has changed, use the current documented equivalent rather than cargo-culting these commands.

Record exact deployment revision, focused cloud result, first failure evidence if any, and owned cleanup status.

Production deployment is forbidden in this task.

---

# Documentation impact

At minimum audit and correct:

~~~text
docs/architecture.md
→ remove the claim that periodic automatic checkpoints bound active-session loss
→ describe manual + retirement checkpoint durability truthfully

docs/code-architecture.md
→ ProjectMaintenance is an activity/dirty tracker + retirement scheduler
→ automatic system checkpoint exists only for retirement

docs/configuration.md
→ remove 30s/60s checkpoint policy knobs if removed from RuntimeConfig
→ retain retirement/retry + provider fallback relationship

docs/testing.md
→ mention focused retirement-only scheduler/preview regression only if the durable testing map changes
~~~

Do not rewrite Tasks 233–236. They are historical implementation/completion evidence.

---

# Acceptance criteria

- [ ] Dirty/active Project state does not trigger an automatic checkpoint merely because 30 seconds of quiet or 60 seconds of dirty age elapsed; the normal scheduled deadline is idle retirement.
- [ ] A retirement attempt vetoed by active preview/socket/request/native/work activity performs no DevelopmentCheckpointService checkpoint, no dev-server quiescence, no `checkpointedEpoch` advance, and no destruction.
- [ ] Dirty, genuinely idle compute still uses the existing verified source+D1 checkpoint before retirement; clean idle compute retires without a redundant checkpoint.
- [ ] Activity during checkpoint, lost checkpoint responses, DO eviction, and unknown checkpoint/destroy outcomes preserve Task-236 fencing and never falsely mark state durable/retired.
- [ ] Explicit `workspace.checkpoint` behavior and its existing durability/recovery semantics are unchanged.
- [ ] Obsolete active-checkpoint RuntimeConfig fields/validation/docs are removed rather than hidden behind larger values or feature flags, unless a current real consumer proves one is still needed.
- [ ] Focused runtime/config tests, affected package checks, architecture/docs/config scans, and the full deterministic repository gate pass without timeout increases.
- [ ] Development-cloud preview/HMR and explicit-checkpoint lifecycle acceptance pass on the deployed revision with owned cleanup; no checkpoint-caused 503/HMR interruption is observed.

---

# Stop condition

Stop and split a new task instead of expanding this one if correctness requires any of:

~~~text
online SQLite/D1 backup while writes continue
application-request DB write barrier
new filesystem snapshot primitive
ProjectCoordinator protocol redesign
process-supervisor redesign
public API change
production deployment behavior change
generic maintenance/job framework
~~~

If a focused regression still shows preview/HMR interruption after periodic active checkpoint calls are proven absent, capture first-failure evidence and create a narrow follow-up. Do not increase timeouts or redesign checkpoint storage speculatively.

---

# Non-goals

~~~text
no zero-loss active-session durability guarantee
no online checkpointing
no new checkpoint frequency
no background source sync daemon
no Container snapshot durability
no D1 WAL/file manipulation
no production release trigger from retirement checkpoint
no production deployment
no control-panel UI work
no broad runtime plumbing cleanup
no completed-task rewrite
~~~

---

# Completion report

When complete, append:

~~~text
Implementation:
- exact files/behavior changed
- whether obsolete RuntimeConfig fields were removed
- how retirement veto is represented internally
- how any pre-existing maintenance state was handled

Deterministic proof:
- focused config tests
- focused ProjectMaintenance/runtime tests
- affected package tests/typecheck
- architecture/docs/config scans
- full repository gate

Cloud proof:
- deployed development revision
- preview/HMR result
- explicit checkpoint lifecycle result
- cleanup verification

Preserved invariants:
- manual checkpoint
- exact source+D1 pair
- Project lease/fencing
- retirement activity checks
- unknown-outcome handling
- provider inactivity fallback

Limitations:
- active work after latest completed checkpoint may be lost on unexpected physical failure
- no zero-loss claim
- no production validation in this task
~~~
