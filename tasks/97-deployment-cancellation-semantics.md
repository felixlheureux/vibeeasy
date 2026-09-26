# Task 97 — Deployment Cancellation Semantics

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add truthful cooperative cancellation intent/state to the durable deployment model without fabricating rollback, provider undo, or proof of non-execution.

```text
- DeploymentService + Workflow termination/phase gates + public adapter
- <=3 milestones
- one cancellation/activation-race model
- maintenance reconciliation remains separate
```

## Goal

Allow cancellation to stop future deployment work where safely possible, while preserving truthful durable state for already-completed/uncertain side effects and ensuring an activation that actually committed cannot later be overwritten by `cancelled`.

## Why now / dependency

Depends on Tasks 92, 95, and 96. Tasks 108–109 later reconcile provider or activation uncertainty over time.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/94-workers-for-platforms-staging-publisher.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
current deployment state schema/service/Workflow class
```

## Current upstream research — revalidate before implementation

Current Cloudflare Workflows instance controls include:

```text
pause()
resume()
restart()
terminate({ rollback?: boolean })
status()
```

Current documented semantics:

```text
- terminate stops the Workflow instance and it cannot be resumed;
- terminate({ rollback: true }) runs registered Workflow rollback handlers for eligible completed steps;
- rollback handlers are application-defined compensations, not automatic undo of external provider side effects;
- Workflow status may be queued/running/waiting/waitingForPause/paused/errored/terminated/complete/unknown (and provider API may expose rollingBack);
- terminating a Workflow does not prove an in-flight external HTTP/provider request had no effect.
```

Authoritative references:

```text
https://developers.cloudflare.com/workflows/build/workers-api/
https://developers.cloudflare.com/workflows/build/trigger-workflows/
https://developers.cloudflare.com/api/resources/workflows/subresources/instances/subresources/status/
```

Do not use Workflow rollback as a generic production rollback engine.

## Locked decisions / invariants

```text
- cancellation begins as durable VibeEasy `cancel_requested` intent;
- cancel requested != cancelled;
- cancel requested != rollback;
- cancel requested != proof a provider step never executed;
- public cancellation never promises D1 migration rollback, Git rollback, candidate deletion, or production rollback;
- Workflow termination is control-plane assistance for stopping future orchestration, not product truth;
- Workflow rollback handlers may only be used for explicitly safe owned compensations and are not required for correctness;
- before each new external semantic phase, Workflow/application service checks durable cancellation intent;
- queued/not-started deployment can become cancelled only when no irreversible/uncertain phase needs reconciliation;
- already-uploaded inactive candidate may remain as owned orphan for maintenance; it does not need destructive synchronous deletion to call the deployment cancelled;
- activation is the Task-95 atomic DB pointer transaction; if it committed, succeeded/active truth wins over cancellation;
- uncertain activation or uncertain provider side effect remains reconciling, not cancelled;
- repeated cancellation request converges;
- provider/Workflow identities remain private.
```

## Implementation decisions still open

```text
- exact minimal status/field additions (`cancel_requested_at`, terminal cancelled, reconciling reuse, etc.);
- exact phase predicates for terminal cancelled vs reconciling;
- whether to call Workflow terminate immediately after durable cancellation intent or rely on cooperative gates first for certain phases;
- any narrow rollback handler only for proven-safe platform-owned temporary cleanup.
```

## Scope

### Expected to change

```text
deployment schema/status only if required
DeploymentService cancellation method/state transitions
Workflow phase cancellation gates + terminate integration
protocol/MCP/REST cancellation operation and safe result
focused race/failure tests
```

### Do not change in this task

```text
candidate upload architecture
activation routing model
maintenance sweep implementation
D1 migration rollback
source-history rollback
```

## External research questions

Before coding verify pinned Workflows behavior for:

```text
terminate on queued/running/waiting/terminal instance
status after terminate
local test support
errors when terminate races with completion
whether in-flight step callback/provider I/O is actually interrupted or only Workflow execution state changes
```

Treat provider documentation gaps conservatively: termination cannot be proof an external side effect did not commit.

# Engineering proof obligations

Prove:

```text
- cancellation intent is persisted before attempting Workflow termination/control;
- every later semantic phase reads durable cancellation state before beginning a new side effect;
- cancel-before-start can reach terminal cancelled without executing build/provider phases;
- candidate already published but not active can end cancelled while preserving owned candidate for later cleanup;
- a provider step with unknown outcome causes reconciling/inspect-first state, not terminal cancelled;
- Task-95 activation transaction committed before/racing cancel → succeeded/current production remains authoritative;
- activation transaction did not commit → cancellation can prevent cutover;
- response loss from Workflow terminate is reconciled through VibeEasy state + Workflow status but never used to infer provider rollback;
- repeated cancel requests are idempotent/convergent;
- public tool effect/retry metadata reflects a durable production-control mutation.
```

## Prohibited shortcuts for this task

```text
- set status=cancelled immediately when cancel request arrives;
- terminate Workflow first and persist cancel intent afterward;
- terminate({rollback:true}) as a generic undo mechanism;
- delete candidate/D1/Git source synchronously to make cancellation look complete;
- assume Workflow terminated means provider call did not happen;
- overwrite succeeded/active deployment with cancelled after activation committed;
- rely only on Workflow status rather than PostgreSQL deployment state;
- blind retry of an uncertain provider phase after cancellation.
```

# Implementation playbook

## Milestone 1 — durable cancellation intent + state machine

### Deliverable

One authorized cancellation request records durable intent and state-machine transitions reject impossible outcomes.

### Implementation direction

Persist cancellation intent transactionally with a predicate against current product state. Terminal deployments return their existing truth; repeated cancel converges.

### Validate before continuing

State-machine tests cover queued, running, reconciling, succeeded, failed, already-cancelled, repeated cancel.

## Milestone 2 — cooperative Workflow phase gates + termination

### Deliverable

Workflow stops beginning new external phases after cancellation intent and attempts provider Workflow termination where appropriate.

### Implementation direction

At every phase boundary:

```text
reload durable deployment
if cancel requested:
  classify completed/uncertain effects
  either finalize cancelled, remain reconciling, or stop future work
else:
  continue next semantic phase
```

Call deterministic Workflow instance `terminate()` as control assistance, but classify product outcome independently.

### Validate before continuing

Inject cancel during build, migration/publish, and health. No later phase starts after the next cooperative gate.

## Milestone 3 — activation race + public semantics

### Deliverable

Cancellation racing Task-95 atomic cutover yields truthful final public state.

### Implementation direction

Inject exact race orderings:

```text
cancel commits before activation transaction → activation predicate refuses cutover
activation transaction commits before cancel predicate → deployment stays succeeded/current
cancel + provider phase unknown → reconciling
```

Expose one compact cancellation tool/result through canonical service path.

# Failure / recovery cases to implement

```text
cancel before Workflow starts
cancel during pure build
cancel during D1 migration or candidate upload
cancel after candidate publish but before health
cancel racing with activation transaction
repeated cancel
Workflow terminate response lost/throws because instance completed concurrently
provider phase outcome unknown at cancellation time
```

# Tests

Required coverage:

```text
durable intent-before-terminate ordering
queued cancellation prevents execution
phase gates stop future side effects
published inactive candidate can be orphaned safely
unknown side effect → reconciling, not cancelled
activation-before-cancel stays succeeded
cancel-before-activation blocks pointer update
repeated cancel converges
public metadata/result truthful
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured Workflow terminate/race smoke when useful
```

Cloudflare now supports Workflow instance lifecycle methods locally in current Wrangler; use local provider-lifecycle tests where they genuinely prove runtime semantics, and real cloud only for behavior local mode cannot establish.

# Documentation impact

Update agent-interface/deployment docs with the exact distinction:

```text
cancel_requested = durable intent to stop future work
cancelled = terminal product state only when safe to assert
reconciling = side-effect truth still uncertain
succeeded/current = activation actually committed
```

# Acceptance criteria

- [ ] cancellation intent is durable before Workflow control calls;
- [ ] future phases stop cooperatively after cancellation where safe;
- [ ] unknown/in-flight provider effects are never mislabeled cancelled;
- [ ] activation/cancellation race follows the atomic active-pointer truth;
- [ ] Workflow rollback is not used as generic production rollback;
- [ ] repeated cancel converges and public semantics are provider-neutral;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when cancellation semantics are truthful and race-safe. Do not implement long-term maintenance reconciliation or rollback features.

# Non-goals

```text
- No production rollback engine.
- No D1 migration rollback.
- No generic cancellation framework.
- No maintenance sweep.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- cancellation state machine:
- Workflow/provider interaction:
- activation race proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
