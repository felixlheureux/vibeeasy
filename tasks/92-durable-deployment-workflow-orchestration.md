# Task 92 — Durable Deployment Workflow and Step Orchestration

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [250 — Cloudflare Long-Running Operation Workflow Foundation](250-cloudflare-long-running-operation-workflow-foundation.md), [91 — Checkpoint-Derived Automatic Deployment Intent](91-production-source-transition-and-deployment-intent.md), [253 — Production Migration Pre-Apply Recovery](253-production-migration-pre-apply-recovery.md)
**Successor:** [81 — Deployment Execution Concurrency and Backlog Bounds](81-deployment-concurrency-quota.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: one deployment-specific Cloudflare Workflow with durable product step state and safe retry boundaries
[x] no concrete build/D1/publish provider implementation beyond narrow phase ports
[x] one retry/restart/supersession model
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
deployment row + desired pointer
→ deterministic DeploymentWorkflow instance
→ deployment step records in PostgreSQL
→ narrow DeploymentService phase methods
→ later Tasks 93/88/89/94/95 providers
~~~

Workflow state is orchestration evidence; PostgreSQL deployment + deployment-step rows are product truth.

## B. Known-good repository pattern

Reuse Task-250 Workflow control, explicit domain service methods, short DB transitions around external work, fixed step keys, compare-and-set state, and safe error categories.

## C. State, race, and retry model

Use a small fixed step set:

~~~text
build
database
migrate
publish
health
activate
~~~

Each Workflow step:

~~~text
reload deployment + desired/cancel state
→ if no longer eligible: mark skipped/superseded/cancelled as truthful
→ atomically enter domain step running/attempt
→ execute one narrow phase outside DB tx
→ persist succeeded OR failed/reconciling
~~~

Workflow retry/restart may re-enter a phase callback; the domain method must inspect its durable/provider effect and converge rather than blindly repeat unknown side effects.

## D. Trust and data-boundary model

Workflow params carry only deployment internal ID + schema/version marker. Step results contain bounded internal descriptors, never source bodies, migration SQL, build logs, credentials or provider secrets.

## E. External guarantees vs observations

Cloudflare Workflows provides queued/running/waiting lifecycle, durable `step.do`, retries, restart from a named step, terminate/control and concurrency limits. None imply exactly-once external provider mutation.

## F. Configuration and constant ownership

Workflow step retry/timeouts should be explicit per semantic phase using current provider behavior, but concrete phase values may land with owning Tasks 93/88/89/94/95. Do not make all step settings generic env variables.

## G. Applicable contract/developer rules

~~~text
Workflow lifecycle → Task-250 foundation
deployment/step truth → PostgreSQL deployment domain
phase execution → narrow DeploymentService methods/ports
public status → later Task 96 projection from PostgreSQL
testing → Workflows runtime + real PostgreSQL
~~~

## Goal

Create one durable deployment Workflow that exposes stable product steps, survives retries/restarts, respects latest-desired/cancellation gates, and gives later phase tasks safe idempotency/reconciliation seams.

## Why now / dependency

Task 91 creates automatic release intents; Task 250 provides Workflows control. Task 253 makes the existing Task-89 migration phase safe to re-enter after a persisted run but before provider-apply admission. This task turns those prerequisites into a durable queued execution skeleton before remaining expensive/provider phases are implemented.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
tasks/250-cloudflare-long-running-operation-workflow-foundation.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/253-production-migration-pre-apply-recovery.md
tasks/81-deployment-concurrency-quota.md
tasks/97-deployment-cancellation-semantics.md
packages/db/src/schema/deployments.ts
apps/platform/src/deployments/service.ts
~~~

## Current implementation / starting map

Explicit checkpoint finalization atomically stores the ready checkpoint-linked intent,
fixed pending step rows and desired pointer before deterministic Workflow handoff.
`workflow_started_at` records accepted handoff, not publication. `DeploymentWorkflow`
now schedules the fixed PostgreSQL phase service; unavailable production phase ports
fail closed. Caller-SHA creation, inline execution and duplicated deployment SHA state
are removed. Pending handoff remains reconcilable through `DeploymentIntentService`.

## Locked decisions / invariants

~~~text
- one deployment → one deterministic Workflow
- Cloudflare Workflow queued state is the execution queue; no Cloudflare Queue
- fixed deployment-specific step keys, not arbitrary jobs
- PostgreSQL owns deployment + per-step status/attempt/error/timestamps
- Workflow first/each step reloads desired pointer and cancellation state
- superseded deployment never starts a new external phase
- superseded deployment never activates
- completed external effect + lost local write becomes reconciling, not blind replay
- step retry/restart uses exact same deployment/provider identities
- Workflow complete/error/terminated does not directly overwrite product state
- Workflow IDs/events remain internal
~~~

## Implementation decisions still open

~~~text
- exact deployment_steps schema versus compact fixed columns; prefer a table if it materially simplifies status/history/retry
- minimal high-level deployment statuses versus phase/step statuses
- exact first-step behavior for already-superseded queued Workflow
- safe policy for automatic retry counts before a step becomes operator/user retryable
~~~

## Scope

### Expected to change

~~~text
DeploymentWorkflow class/binding
deployment step/status schema
DeploymentService phase orchestration API
remove inline execute ownership
Workflow/PostgreSQL integration tests
~~~

### May change if required

~~~text
safe deployment telemetry
Task-250 helper additions proven genuinely reusable
~~~

### Do not change in this task

~~~text
concrete build
D1 provider calls
WfP upload
health/routing
public UI/API
~~~

## External research questions

1. Reconfirm step naming/retry/restart semantics against pinned Workflows.
2. Reconfirm local Workflows testing support for retry/restart/termination.
3. Determine the minimum persisted step fields needed for user-visible progress and safe retry.

# Engineering proof obligations

~~~text
two start attempts → same Workflow
Cloudflare queues because concurrency full → product remains queued
Workflow starts superseded deployment → exits/skips without provider phase
new desired release arrives between phases → no next external phase
step provider success + DB success → step succeeded once
provider success + DB write loss → step reconciling, later phase blocked
Workflow callback crashes after step persisted success → retry skips/reuses completed phase
restart from failed safe step → prior succeeded steps remain succeeded
Workflow status contradiction → PostgreSQL product truth wins
~~~

# Implementation playbook

## Milestone 1 — deployment step schema/state machine

Define fixed step keys/statuses and guarded transitions with product-level deployment status projection.

## Milestone 2 — DeploymentWorkflow skeleton

Implement deterministic Workflow using Task 250 and narrow fake phase ports, with desired/cancel gate before every external semantic phase.

## Milestone 3 — retry/restart/unknown-outcome proof

Inject step retries, process loss, provider-success/local-write-loss and supersession. Prove no blind replay/activation.

# Cross-cutting implementation rules

~~~text
- no Cloudflare Queue
- no generic job table
- no one giant Workflow step
- no Workflow status as public truth
- no provider call in DB transaction
- no replay of reconciling external effect
~~~

# Failure / recovery cases to implement

~~~text
Workflow create loss
Workflow process interruption
step retry
provider success/local persistence failure
provider outcome unknown
superseded before start
superseded between phases
Workflow runtime error after product terminal state
~~~

# Tests

Use real PostgreSQL + Cloudflare Workflows runtime with deterministic fake phase ports. Concrete providers are later tasks.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document fixed release steps, PostgreSQL/Workflow truth split, supersession gates and restart semantics.

# Acceptance criteria

- [x] deployment-specific Workflow replaces inline executor;
- [x] fixed per-step PostgreSQL state exists;
- [x] Workflow queued execution requires no Cloudflare Queue;
- [x] desired/superseded gates run before every new external phase;
- [x] unknown provider outcomes block replay/next phase;
- [x] restart/retry reuses prior completed steps safely;
- [x] Workflow status remains internal evidence;
- [x] focused/full gates pass.

# Stop condition

Stop when phase ports can be filled by Tasks 93/88/89/94/95 without changing orchestration semantics.

# Non-goals

~~~text
- No concrete providers
- No public deployment UI
- No generic jobs framework
~~~

# Completion report

Implemented:

- One deployment-specific Workflow with fixed `build`, `database`, `migrate`,
  `publish`, `health`, `activate` steps and bounded outcome-only results.
- PostgreSQL step status, attempts, safe retry classification, safe errors and
  timestamps; cancellation intent and a truthful deployment `reconciling` state.
- Project-first locks, fresh desired/archive/cancel/source checks and ordered phase
  admission. External work runs outside transactions. Exact immutable identities
  survive retry and restart; succeeded phase state survives Workflow cache reset.
- Running/unknown effects allow only exact read-only inspection. Retry-safe absence
  must also establish settlement; unresolved effects retain their fence even after
  supersession/cancel. No unknown effect or later phase is blindly replayed.
- Atomic activation settlement seam checks desired/cancel state before recording
  step/deployment success and the active pointer. Production phase ports remain
  unconfigured; candidate provenance/health and actual publishing are later work.
- Removed caller-SHA creation, inline execution, unused public source-revision
  helpers and deployment SHA duplication. Migration 0004 requires a Project-owned
  checkpoint and adds step state; it fails on retained source-only legacy rows
  rather than deleting or guessing ownership.

Engineering evidence:

- 18 PostgreSQL state-machine cases prove fixed ordering/success reuse, safe retry,
  gates at every phase, concurrent callbacks on independent connections, source
  ownership/constraints, unresolved-effect preservation, cancellation, activation
  supersession and retention of a distinct prior active deployment.
- A real PostgreSQL trigger rejects the successful step write after provider success.
  The step persists `reconciling`; the suffix is blocked and later exact inspection
  records success without another provider execution. Trigger/function cleanup is owned.
- Four joined local workerd/PostgreSQL cases run the production Workflow receiver,
  runner and service through Hyperdrive with only phase-provider fakes. They prove
  actual safe step retry, failed-suffix restart, full cache-reset success reuse,
  exact-effect reconciliation and complete Workflow versus superseded product truth.
- Each Workflow callback closes its own real DB client. Joined fixtures delete the
  exact instance and dispose Miniflare. Existing Task-250 runtime proof retains
  concurrent starts, exact lost-create lookup, cache reuse and terminate behavior.

Research:

- Checked current [Workflow Workers API](https://developers.cloudflare.com/workflows/build/workers-api/),
  [Workflow rules](https://developers.cloudflare.com/workflows/build/rules-of-workflows/),
  [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/),
  [changelog](https://developers.cloudflare.com/changelog/product/workflows/) and
  [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
  Durable steps/restart do not establish exactly-once provider mutation.
- Inspected pinned Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, Vitest plugin 1.3.6,
  generated Workflow types and the current Miniflare export/Hyperdrive configuration.
- Observed pinned workerd masking a step NonRetryableError with its generic safe
  instance error. Identity validation outside steps retains its fixed error.
  PostgreSQL classification remains authoritative regardless of that runtime wording.

Tests:

- Full Platform integration: **310/310 tests across 28 files passed**.
- `corepack pnpm test:worker`: **7/7 tasks passed**, including **62/62 Platform
  runtime tests**, local D1/HTTP runtime and Task-250 actual Workflow controls.
- Final `corepack pnpm check --summarize`: **26/26 uncached tasks and 1,352 tests
  passed**. All typechecks, dashboard build, live local D1, architecture, documentation,
  lint, configuration and version checks passed. Summary:
  `.turbo/runs/3KILi4DC0yc7oD6EqnNaV3WwMo1.json`.
- `git diff --check` passed. Existing repository lint warnings remain; no lint error.

Failure/recovery evidence:

- Initial sandboxed Docker preflight failed before execution; authorized local
  Docker/localhost execution resolved it.
- Initial phase fixtures inherited automatic-checkpoint reason and were correctly
  rejected. The concurrent case exhausted its unchanged five-second test clock
  waiting for a provider barrier that admission never reached. Fixed the trusted
  manual fixture reason and drained/cleaned owned continuations; no timeout increase.
- Joined-fixture startup exposed raw esbuild CommonJS loading and undefined
  `import.meta.url`; explicit workerd `createRequire` with the module base path
  fixed actual pg startup. No DB mock replaced the real path.
- Broader checks found an import-only Cloudflare error shim missing from Node
  transport tests, obsolete migration counts/SHA fixtures, incomplete transport
  module mocks and formatting. Corrected the owning fixtures and imports, preserving
  real schema/source invariants and using exact checkpoint-provenance mismatch
  proof where duplicated SHA mismatch is no longer representable.
- Earlier gate failures were corrected before the final full pass. No meaningful
  assertion, operation timeout, runner budget, retry policy or scheduling cap was weakened.

Provider/cloud/AX evidence:

- Actual local Cloudflare Workflow/workerd + PostgreSQL executed; hosted provider,
  global queue saturation, retention and production release acceptance were not run.
  Task 81 owns execution admission/concurrency; Task 98 owns hosted release proof.
- No deployment, live database migration/reset, provider resource creation or hosted
  AX/model run. Existing deterministic contract/AX regressions remain in the full gate.

Docs impact:

- Updated architecture, code architecture, configuration, testing, agent interface
  and local development for fixed steps, PostgreSQL truth, inspection/restart,
  source normalization and fail-closed provider composition. Updated Task 95's
  starting map to use the guarded activation seam and removed provider-activation fiction.

Deviations from task:

- Automatic retries are explicitly zero until concrete phase owners establish their
  safe budgets; the existing deployment timeout bounds each step. The fixture alone
  enables one controlled safe retry to prove actual runtime re-entry.
- The activation transaction seam is included to enforce no stale activation from
  the start. Concrete candidate/health/provider behavior remains Task 95.

Follow-ups intentionally not done:

- Task 81 concurrency/admission, concrete build/database/migration/publish/health
  composition, public observation/control and hosted production acceptance.
- Periodic pending-delivery/unknown-effect recovery remains domain reconciliation
  work; this task adds no Queue, cron scheduler or generic job framework.
- Next executable task: **81 — Deployment Execution Concurrency and Backlog Bounds**.
