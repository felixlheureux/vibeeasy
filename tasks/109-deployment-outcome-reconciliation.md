# Task 109 — Deployment Outcome Reconciliation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: reconcile deployments left in explicit unknown/reconciling/cancellation-race states by combining durable VibeEasy state with exact provider candidate/Workflow inspection, without inventing a provider-side activation concept that does not exist.

```text
- bounded deployment reconciliation handler + exact candidate/Workflow inspectors
- <=3 milestones
- one unknown-outcome/cancellation/cutover-repair model
- no generic resource reconciliation framework
```

## Goal

Make unresolved deployment states from Tasks 92/94/95/97 converge monotonically to truthful VibeEasy product state when enough evidence exists, while preserving `reconciling` when provider or durable evidence remains insufficient.

## Why now / dependency

Depends on Tasks 91, 92, 94, 95, 97, 104, and the Task-250 Workflow foundation. It closes the deployment-specific maintenance part of Task 34.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/94-workers-for-platforms-staging-publisher.md
tasks/95-production-health-and-activation.md
tasks/97-deployment-cancellation-semantics.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/project-vocabulary.md
docs/external-dependency-research.md
packages/db/src/schema/projects.ts
packages/db/src/schema/deployments.ts
current deployment service/Workflow/provider adapters
```

## Correct truth model after Tasks 94–95

```text
WfP provider truth
- immutable deployment-specific candidate script exists or does not exist;
- candidate settings/bindings/tags/content can be inspected by exact script identity.

VibeEasy product intent/activation truth
- projects.desired_deployment_id is the authoritative latest desired release pointer;
- projects.active_deployment_id is the authoritative Project production routing pointer;
- a deployment may be desired but not current, current but no longer desired, or superseded;
- deployment succeeded/current state must agree with the active pointer;
- there is no separate WfP "active deployment/version" to discover for the candidate.

Deployment-step truth
- fixed PostgreSQL deployment steps record product-visible phase completion/failure/reconciling state;
- a Workflow retry/restart must respect those durable step records.

Workflow truth
- deterministic Workflow instance/status/history shows orchestration progress/control only;
- Workflow complete/terminated/error does not override desired pointer, active pointer, durable step state, or external provider side-effect truth.
```

Therefore reconciliation must never ask "which WfP version is active?" or infer production routing from the newest script. It repairs product state from the Project DB pointer and exact provider candidate identity.

## Locked decisions / invariants

```text
- PostgreSQL Project/deployment state remains authoritative product truth;
- `projects.active_deployment_id == deployment.id` is conclusive local evidence that Task-95 cutover transaction committed;
- `projects.desired_deployment_id` is authoritative for whether an unresolved deployment is still eligible to continue/activate;
- a deployment that is no longer desired can reconcile already-admitted effects but cannot be resurrected into activation by maintenance;
- exact WfP candidate existence/ownership is provider-resource truth for candidate publish, not activation truth;
- Workflow status is supporting orchestration evidence only;
- `cancel_requested` never proves non-execution, rollback, or provider deletion;
- reconciliation only processes explicit unresolved/reconciling states, never routinely re-drives stable succeeded/failed/cancelled deployments;
- transitions are monotonic: never downgrade a verified active/succeeded deployment because a stale Workflow says terminated/errored;
- an active Project DB pointer whose exact WfP candidate is missing is a production integrity incident/unavailable state; never fall back automatically to latest/previous candidate;
- a non-active deployment candidate that exists after an ambiguous publish may allow publish phase repair/resume but does not imply successful deployment;
- provider inspection unavailable/ambiguous leaves state reconciling with backoff/operator visibility;
- fixed deployment-step state is consumed alongside Task-89 migration ledger/provenance, Task-94 candidate evidence and Task-95 active pointer;
- D1 migration unknown outcome remains owned by Task-89 migration ledger/reconciliation contract; this task consumes its state rather than guessing from candidate existence;
- provider calls happen outside DB transactions;
- repeated reconciliation is idempotent and bounded;
- no generic saga/resource reconciler across unrelated domains.
```

## Implementation decisions still open

```text
- exact unresolved deployment states/phase fields after Tasks 92–97 land;
- exact claim/lease/backoff fields reused from Task-105 maintenance patterns;
- exact repair transition when Project active pointer proves cutover but deployment success fields were not persisted;
- exact owning-domain signal for active candidate missing.
```

## Scope

### Expected to change

```text
bounded unresolved-deployment candidate query/claim
DeploymentService reconciliation method/state transitions
exact WfP candidate inspector + deterministic Workflow instance inspector reuse
focused state-repair/ambiguity/race tests
operator/typed telemetry visibility
```

### Do not change in this task

```text
WfP candidate upload algorithm
production routing/cutover semantics
D1 migration implementation
provider orphan inventory
persistent resource purge
rollback feature
```

## External research questions

Before coding verify pinned/current:

```text
1. WfP exact script details/settings/bindings/tags GET semantics and 404 behavior.
2. Workflow deterministic instance get/status semantics after complete/terminated/error/missing.
3. Any provider transient/error distinctions needed to avoid treating temporary inspection failure as missing.
```

Do not research or implement a WfP active-version endpoint unless current official WfP docs actually introduce one; Task-95 Project DB-pointer routing remains the locked product invariant otherwise.

# Engineering proof obligations

Prove at least these reconciliation cases:

```text
A. Task-95 activation transaction committed; response/Workflow acknowledgement lost
   projects.active_deployment_id == deployment.id
   exact candidate exists/owned
   → deployment converges/repairs to succeeded/current as needed.

B. candidate publish committed; response/local phase persistence lost
   candidate exact identity exists with expected Project/deployment/artifact metadata
   active pointer != deployment.id
   → repair publish/staged phase and allow Workflow/domain resume; do NOT mark succeeded.

C. cancel_requested but activation transaction committed first
   active pointer == deployment.id
   → succeeded/current wins; never cancelled.

D. cancel_requested before activation; Workflow terminated; candidate may exist inactive
   active pointer != deployment.id
   all earlier phase outcomes are known/non-ambiguous
   → may converge to cancelled according to Task-97 state machine; inactive candidate remains cleanup-owned.

E. provider/phase side effect outcome still unknown
   → remain reconciling; no blind replay/terminal fabrication.

F. Project active pointer references deployment whose exact WfP candidate is missing
   → high-severity production integrity state/alert; do not select another candidate automatically.

G. stale Workflow reports errored/terminated after active pointer committed
   → Project DB active/succeeded truth wins; Workflow state cannot downgrade product.
```

Also prove:

```text
- two reconciliation workers cannot concurrently perform conflicting repairs for one deployment;
- terminal repair DB update is guarded by current expected state/pointer predicates;
- candidate inspection uses exact deterministic identity + Task-104 ownership, not WfP list newest/name heuristic;
- provider inspection failure leaves retry/backoff state without destructive side effect;
- reconciliation logs/correlation contain no customer source/provider secret.
```

## Prohibited shortcuts for this task

```text
- ask WfP "latest script" and make it active;
- infer active deployment from candidate creation time/name;
- Workflow status complete => succeeded;
- Workflow status terminated => cancelled;
- cancel_requested timestamp => cancelled;
- provider candidate exists => deployment succeeded;
- active candidate missing => automatically route previous/newest candidate;
- re-upload/re-migrate provider state directly in reconciler without owning phase contract;
- direct state UPDATE without expected-state/pointer predicate;
- unbounded scan of every historical deployment each run.
```

# Implementation playbook

## Milestone 1 — bounded unresolved selection + reconciliation claim

### Deliverable

Only explicit unresolved/reconciling deployment rows are selected in small pages and atomically claimed for one reconciliation attempt.

### Implementation direction

Reuse Task-105 maintenance lease/claim conventions where practical, but keep deployment transition logic inside DeploymentService. Stable terminal deployments are excluded except explicit integrity audits.

### Validate before continuing

Overlapping workers cannot both apply conflicting repairs; expired claim resumes safely.

## Milestone 2 — evidence matrix + monotonic durable convergence

### Deliverable

A single DeploymentService reconciliation method evaluates durable Project pointer/state plus narrow exact provider/Workflow evidence and performs only justified monotonic transitions.

### Implementation direction

Gather evidence outside transaction:

```text
load deployment/Project desired + active pointers
load fixed deployment-step state
inspect exact candidate if phase requires it
inspect deterministic Workflow status when useful
consume D1/migration provenance from owning records
```

Then perform a short guarded DB transaction that re-reads current state/pointer and applies the transition only if assumptions still hold. If state changed meanwhile, discard/re-evaluate rather than overwrite newer truth.

### Validate before continuing

Table-driven tests cover cases A–G above plus provider unavailable/mismatched ownership.

## Milestone 3 — real ambiguity/integrity fixture where feasible

### Deliverable

At least one real provider ambiguity is demonstrated and repaired without manual DB hacking through the normal reconciliation path.

### Preferred fixtures

Use deterministic scenarios such as:

```text
candidate PUT succeeds but local publish-phase persistence is intentionally failed/lost
or
activation DB transaction commits but surrounding Workflow/request response is intentionally lost
```

Then run reconciliation and prove correct durable/public state. A missing-active-candidate destructive fixture is optional and must be strictly fixture-owned; deterministic integration tests may be safer for that incident path.

# Failure / recovery cases to implement

```text
activation committed, acknowledgement lost
candidate publish committed, persistence lost
cancel races committed activation
cancel before activation with inactive candidate left behind
Workflow status contradictory/stale relative to Project DB pointer
provider candidate inspection unavailable
provider candidate ownership mismatch
active candidate missing
reconciliation worker crashes after evidence read/before DB update
```

# Tests

Required focused coverage:

```text
bounded claim/lease
Project DB desired + active pointers authoritative
candidate existence repairs publish step only
false cancelled/failed/succeeded states not fabricated
stale Workflow cannot downgrade active success
provider unavailable leaves reconciling
active missing candidate escalates without fallback
idempotent repeated reconciliation
state/pointer compare-and-set prevents stale overwrite
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured WfP/Workflow ambiguity fixture where feasible
```

# Documentation impact

Update maintenance/deployment docs to state the exact reconciliation truth hierarchy:

```text
projects.desired_deployment_id = latest release intent / activation eligibility
projects.active_deployment_id = production cutover truth
PostgreSQL deployment steps = product phase truth
WfP exact candidate = candidate resource truth
Workflow = queued/execution evidence
unknown evidence = remain reconciling
```

# Acceptance criteria

- [ ] unresolved deployments are reconciled in bounded overlap-safe batches;
- [ ] `projects.active_deployment_id` is treated as production activation truth and stale Workflow cannot override it;
- [ ] WfP candidate inspection repairs candidate-phase truth only and never implies activation by itself;
- [ ] cancellation cannot fabricate rollback/non-execution;
- [ ] active missing candidate becomes explicit production integrity incident with no heuristic fallback;
- [ ] provider-unavailable/ambiguous evidence remains safely reconcilable;
- [ ] repeated reconciliation is idempotent and compare-and-set guarded;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when deployment unknown outcomes converge monotonically and safely under the final immutable-candidate + Project DB-pointer model. Do not broaden into generic resource reconciliation or rollback.

# Non-goals

```text
- No generic workflow/reconciliation framework.
- No provider orphan inventory (Task 108).
- No automatic database/source rollback.
- No heuristic production fallback to another candidate.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- truth hierarchy/evidence matrix:
- compare-and-set convergence:
- ambiguous/provider-unavailable behavior:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
