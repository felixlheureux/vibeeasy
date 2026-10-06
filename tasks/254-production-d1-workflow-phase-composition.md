# Task 254 — Production D1 Workflow Phase Composition

**Status:** Complete — implemented and validated on 2026-10-05. Task 94 is next.

**Priority:** P0

**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)

**Depends on:** [88 — Production D1 Resource Provisioning](88-production-d1-resource-provisioning.md), [89 — Exact-Checkpoint Production D1 Migrations](89-exact-source-d1-migrations.md), [90 — Production D1 Binding Integration](90-production-d1-binding-integration.md), [92 — Durable Deployment Workflow and Step Orchestration](92-durable-deployment-workflow-orchestration.md), [253 — Production Migration Pre-Apply Recovery](253-production-migration-pre-apply-recovery.md), and [93 — Clean Exact-Checkpoint Deployment Builder](93-clean-exact-sha-deployment-builder.md), all complete.

**Successor:** [94 — Workers for Platforms Immutable Candidate Publisher](94-workers-for-platforms-staging-publisher.md)

## Task-size gate — must pass before implementation

This is one executable coding-agent task. It owns one missing production integration seam: make the real Deployment Workflow execute the already-completed production database and migration domains between build and publish.

Before assigning it, verify:

~~~text
[x] one dominant mergeable outcome:
    the real Deployment Workflow has concrete database + migrate phases
    backed by Tasks 88/89/253, with safe phase reconciliation

[x] approximately 30–90 minutes focused human-equivalent work in the common case

[x] tightly coupled boundaries only:
    DeploymentWorkflow phase composition
    production database phase adapter
    production migration phase adapter + focused integration/runtime proof

[x] <=3 implementation milestones

[x] one primary recovery model:
    DeploymentService re-enters phase reconcile after unknown external effect;
    reconcile is inspection-only and may never begin a new provider mutation

[x] no new D1 provisioning algorithm
[x] no new migration algorithm
[x] no WfP publication
[x] no health/activation
[x] one reviewable PR-sized diff
~~~

Mandatory split: if implementation requires redesigning Task 88's provider claim protocol, Task 89/253 migration admission semantics, Task 92's Workflow state machine, or Task 90's binding capability, stop and create a narrow follow-up instead.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Re-read latest main before editing. Other agents may have pushed changes.

The release path currently is:

~~~text
manual workspace.checkpoint
→ DevelopmentCheckpointLedger finalization
→ deployment intent + desiredDeploymentId
→ deterministic Cloudflare DeploymentWorkflow
→ DeploymentService fixed phase state

current concrete production composition:
build
→ createDeploymentBuilder(...)

missing concrete composition:
database
→ currently no production phase adapter

migrate
→ currently no production phase adapter

later:
publish
→ Task 94
health/activate
→ Task 95
~~~

The fixed semantic step order from Task 92 is authoritative:

~~~text
build
database
migrate
publish
health
activate
~~~

Current product/runtime ownership:

~~~text
build
→ Task 93
→ DeploymentBuilder / DeploymentBuildRunner

database
→ Task 88
→ ProductionDatabaseService
→ PostgreSQL production_databases
→ Cloudflare D1 provider

migrate
→ Tasks 89 + 253
→ ProductionMigrationService
→ PostgreSQL production_migration_runs
→ per-deployment ProductionMigrationRunner durable apply receipt
→ official D1 d1_migrations ledger

publication binding readiness
→ Task 90
→ ProductionDatabaseBindingResolver
→ consumed by Task 94, not by this task

workflow orchestration
→ Task 92
→ DeploymentService + DeploymentWorkflow
→ PostgreSQL deployment/deployment_steps truth
~~~

The exact current code gap is in `apps/platform/src/deployments/workflow.ts`:

~~~text
protected phases(...)
→ currently returns only:
   { build: createDeploymentBuilder(...) }

database + migrate
→ therefore fall through as unimplemented DeploymentPhase
→ any real Workflow stops before Task 94 can ever be reached
~~~

Do not create a parallel release runner. Extend this authoritative phase-composition seam.

## B. Known-good repository pattern

Reuse these exact established patterns:

~~~text
Task 93:
createDeploymentBuilder(...)
→ returns DeploymentPhase
→ DeploymentService owns phase admission/settlement

Task 88:
createProductionDatabaseService(db, env)
→ trusted deployment-only ProductionDatabaseService

Task 89/253:
createProductionMigrationService(db, env, deploymentId)
→ exact checkpoint/provider/manifest migration domain
→ runner durable admission fence
→ official ledger completion truth

Task 92:
DeploymentPhase {
  execute(context)
  reconcile(context)
}
→ execute may perform the phase effect
→ reconcile inspects the exact already-admitted effect
→ reconcile must never blindly replay an unknown external mutation
~~~

Prefer small explicit adapters over a generic “phase factory” abstraction.

## C. State, race, and retry model

Authoritative state is split deliberately:

~~~text
PostgreSQL deployment/deployment_steps
→ Workflow/product phase state

PostgreSQL production_databases
→ durable production D1 claim + exact provider identity once ready

PostgreSQL production_migration_runs
→ exact migration provenance + Project migration fence

ProductionMigrationRunner durable receipt
→ whether exact provider apply crossed migration admission

official D1 d1_migrations
→ provider-side applied migration truth
~~~

Required phase semantics:

### database.execute

~~~text
fresh DeploymentService admission already proved:
- this deployment is still eligible to begin the database phase
- prior build step succeeded
- no unresolved prior external phase is present

database.execute(context)
→ verify context Project/deployment identity as needed
→ call existing ProductionDatabaseService.ensure(projectId)
→ create/reconcile one persistent production D1 using Task-88 semantics
→ return only after exact provider identity is durably ready
~~~

### database.reconcile

This method exists specifically for:

~~~text
database execute may have reached Cloudflare/provider
+ DeploymentService local settlement was lost/unknown
→ phase re-enters in inspect mode
~~~

Therefore:

~~~text
database.reconcile MUST NOT call ProductionDatabaseService.ensure()
if ensure can issue POST create

reconcile must inspect only already-durable claim/provider truth:
- no claim / providerId absent with no conclusive provider identity
  → retry_safe only if existing Task-88 evidence proves no provider mutation could have been admitted;
    otherwise unknown
- ready claim with exact providerId
  → GET exact UUID and validate exact stored name/config/account
  → succeeded only on exact match
- persisted unready claim after an ambiguous create
  → inspect exact deterministic name/claim using read-only provider operations
  → if one compatible exact resource is conclusively observed and safe persistence of that observation
    is already an established Task-88 reconciliation operation, converge through a dedicated read-only
    reconciliation method; do NOT POST
  → insufficient evidence remains unknown
- conflicting/multiple/mismatched identity
  → unknown/terminal failure according to the existing Task-88 domain classification,
    never retry_safe
~~~

Do not infer “provider work did not happen” merely because PostgreSQL providerId is null.

If the current ProductionDatabaseService does not expose a narrow inspection/reconciliation capability that can satisfy this without a create, add the smallest deployment-domain method or read-only provider adapter operation. Do not redesign the claim protocol.

### migrate.execute

~~~text
database step succeeded
→ exact production database exists

migrate.execute(context)
→ call existing production migration domain for this deployment
→ preserve Tasks 89/253:
   exact checkpoint source
   exact provider UUID
   checksum provenance
   durable runner apply admission
   official ledger completion
→ return only when migration run is ready
~~~

It is acceptable for execute to call the existing admission-safe migration method because Task 253 makes exact phase re-entry safe at the migration domain boundary.

### migrate.reconcile

For an already-running/reconciling DeploymentService phase:

~~~text
reconcile is observation only

MUST NOT:
- begin first provider apply
- call a method that can create a new runner apply admission
- repeat SQL
- clear/block/replace provenance merely to make Workflow progress
~~~

It must inspect:

~~~text
production_migration_runs exact deployment row
+ exact checkpoint/provider/manifest provenance
+ runner admission receipt where needed
+ official D1 ledger using existing inspection capability
~~~

Classify:

~~~text
complete exact ledger + ready exact run
→ succeeded

proven no provider apply admission occurred
AND phase effect is safely retryable
→ retry_safe

matching durable apply admission exists but completion is not provable
→ unknown

partial ledger / unavailable ledger / provenance drift
→ unknown or terminal fail-closed according to existing migration-domain semantics
→ never retry_safe

conflicting runner receipt
→ unknown/fail-closed
~~~

Task 253's central invariant remains:

> No SQL replay after durable runner admission.

### races

~~~text
new desired deployment appears before database/migrate phase admission
→ Task 92 stops before the phase adapter is called

new desired deployment appears while an already-admitted database/migrate effect is running
→ exact effect may settle/reconcile
→ next phase is stopped by fresh desired-state gate
→ no stale activation

duplicate Workflow callback / named restart
→ DeploymentService + exact phase reconciliation converge on same durable identities
→ no duplicate D1 resource
→ no duplicate admitted migration apply
~~~

## D. Trust and data-boundary model

Trusted internal control data:

~~~text
internal Project UUID
deployment UUID
checkpoint UUID
production D1 claim/provider UUID
migration manifest digest
runner durable admission receipt
Workflow phase key/attempt
~~~

Untrusted data:

~~~text
customer migration source/SQL before Task-89 validation
provider response bodies
build artifacts before Task-93 validation
customer source
~~~

Secret/internal-only:

~~~text
PRODUCTION_D1_API_TOKEN
Cloudflare account ID
provider D1 UUID
migration runner credential environment
raw Cloudflare/provider errors
~~~

Public-safe behavior remains the existing deployment status/error model. This task adds no public DTO or provider identity.

## E. External guarantees vs observations

This task should not need new provider behavior.

Before coding, confirm only facts that materially affect the adapter:

~~~text
- current Task-88 CloudflareD1 provider operations still distinguish read-only list/get from create
- current Task-253 runner durable apply receipt semantics remain as implemented
- current Workflow retry/restart semantics still re-enter DeploymentService phase callbacks
~~~

Use official docs/current pinned source only if these assumptions changed.

Do not broaden this task into new D1/WfP research.

## F. Configuration and constant ownership

No new timeout, retry count, concurrency limit, size bound, environment variable, provider coordinate or product quota is expected.

Reuse:

~~~text
ProductionDatabaseService operation deadline
→ existing RuntimeConfig operations owner

ProductionMigrationService deadline
→ existing RuntimeConfig deployments owner

Workflow step timeout/retry
→ existing DeploymentWorkflow/RuntimeConfig deployment policy

D1 account/token
→ existing typed environment/config owner
~~~

If any test hits a timeout, follow `docs/testing.md` investigation policy. Do not raise an existing clock as part of this task.

## G. Applicable contract/frontend/developer rules

Applicable:

~~~text
changed backend behavior
→ docs/testing.md
→ real PostgreSQL + actual Workflow/workerd phase proof at the owning boundary

provider/runtime composition
→ docs/code-architecture.md
→ reuse narrow deployment domain capabilities; no provider API in Workflow class

configuration
→ docs/configuration.md
→ no new knobs; reuse existing owners

local/cloud startup/deployment
→ docs/local-development.md
→ no production deployment in this task; explicit real provider suites only if current assumptions changed
~~~

Not applicable:

~~~text
no public REST/MCP contract change
no UI/form/query/router work
no auth change
no WfP candidate upload
no production routing/cutover
~~~

---

# Prohibited shortcut implementations

Do not satisfy this task by:

~~~text
- calling raw Cloudflare D1 APIs directly from DeploymentWorkflow;
- calling ProductionDatabaseService.ensure() from database.reconcile if it can POST/create;
- calling ProductionMigrationService.migrate() from migrate.reconcile if it can admit first provider apply;
- treating providerId=null as proof that D1 create did not happen;
- treating absence of a ready migration row as proof that SQL never started;
- clearing a runner receipt or production_migration_runs row to make retry possible;
- issuing a second D1 POST after an unknown create outcome;
- replaying migration SQL after durable runner admission;
- marking a phase succeeded from Workflow state alone;
- marking retry_safe because an RPC threw before the caller saw a response;
- bypassing DeploymentService phase admission/settlement;
- adding a generic phase/saga/reconciliation framework;
- adding Cloudflare Queue;
- introducing a new idempotency token/table;
- adding a new environment variable;
- increasing timeout/retry budgets;
- weakening existing Task-88/89/253 tests;
- folding Task 94 WfP publication into this task.
~~~

---

## Goal

Wire the completed production D1 provisioning and exact migration domains into the real Deployment Workflow so the canonical release can progress safely from a verified build through `database` and `migrate` phases without replaying unknown provider effects.

## Why now / dependency

Tasks 88–90, 92, 253 and 93 are complete, but the actual `DeploymentWorkflow` on main composes only the build phase.

Today:

~~~text
Workflow build
→ concrete Task-93 phase

Workflow database
→ no phase
→ deployment_phase_not_implemented

Workflow migrate
→ unreachable
~~~

That means Task 94 cannot be exercised through the real release path even though production D1 primitives already exist.

This task closes only that integration gap.

Task 93 is closed by explicit operator acceptance; its retained standard native aggregate uncertainty must not be pulled into this task unless the new integration reproduces a relevant failure.

Task 94 must remain blocked until this task proves the real Workflow reaches a migration-ready state through the canonical database/migrate phases.

## Required context

Read before editing:

~~~text
AGENTS.md
docs/task-authoring.md
docs/code-architecture.md
docs/architecture.md
docs/configuration.md
docs/testing.md
docs/local-development.md

tasks/32-production-deployment-workflow.md
tasks/88-production-d1-resource-provisioning.md
tasks/89-exact-source-d1-migrations.md
tasks/90-production-d1-binding-integration.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/253-production-migration-pre-apply-recovery.md
tasks/93-clean-exact-sha-deployment-builder.md
tasks/94-workers-for-platforms-staging-publisher.md

apps/platform/src/deployments/workflow.ts
apps/platform/src/deployments/workflow-runner.ts
apps/platform/src/deployments/service.ts
apps/platform/src/deployments/production-database.ts
apps/platform/src/deployments/production-database-composition.ts
apps/platform/src/deployments/production-migrations.ts
apps/platform/src/deployments/production-migrations-composition.ts
apps/platform/src/sandbox/production-migration-runner.ts
apps/platform/tests/integration/deployment-workflow.integration.test.ts
apps/platform/tests/integration/production-database.integration.test.ts
apps/platform/tests/integration/production-migrations.integration.test.ts
~~~

Refresh these paths from current main. Paths are starting points, not permission to overwrite newer correct work.

## Current implementation / starting map

### Deployment Workflow

`apps/platform/src/deployments/workflow.ts` currently has:

~~~text
phases(db, deploymentId)
→ { build: createDeploymentBuilder(db, env, deploymentId) }
~~~

Task-92's fixed runner then calls:

~~~text
build
database
migrate
publish
health
activate
~~~

Any missing phase throws `deployment_phase_not_implemented`.

### Production database

`createProductionDatabaseService(db, env)` composes Task 88:

~~~text
ProductionDatabaseService.ensure(projectId)
→ durable deterministic claim
→ exact-name provider reconciliation
→ POST create only when no exact resource is observed
→ persist exact UUID
→ later ready calls GET exact UUID
~~~

Important: `ensure()` is intentionally mutating and therefore is not automatically a valid `DeploymentPhase.reconcile()` implementation.

### Production migrations

`createProductionMigrationService(db, env, deploymentId)` currently exposes:

~~~text
{ migrate: () => ProductionMigrationService.migrate(deploymentId) }
~~~

Task 253 makes `migrate()` safe to re-enter in normal execution by putting first-apply admission behind the per-deployment runner durable receipt.

But `DeploymentPhase.reconcile()` has a stricter meaning:

~~~text
effect may already be unknown
→ inspect exact effect only
→ do not admit a new effect
~~~

Therefore the adapter needs a read-only reconciliation seam; do not simply wire `migrate()` into both methods.

### Existing Workflow tests

`deployment-workflow.integration.test.ts` proves the real Workflow/DeploymentService state machine using fake phase-provider capabilities.

Keep those tests. Add composition-focused proof; do not replace Task-92's controlled fake-phase tests with real provider code.

## Locked decisions / invariants

~~~text
1. Workflow step order remains:
   build → database → migrate → publish → health → activate.

2. PostgreSQL deployment/deployment_steps remains phase/product truth.

3. database phase uses Task-88 ProductionDatabaseService; no second provisioning path.

4. migrate phase uses Tasks 89/253; no second migration runner/provenance model.

5. database/migrate execute paths may perform their owned effects.

6. database/migrate reconcile paths are inspection-only:
   they cannot create D1 or admit/replay SQL.

7. provider transport failure never proves non-execution.

8. providerId=null never by itself proves create did not occur.

9. matching migration apply receipt means SQL replay is forbidden.

10. official D1 ledger + exact provenance remains migration completion truth.

11. phase reconciliation may persist exact observed provider truth only through
    existing domain-owned convergence rules; it cannot manufacture a new identity.

12. supersession/cancellation gates remain owned by DeploymentService, not adapters.

13. Task-90 ProductionDatabaseBindingResolver remains publication readiness.
    Do not issue/bind DB capability in the database or migrate phase merely for convenience.

14. no public API change.

15. no production deployment/cutover.

16. completed predecessor task records remain unchanged except queue/dependency references explicitly required by this new follow-up.
~~~

## Implementation decisions still open

The implementing agent may decide, based on current code:

~~~text
- exact class/file names for ProductionDatabasePhase and ProductionMigrationPhase;
- whether adapters live beside composition modules or in one narrow deployment-phase composition file;
- smallest read-only Task-88 inspection/reconcile method shape;
- smallest read-only Task-253 migration inspection method shape;
- internal result mapping from domain inspection to:
  succeeded | retry_safe | unknown;
- whether common exact-context validation belongs in the adapter or existing domain service.
~~~

Do not make major semantics optional. The execute-vs-reconcile distinction above is locked.

## Scope

### Expected to change

~~~text
apps/platform/src/deployments/workflow.ts
apps/platform/src/deployments/production-database-composition.ts
apps/platform/src/deployments/production-migrations-composition.ts
one or two narrow production phase-adapter modules if appropriate
apps/platform/tests/integration/deployment-workflow.integration.test.ts
focused production database/migration integration tests for new inspection seams
~~~

### May change if required

~~~text
apps/platform/src/deployments/production-database.ts
apps/platform/src/deployments/production-migrations.ts
apps/platform/src/sandbox/production-migration-runner.ts
docs/architecture.md
docs/code-architecture.md
docs/testing.md
~~~

Changes in the domain modules must be narrow read-only reconciliation capabilities, not a redesign.

### Do not change in this task

~~~text
Task-93 builder/build runner/artifact contract
production D1 naming/claim/create algorithm
beta migration SQL compatibility policy
official cf migration execution mechanism
production database binding issuance semantics
WfP upload/publisher
candidate health
active_deployment_id cutover semantics
public deployment API/UI
Cloudflare Workflow control foundation
global concurrency policy
cancellation/retry public controls
production deployment
~~~

## External research questions

No new external research track is expected.

Before coding, only revalidate if current code/dependency behavior changed:

~~~text
1. Does CloudflareD1.list/get remain read-only while create is POST?
2. Does ProductionMigrationRunner still persist apply-started before provider execution?
3. Can DeploymentWorkflow retry/restart still re-enter a DeploymentService phase callback?
~~~

If all are unchanged, record that current predecessor evidence is reused and proceed.

If an external behavior change forces new provider semantics, stop and split research rather than expanding this integration task.

---

# Engineering proof obligations

## A. Real phase composition exists

~~~text
DeploymentWorkflow.phases(...)
→ build    = Task-93 adapter
→ database = Task-88 adapter
→ migrate  = Task-89/253 adapter

publish/health/activate
→ remain intentionally unimplemented until Tasks 94/95
~~~

A real Workflow must progress:

~~~text
build succeeded
→ database execute
→ database succeeded
→ migrate execute
→ migrate succeeded
→ then stop at publish as not implemented
~~~

That stop is expected before Task 94.

## B. Database happy path

~~~text
no production DB yet
→ database.execute
→ exactly one Task-88 ensure path
→ durable exact provider UUID ready
→ database step succeeded

duplicate/restarted completed step
→ DeploymentService sees step succeeded
→ no adapter call
~~~

## C. Database unknown-effect reconciliation

Inject:

~~~text
D1 create/provider effect may succeed
→ local DeploymentService phase settlement is lost
→ step becomes reconciling
→ Workflow/name restart
→ database.reconcile
~~~

Prove:

~~~text
- no POST/create during reconcile;
- exact stored/claimed identity is inspected;
- exact compatible provider resource can converge safely;
- ambiguous/missing/conflicting evidence never becomes succeeded;
- retry_safe is returned only when non-execution is actually proven.
~~~

Use an owned fake provider at the Task-88 port for deterministic failure injection; retain existing real-provider Task-88 evidence rather than adding unnecessary cloud resources.

## D. Migration happy path

~~~text
database ready
→ migrate.execute
→ exact Task-89/253 service
→ exact checkpoint migration bundle
→ one durable runner apply admission
→ official ledger complete
→ production_migration_runs ready
→ migrate step succeeded
~~~

## E. Migration unknown-effect reconciliation

Inject:

~~~text
migration apply admitted
→ response/phase settlement lost
→ deployment step reconciling
→ migrate.reconcile
~~~

Prove:

~~~text
- no new runner first-apply admission during reconcile;
- no second provider apply;
- complete exact ledger converges succeeded;
- matching admission + incomplete/unknown ledger remains unknown;
- partial ledger never becomes retry_safe;
- conflicting provenance/receipt fails closed.
~~~

Also prove:

~~~text
run persisted but provider apply was never admitted
→ reconcile may report retry_safe only when that fact is durably proven
→ DeploymentService can later execute the phase again through the normal execute/admission-safe path
→ reconcile itself does not start apply
~~~

## F. Supersession and ordering

~~~text
new desired release before database
→ database adapter not called

new desired release after database but before migrate
→ migrate adapter not called

new desired release during already-admitted migration
→ migration exact effect may reconcile
→ publish remains stopped
~~~

Task 92 already owns most state-machine proof; add only the composition assertions needed to show the real adapters obey it.

## G. No premature publication capability

After migrate succeeds:

~~~text
Task 90 can resolve the migration-ready DB capability
but
Task 254 does not upload/publish any WfP candidate
projects.active_deployment_id remains unchanged
~~~

This proves Task 94 receives a legitimate predecessor state.

---

# Implementation playbook

## Milestone 1 — add explicit production database Workflow phase

### Deliverable

A concrete `DeploymentPhase` backed by Task 88 is wired as the real `database` phase.

### Implementation direction

1. Add the smallest explicit phase adapter.
2. `execute(context)` calls the deployment-only Task-88 capability for `context.projectId`.
3. Add/reuse a read-only exact inspection/reconciliation method for `reconcile(context)`.
4. Map inspection to DeploymentPhase semantics conservatively.
5. Wire the adapter through `DeploymentWorkflow.phases()`.
6. Keep provider calls outside DeploymentService DB transactions; Task 92 already provides that boundary.

### Expected touch points

~~~text
apps/platform/src/deployments/workflow.ts
apps/platform/src/deployments/production-database-composition.ts
apps/platform/src/deployments/production-database.ts only if a read-only seam is needed
focused integration tests
~~~

### Validate before continuing

~~~text
execute can provision/reconcile exactly one D1
reconcile performs zero provider POSTs
ready exact UUID → succeeded
insufficient/ambiguous observation → unknown
proven no-effect case → retry_safe only if actually provable
no provider identity leaks in errors/results
~~~

Do not continue if the only implementation of reconcile is to call `ensure()`.

## Milestone 2 — add explicit production migration Workflow phase

### Deliverable

A concrete `DeploymentPhase` backed by Tasks 89/253 is wired as the real `migrate` phase.

### Implementation direction

1. `execute(context)` uses the existing admission-safe migration path for the exact deployment.
2. Add/reuse the smallest inspection-only migration reconciliation seam.
3. That seam may inspect:
   - PostgreSQL exact migration run;
   - official ledger via existing observer;
   - durable runner receipt if needed.
4. It must not create the first `apply-started` receipt.
5. It must not call provider apply.
6. Map exact observations to `succeeded | retry_safe | unknown`.
7. Wire it into `DeploymentWorkflow.phases()`.

### Expected touch points

~~~text
apps/platform/src/deployments/workflow.ts
apps/platform/src/deployments/production-migrations-composition.ts
apps/platform/src/deployments/production-migrations.ts
apps/platform/src/sandbox/production-migration-runner.ts only if read-only receipt inspection is needed
focused integration/runtime tests
~~~

### Validate before continuing

~~~text
execute preserves Task-253 one-admission behavior
reconcile never admits/replays apply
complete exact ledger → succeeded
unadmitted exact run → retry_safe only with durable proof
admitted/incomplete → unknown
partial/drift → never retry_safe
~~~

## Milestone 3 — prove canonical Workflow reaches publish boundary

### Deliverable

The actual production `DeploymentWorkflow` uses build + database + migrate concrete phases and reaches `publish` without provider publication.

### Implementation direction

Add a focused joined Workflow/PostgreSQL proof that uses the actual production phase composition where practical while substituting only the external provider seams needed for deterministic fault injection.

Required journey:

~~~text
ready manual checkpoint/deployment
→ actual Workflow
→ actual DeploymentService
→ real Task-93 build phase may be replaced by already-proven controlled build adapter if necessary to keep this task focused
→ actual database phase adapter
→ actual migrate phase adapter
→ database/migration durable truth ready
→ publish remains intentionally unavailable
→ Workflow errors/stops at publish
→ build/database/migrate PostgreSQL steps remain succeeded
→ no WfP/provider publication call exists
→ active deployment pointer unchanged
~~~

Do not repeat Task 93's expensive clean-build suite merely to prove phase composition. Reuse Task-93 evidence and test the new seams at the lowest faithful boundary.

---

# Cross-cutting implementation rules

~~~text
- preserve exact Task-92 phase names and order
- provider work stays outside PostgreSQL transactions
- fresh DB scopes per Workflow callback remain
- no public/provider IDs in Workflow result payloads
- no raw provider error bodies in telemetry
- no customer SQL/source in generic logs
- no generic phase factory/framework
- no automatic retry policy expansion
- no timeout changes
- no WfP operation
- no production deployment
~~~

---

# Failure / recovery cases to implement

~~~text
database provider create response lost
database provider identity persistence lost
database exact resource missing/drifted on reconcile
database multiple exact-name observations

migration run persisted before apply admission
migration apply admitted + response lost
migration complete ledger + lost local phase settlement
migration partial ledger
migration ledger inspection unavailable
migration runner receipt/provenance mismatch

Workflow restart at database
Workflow restart at migrate
supersession before database
supersession before migrate
supersession during already-admitted migration
~~~

Every case must preserve existing predecessor semantics. Do not create new error categories unless current canonical taxonomy is insufficient.

---

# Tests

Use existing owning suites; do not create a second deployment test architecture.

Required focused proof:

~~~text
production database integration
→ new read-only reconcile seam
→ assert reconcile never calls create/POST

production migration integration/runtime
→ new inspection-only phase seam
→ durable runner receipt/ledger cases
→ assert reconcile never calls apply/admit first effect

deployment Workflow integration
→ concrete database + migrate phases wired
→ restart/reconcile behavior through DeploymentService
→ canonical path reaches publish boundary
→ no publication/activation
~~~

Retain and rerun existing Task-92 fake-phase tests. They prove the generic state machine independently of concrete domain composition.

Real provider tests:

~~~text
Task 88 real D1 provider proof
Task 89 real D1 migration proof
Task 90 real binding proof

→ reuse their accepted evidence unless this task changes a provider assumption.
~~~

Do not create/delete new Cloudflare resources solely for this composition task when the provider contract itself is unchanged.

---

# Verification ladder

# 1. focused production database tests

Use the current exact selector, for example:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration production-database
~~~

# 2. focused production migration tests

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration production-migrations
corepack pnpm --filter @vibeeasy/platform test:runtime:migrations
~~~

# 3. deployment Workflow integration

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration deployment-workflow
~~~

If selectors have changed, use the current owning test command rather than adding duplicate scripts.

# 4. affected Platform package

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform typecheck
~~~

# 5. static/config/docs

~~~bash
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm docs:check
git diff --check
~~~

# 6. full deterministic repository gate

~~~bash
corepack pnpm check
~~~

No production deployment or live migration is authorized by this task.

---

# Documentation impact

Audit active docs and update only if current wording still says production D1 phases are unconfigured.

At minimum inspect:

~~~text
docs/architecture.md
docs/code-architecture.md
docs/testing.md
docs/local-development.md
tasks/32-production-deployment-workflow.md completion/queue wording
~~~

After this task, active truth should say:

~~~text
DeploymentWorkflow concrete phases:
build    → Task 93
database → Task 88
migrate  → Tasks 89/253
publish  → Task 94 pending
health   → Task 95 pending
activate → Task 95 pending
~~~

Preserve predecessor completion history. Do not rewrite Tasks 88/89/90/92/93/253 to pretend this integration existed earlier.

---

# Acceptance criteria

- [x] `DeploymentWorkflow.phases()` wires the real Task-88 production database phase and Task-89/253 migration phase in addition to Task-93 build.
- [x] Database `execute` uses the existing production-D1 claim/create/reconciliation domain; database `reconcile` is read-only and issues no D1 create/POST.
- [x] Database reconciliation returns `succeeded` only for exact validated provider truth, `retry_safe` only when non-execution is actually proven, and otherwise `unknown`/fail-closed.
- [x] Migration `execute` reuses Task-253's atomic durable apply-admission path; migration `reconcile` never creates first apply admission and never replays SQL.
- [x] Complete exact migration ledger/provenance converges succeeded; admitted-but-incomplete/unknown/partial migration truth cannot become retry-safe.
- [x] Workflow restart/re-entry at database or migrate converges through DeploymentService without duplicate D1 resources or duplicate migration apply.
- [x] Supersession/cancellation gates still prevent new database/migrate effects, while already-admitted effects may settle/reconcile without permitting later publish.
- [x] The canonical Workflow can progress through build → database → migrate and then stops at the intentionally unimplemented publish phase; no WfP candidate is created and `projects.active_deployment_id` is unchanged.
- [x] No public contract, provider identity exposure, new configuration knob, timeout increase, Cloudflare Queue, or generic orchestration framework is introduced.
- [x] Focused database/migration/Workflow tests, Platform integration/typecheck, architecture/config/docs checks, diff check and the full deterministic repository gate pass.

---

# Stop condition

Stop when the real Deployment Workflow has safe concrete `database` and `migrate` phases and can reach the publish boundary.

Do not implement Task 94 WfP publishing, Task 95 health/activation, Task 96 public deployment observation, Task 97 user/operator controls, or Task 98 cloud release acceptance.

If safe read-only reconciliation cannot be expressed using current Task-88/89/253 state without redesigning those domains, stop and create a narrow prerequisite task instead of hiding mutation inside `reconcile()`.

---

# Non-goals

~~~text
- No WfP upload/candidate
- No health check
- No active cutover
- No production deployment
- No new D1 provisioning protocol
- No new migration format/policy
- No destructive migration support
- No public retry/cancel surface
- No generic reconciliation daemon
- No Cloudflare Queue
- No generic saga framework
~~~

---

# Completion report

Implemented on 2026-10-05:

- Small database/migration phase adapters validate exact deployment/Project/checkpoint context before constructing capabilities. The unmodified DeploymentWorkflow composes build → database → migrate; DeploymentService retains admission, attempt, settlement and supersession/cancellation ownership.
- Database execute reuses Task-88 ensure. Inspection never inserts a claim or calls create; it validates exact account/name/configuration/UUID, reuses the domain compare-and-set to persist observed ready truth, and keeps missing/unresolved claims unknown.
- Migration execute reuses Tasks 89/253. Reconcile shares exact source/provenance/checksum/ledger validation but exits before claim insertion or apply. It can persist exact complete ledger truth as ready. Empty ledger + verified absent admission permits retry through the same runner fence; admitted incomplete, partial, unavailable or conflicting evidence stays unknown/fail-closed.
- ProductionMigrationRunner exposes storage-only admission observation without compute or writes. Absence while busy/uncertain cannot authorize retry; exact receipts survive eviction and conflicting receipts fail closed. Independent observer compute reads source as well as ledger so uncertain execution cannot prevent exact observation solely by fencing the apply runner.
- Actual workerd execution exposed two latent D1 transport defects: using global fetch as an instance method caused Illegal invocation, then redirect:error was rejected by the pinned runtime. A lexical fetch wrapper and manual redirect rejection fix both without changing the provisioning protocol or forwarding credentials to redirects.

Engineering evidence:

- Nine actual Workflow cases use the production composition and PostgreSQL services, with only D1 HTTP and deployment compute ports substituted. They prove build/database/migrate ordering, named/full restart, lost create/apply recovery, pre-admission inspection before retry, partial-ledger fencing, and cancellation/supersession during both database and migration effects.
- Successful database/migrate phases reach only the intentionally missing publish phase. No candidate is created; active_deployment_id is unchanged. Already-admitted effects can settle while eligibility gates prevent the successor.
- Real PostgreSQL proves claim convergence, create success/local persistence loss, exact identity/configuration conflicts, absent/admitted migration outcomes, provenance drift and adapter rejection before provider construction.
- Five native workerd/SQLite/image cases prove receipt absence, unsettled-state rejection, exact/conflicting receipt observation after eviction, once-only admission under concurrent/lost-response delivery, and exact DirectoryBackup source reading with corrupt-integrity rejection. Final cleanup verified three owned creations and zero residue.

Research:

- Reviewed pinned CloudflareD1 GET/list/POST separation, runner durable flush/admission code, generated native RPC types and Miniflare 5.20261001.0-alpha schema.
- Checked current [Workflow rules](https://developers.cloudflare.com/workflows/build/rules-of-workflows/), [D1 GET API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/get/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [Request redirect documentation](https://developers.cloudflare.com/workers/runtime-apis/request/). Request documentation lists redirect:error, but the pinned actual workerd fetch rejected it; manual mode is documented and observed to return redirects for fail-closed status handling. No new D1 provider guarantee was inferred.

Tests:

- Focused database/migrations/binding/Workflow run: 78/78 passed before the final five added adapter/migration-race cases. Final full integration: 343/343 passed, including those additions and all nine composition Workflow cases.
- D1 framing/redirect unit suite: 14/14 passed.
- Native migration suite: final 5/5 passed (35.26s), existing deadlines/retry zero preserved, image sha256:f8f406a7f5e993a29d50a8585010bb375c8854796f187e73cb0777cf9a44c82b; owned cleanup verified.
- Platform generated-types check and TypeScript pass; affected production integration/runtime fixtures now participate in typechecking. SourceBackupRecordSchema validates the native backup record instead of assigning a broad provider type to the confined internal type.
- Architecture, config scan, docs, lint and diff checks passed. Full corepack pnpm check: 26/26 tasks, 1,405 deterministic tests, 1m23.721s; no cache hits.
- Evidence logs: /tmp/vibeeasy-task254-focused3.log, /tmp/vibeeasy-task254-integration.log, /tmp/vibeeasy-task254-check.log, /tmp/vibeeasy-task254-native-final.log and /tmp/vibeeasy-task254-typecheck-final.log.
- Live provider/cloud suites were not run: D1 provider algorithms/guarantees are unchanged; current HTTP framing is exercised through actual workerd with owned local boundaries. No deployment or live migration.

Failure/recovery evidence:

- Initial sandbox run could not reach local Docker; the authorized local tests then ran through the actual PostgreSQL path. No DB mock replaced them.
- New Workflow fixture initially used obsolete Miniflare export/binding keys; corrected against pinned types. Subsequent failure evidence isolated the two real transport defects above. The lost-create fixture was corrected to fail after POST admission rather than before its first list. Retained diagnostic logs are /tmp/vibeeasy-task254-workflow-diagnostic3.log and /tmp/vibeeasy-task254-workflow-diagnostic4.log; temporary diagnostic code was removed.
- Native runner proof passed twice with exact owned cleanup; final repetition includes the busy/uncertain guard. No timeout increase, blanket retry, sleep, worker cap or assertion weakening was introduced.
- Task 93's historical native aggregate uncertainty remains unchanged; its unrelated aggregate was not rerun or reclassified here.

Docs impact: updated architecture.md, code-architecture.md and testing.md for concrete phase composition, read-only reconciliation and independent observer ownership. Local-development/configuration were audited; setup, infrastructure and operational value ownership are unchanged. Parent Task 32 and the queue now identify Task 94 as next; predecessor completion evidence is preserved.

Deviations: the narrow workerd transport corrections and observer source-read composition were necessary to make the canonical real phase path operate; no domain protocol redesign.

Follow-ups intentionally not done: Task 94 publisher, Task 95 health/activation, Task 96/97 surfaces, Task 98 hosted release acceptance. No public DTO, configuration knob, schema migration, Queue or generic phase framework was added.
