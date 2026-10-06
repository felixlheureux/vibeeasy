# Task 97 — Deployment Retry and Cancellation Semantics

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [255 — Workers KV Production Routing Cutover](255-workers-kv-production-routing-cutover.md)
**Successor:** [98 — Production Deployment Cloud Acceptance](98-production-deployment-cloud-acceptance.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: truthful control for retrying failed safe steps and cancelling future deployment work
[x] one retry/cancel/activation-race state machine
[x] Workflow restart/terminate as control assistance only
[x] no rollback engine
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
PostgreSQL deployment + fixed step state
→ DeploymentService retry/cancel classification
→ Workflow restart(fromStep) / terminate where safe
→ phase gates re-read durable state
~~~

## B. Known-good repository pattern

Reuse fixed step keys, canonical consequence/retry metadata, compare-and-set durable intent before external Workflow control, inspect-first unknown outcomes and Task-95 desired/active pointers.

## C. State, race, and retry model

Retry is allowed only when the failed/reconciling step contract says the exact effect is safely retryable or has been reconciled. Restart reuses the same deployment and provider identities; it does not create a new release.

Cancellation means stop future work where safe. It does not rollback D1 migrations, remove candidates, undo active production or prove an in-flight provider request did nothing.

## D. Trust and data-boundary model

Public control accepts VibeEasy deployment ID only. Caller cannot choose Workflow ID, arbitrary step name, provider identity or rollback flag. Server selects the validated safe restart point.

## E. External guarantees vs observations

Cloudflare Workflows supports restart from a named step and terminate/control; cached earlier step results may be reused. Termination/restart does not make external provider effects exactly-once or automatically compensate them.

## F. Configuration and constant ownership

Automatic step retry budgets are phase/task policy. User/operator retry availability is derived from durable step state, not env flags.

## G. Applicable contract/developer rules

~~~text
retry/cancel truth → DeploymentService/PostgreSQL
Workflow control → Task-250 helper
step identity → fixed internal enum
public consequence → PRODUCTION_WRITE
~~~

## Goal

Allow a failed automatic release to resume safely from its first retryable failed step, and allow users/operators to request stopping future work without lying about rollback.

## Why now / dependency

Automatic deployments need a recovery path when a step fails; forcing a new checkpoint for every transient provider failure is unnecessary, while blind Workflow restart is unsafe.

## Required context

~~~text
AGENTS.md
docs/agent-interface.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
tasks/255-workers-kv-production-routing-cutover.md
tasks/109-deployment-outcome-reconciliation.md
Task-250 Workflow control helper
deployment schema/service
~~~

## Current implementation / starting map

Old task handles cancellation only. New fixed step model and Workflows restart support make safe retry a first-class production control requirement.

## Locked decisions / invariants

~~~text
- retry operates on same deployment, not new intent
- server chooses safe restart step from durable state
- succeeded prior steps remain complete
- unknown provider effect must reconcile before retry
- failed pure/idempotent build can retry directly
- D1 migration retry follows Task-89 ledger/provenance only
- publish retry follows Task-94 exact candidate inspection
- activation response loss reconciles the exact KV route generation plus PostgreSQL intent/confirmation before any retry; stale/null KV reads remain inspect-first and never authorize a duplicate route write
- cancel_requested persisted before terminate/control
- cancel requested != cancelled != rollback
- active/succeeded truth wins over late cancellation
- newer desired deployment may make retry obsolete; obsolete deployment cannot become desired/active
- no arbitrary step-name/rollback input
~~~

## Implementation decisions still open

~~~text
- exact public control names and compact result
- exact retryable classification field exposed by Task 96
- whether superseded deployments reject retry unconditionally (expected yes)
- exact Workflow restart behavior when instance is terminal/expired; create a fresh deterministic execution attempt only if current Workflows contract requires it without creating a new deployment
~~~

## Scope

### Expected to change

~~~text
DeploymentService retry/cancel methods
deployment state fields if needed
Workflow restart/terminate integration
REST/MCP controls
race/failure tests
~~~

### Do not change in this task

~~~text
provider phase algorithms
production rollback
new deployment source
generic job retry UI/framework
~~~

## External research questions

1. Current Workflows restart(fromStep) behavior for errored/terminated/complete instances.
2. Current terminate behavior during running step/provider I/O.
3. Instance retention implications for late retry.

# Engineering proof obligations

~~~text
build failed safely → retry restarts build step same deployment
migration failed before apply/known safe → retry through Task-89 semantics
publish outcome unknown → retry refused until exact reconciliation
activation commit response lost → retry resolves succeeded/current, does not activate twice
superseded deployment → cannot admit a new route mutation; already-admitted KV effect must reconcile
cancel before start → no external phase
cancel during phase → no later phase after next gate
cancel racing admitted KV cutover → inspect exact route generation; observed activation success wins over rollback fiction
repeated retry/cancel → convergent
~~~

# Implementation playbook

## Milestone 1 — durable retryability/cancellation classification

Define server-owned control eligibility from deployment/step/current/desired state. Persist cancel intent before Workflow calls.

## Milestone 2 — Workflow restart/terminate integration

Restart from server-selected fixed step or terminate future work; never expose arbitrary Workflow control publicly.

## Milestone 3 — activation/unknown/supersession race proof

Exercise retry/cancel against publish/migrate/activate uncertainty and desired-pointer changes.

# Cross-cutting implementation rules

~~~text
- no caller step name
- no caller rollback flag
- no retry of unresolved effect
- no status=cancelled immediately on request
- no new deployment for transient step retry
- no succeeded/current downgrade
~~~

# Failure / recovery cases to implement

~~~text
Workflow instance expired/missing for retry
retry response lost
cancel response lost
retry races newer desired release
cancel races provider phase
cancel races activation
~~~

# Tests

Real PostgreSQL state-machine tests and actual Workflows restart/terminate behavior with fake provider phase ports; concrete provider unknowns reuse owning task fixtures.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm check
~~~

# Documentation impact

Document automatic retry versus user retry, same-deployment restart, and cancellation-not-rollback semantics.

# Acceptance criteria

- [ ] safe failed step can retry same deployment from server-selected step;
- [ ] unresolved effects block retry until reconciled;
- [ ] superseded deployment cannot be resurrected;
- [ ] cancellation stops future phases where safe without rollback claims;
- [ ] activation/cancel race preserves active truth;
- [ ] public controls expose no Workflow/provider/step-name plumbing;
- [ ] full gates pass.

# Stop condition

Stop when automatic deployment failures have truthful bounded control. Long-term periodic reconciliation remains Task 109.

# Non-goals

~~~text
- No production rollback
- No arbitrary Workflow console
- No generic jobs retry system
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- retry classification/restart:
- cancellation state machine:
- activation/supersession race:
Research:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


Task-255 rollout note (2026-10-05): KV implementation and deterministic/provider proof passed; development routing KV and committed migration 0009 are applied. The dedicated routing R2 bucket was already absent. Matching Platform/Dispatch rollout remains pending a decision on the missing development dispatch namespace. Do not start the successor task until Task 255 closes.
