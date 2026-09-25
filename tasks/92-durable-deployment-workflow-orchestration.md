# Task 92 — Durable Deployment Workflow Orchestration

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: execute Task-91 deployment intents through one durable Cloudflare Workflow-owned orchestration path with persisted product phase state.

```text
- Workflow binding/class + DeploymentService phase persistence
- <=3 milestones
- one retry/resume/unknown-step-outcome model
- no concrete build/publisher implementation beyond narrow ports
```

If implementation starts designing builder internals, Workers-for-Platforms upload payloads, activation, cancellation policy, or public history, stop. Those are separate tasks.

## Goal

Make deployment execution survive request/Worker loss by starting exactly one recoverable Workflow instance per durable Project deployment intent and by treating every external phase as a resumable/reconcilable semantic operation rather than assuming Workflow retries make provider side effects exactly-once.

## Why now / dependency

Depends on Task 91. Task 81 consumes the durable queued/executing model; Tasks 93–95 plug concrete build/publish/activation implementations into the orchestration seam.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/deployments/service.ts
packages/db/src/schema/deployments.ts
current wrangler/config/generated Worker bindings
```

## Current implementation / starting map

Today `DeploymentService.execute()` is an in-request imperative chain:

```text
queued → building
builder.build
status=deploying
publisher.stage
publisher.verify
publisher.activate
transaction: succeeded + projects.active_deployment_id
```

The code already has useful narrow ports:

```text
DeploymentBuilder
ProductionSource
ProductionPublisher
```

Preserve that application/provider separation. Replace the request-lifetime orchestration, not the domain ports with a generic Workflow abstraction.

## Current upstream research — revalidate before implementation

Current Cloudflare Workflows behavior relevant to this task:

```text
- a Worker binding can create/get Workflow instances;
- create({ id, params }) accepts a caller-provided ID up to the documented limit;
- create with an already-used retained ID throws rather than silently creating another instance;
- get(id) retrieves that specific instance;
- step.do persists a successful step result and resumes after completed steps;
- Workflow event params are effectively immutable across execution; durable evolving state must not live only in the event object;
- step retries do NOT by themselves make an external provider side effect exactly-once when the provider committed but the step callback failed before Workflow persisted success;
- Workflow status/history is provider orchestration evidence, not VibeEasy product truth.
```

Authoritative sources to re-check:

```text
https://developers.cloudflare.com/workflows/build/workers-api/
https://developers.cloudflare.com/workflows/get-started/guide/
https://developers.cloudflare.com/workflows/build/events-and-parameters/
pinned generated Workflow binding types
```

## Locked decisions / invariants

```text
- PostgreSQL deployment state is authoritative product state;
- Workflow instance/history is orchestration state, not public source of truth;
- one durable deployment ID deterministically maps to one internal Workflow instance ID;
- public request returns only after deployment intent is durable and Workflow start is known/reconcilable;
- Workflow/provider calls never run inside a DB transaction;
- each semantic external phase has a durable before/after state or an explicit inspect/reconcile contract;
- a completed Workflow step result may prevent re-running pure/idempotent preparation work, but does not replace provider reconciliation for uncertain side effects;
- provider/Workflow IDs remain internal;
- Workflow params carry immutable identifiers only; mutable orchestration truth is read from PostgreSQL/step results;
- Project identity/ownership comes from the durable deployment record, never Workflow parameters supplied by a caller;
- no deployment microservice is introduced.
```

## Implementation decisions still open

```text
- exact deterministic Workflow instance-ID encoding derived from deployment internal ID;
- exact minimal deployment phase enum/fields needed for later tasks;
- exact step boundaries after inspecting provider port contracts;
- whether Workflow instance ID is derivable only or also persisted for diagnostics.
```

## Scope

### Expected to change

```text
apps/platform deployment orchestration/service
Cloudflare Workflow class/binding/config
packages/db deployment phase/state fields only if required
focused Workflow start/retry/resume integration tests
```

### May change if required

```text
small deployment execution port interfaces so concrete phases can expose inspect/reconcile semantics later
```

### Do not change in this task

```text
clean builder implementation
Workers-for-Platforms concrete upload/staging
D1 migration implementation
health/activation implementation
public deployment history surface
cancellation behavior
```

## External research questions

Before coding, verify against the pinned runtime/types:

```text
1. Exact create/get semantics for caller-supplied Workflow instance IDs.
2. Exact retained-ID conflict/error behavior and retention implication for deterministic IDs.
3. step.do retry/timeout semantics and what counts as a persisted completed step.
4. Workflow instance status values useful for diagnostics only.
5. Local/test support for Workflows and what must be tested with a real Cloudflare fixture instead.
```

Do not infer external-side-effect exactly-once behavior from `step.do` durability.

# Engineering proof obligations

Prove:

```text
- the deployment DB row exists before Workflow creation is attempted;
- two concurrent start attempts for one deployment derive the same Workflow ID;
- if create succeeds but its response is lost, get(deterministicId) reconciles the existing instance instead of creating a second one;
- provider/network calls happen outside transactions;
- restart/retry resumes from persisted semantic phase state;
- a phase port can represent/handle `provider committed + local phase persistence missing` without the Workflow blindly repeating it;
- Workflow status cannot overwrite newer PostgreSQL product truth;
- no public result contains Workflow instance identity.
```

## Prohibited shortcuts for this task

```text
- random Workflow ID generated on every retry;
- `try create; catch => create again`;
- storing all mutable deployment progress only in Workflow event params;
- assuming step.do makes external APIs exactly-once;
- one giant step.do callback containing build + migrate + upload + activate;
- direct provider calls from the Workflow class that bypass DeploymentService/domain ports;
- mapping Workflow `errored` directly to product `failed` without considering unknown external outcomes.
```

# Implementation playbook

## Milestone 1 — deterministic Workflow start/reconciliation

### Deliverable

One durable Task-91 deployment intent maps to one deterministic Workflow instance.

### Implementation direction

```text
durable deployment row exists
→ derive deterministic internal workflow ID from deployment ID
→ create({ id, params: immutable deployment identity })
→ on ambiguous/error start, inspect get(id)
→ persist/emit only internal diagnostic linkage as needed
```

Validate payload with current protocol/runtime validation rather than trusting TypeScript generics alone.

### Validate before continuing

Inject concurrent start and lost-create-response behavior. Exactly one Workflow identity must be observed.

**Gate:** do not implement phase flow until start/reconciliation is deterministic.

## Milestone 2 — persisted semantic phase orchestration

### Deliverable

The Workflow calls narrow deployment phase methods/stubs and persists product phase transitions in PostgreSQL around those calls.

### Implementation direction

Keep Workflow steps small enough that retry scope matches one semantic phase. Prefer a pattern conceptually like:

```text
step: load durable deployment state
step: build phase application call
step: resource/migration phase application call
step: publish phase application call
step: health/activation phase application call
```

Each application call must be able to see whether its semantic effect is already complete or needs reconciliation.

Do not freeze speculative provider details in this task; concrete Tasks 93–95 own those contracts.

### Validate before continuing

Fake ports prove a completed semantic phase is not re-executed after Workflow retry/restart.

## Milestone 3 — crash/unknown-outcome orchestration tests

### Deliverable

Deterministic tests cover failure between an external semantic success and local phase persistence.

### Implementation direction

Inject at least:

```text
provider phase reports success then DB update fails
provider phase throws outcome-unknown
Workflow callback throws after application service recorded completion
Worker/request disappears after Workflow create
```

The next attempt must inspect durable state/reconcile rather than reset the deployment or replay blindly.

# Failure / recovery cases to implement

```text
Workflow create succeeds, response lost
Workflow start called concurrently
request disappears immediately after start
step retried after process/runtime interruption
provider phase success + local phase persistence failure
provider phase outcome unknown
Workflow instance missing unexpectedly for a durable queued deployment
```

For each case, define whether the result is:

```text
reuse existing Workflow
resume from PostgreSQL
inspect/reconcile provider phase
terminal failure
explicit reconciling state
```

# Tests

Use deterministic fake phase ports for orchestration semantics. Concrete Cloudflare/GitHub/D1 behavior belongs to Tasks 93–95 and Task 98.

Required coverage:

```text
deterministic instance identity
concurrent/lost-response start convergence
step retry after completed semantic phase
provider-success/local-persistence-failure recovery seam
Workflow provider state never becomes public product state
```

# Verification ladder

```bash
# focused deployment/Workflow unit + integration tests
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
```

Run a small configured real Workflow start/get/retry smoke if the local runtime cannot prove the pinned provider behavior. Report skipped/unavailable accurately.

# Documentation impact

Update architecture/platform-infrastructure docs for:

```text
PostgreSQL = product source of truth
Workflow = durable orchestration engine
external phases still require explicit idempotency/reconciliation
```

# Acceptance criteria

- [ ] one durable deployment maps to one deterministic/recoverable Workflow instance;
- [ ] create-response loss/concurrent start does not create a second orchestration instance;
- [ ] PostgreSQL remains authoritative product state;
- [ ] phase calls happen outside DB transactions and resume through narrow application ports;
- [ ] Workflow retries do not blindly duplicate uncertain provider side effects;
- [ ] Workflow/provider identities remain internal;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when deployment orchestration is durable, restart-safe, and provider-port-driven. Do not implement builder, WfP publishing, health/activation, public API, or cancellation details.

# Non-goals

```text
- No concrete build runtime.
- No WfP publisher/activation implementation.
- No deployment microservice.
- No generic saga/workflow framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- Workflow identity/retry model:
- external-side-effect reconciliation seam:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
