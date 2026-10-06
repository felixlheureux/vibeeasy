# Task 97 — Deployment Retry and Cancellation Semantics

**Priority:** P0
**Status:** Complete (2026-10-06)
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

## Implemented decisions

~~~text
- deployments.retry/cancel and bodyless Project/deployment POST routes return the canonical bounded deployment resource
- top-level retry availability follows first unfinished step, desired/cancel/archive state and outstanding restart intent
- superseded deployment cannot admit new effects; already-admitted effects can inspect/settle
- restart retained named steps of the same deterministic execution; missing/expired history fails closed without recreating an execution
- each step attempt persists one restart request plus confirmation; lost responses retain intent and never repeat restart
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

- [x] safe failed step can retry same deployment from server-selected step;
- [x] unresolved effects block retry until reconciled;
- [x] superseded deployment cannot be resurrected;
- [x] cancellation stops future phases where safe without rollback claims;
- [x] activation/cancel race preserves active truth;
- [x] public controls expose no Workflow/provider/step-name plumbing;
- [x] full gates pass.

# Stop condition

Stop when automatic deployment failures have truthful bounded control. The later generic periodic reconciliation plan was cancelled from beta scope; exact inspection remains owned by the deployment phase/service paths already implemented.

# Non-goals

~~~text
- No production rollback
- No arbitrary Workflow console
- No generic jobs retry system
~~~

# Completion report

Implemented:
- DeploymentService owns authorized server-selected same-deployment retry and cooperative cancellation.
- REST bodyless retry/cancel POST routes and deployments.retry/cancel MCP tools share the application path and bounded observation resource.
- Shared phase composition reuses exact inspection ports; no provider phase algorithm changed.
- Migration 0010_outgoing_switch adds per-step-attempt restart request/confirmation timestamps and a PostgreSQL confirmation constraint.

Engineering evidence:
- Safe build/migrate/publish/health failures restart their fixed step, preserving prior success and immutable source/provider identities.
- One committed restart intent admits one control call; concurrent sessions and lost responses cannot authorize duplicate restart. New attempts clear old markers.
- Unknown publish/migrate/activation effects inspect exact existing identities only. Live callbacks keep ownership; unknown/stale activation outcomes cannot repeat a KV put.
- Desired-pointer, archive, ownership and cancellation admission are freshly checked after execution-status inspection. Obsolete releases cannot restart.
- Cancellation intent precedes control; live callbacks settle cooperatively. Nonterminal termination responses retain cancel_requested. Lost responses converge by retained intent/status.
- Exact admitted activation confirmation wins late cancellation; current/succeeded cannot downgrade.

Research:
- Current official Workflows Workers API, trigger/retention documentation and changelog were checked against pinned Wrangler 4.147.0 and Miniflare 5.20261001.0-alpha.
- Named restart reuses cached prior steps; missing history/name fails closed without execution recreation. Terminate is execution evidence, never rollback.
- https://developers.cloudflare.com/workflows/build/workers-api/
- https://developers.cloudflare.com/workflows/build/trigger-workflows/
- https://developers.cloudflare.com/workflows/reference/changelog/

Tests:
- Focused real PostgreSQL deployment controls: 23/23, including independent sessions, restart confirmation constraint, unknown effects, races and REST/modern/legacy MCP parity/scopes/input bounds.
- Actual PostgreSQL/Workflow execution proof: 9/9, including public named retry, exact reconciliation, admission termination and live callback cancellation.
- Full final corepack pnpm check: 26/26 tasks; 1,511 tests across 164 files; Platform integration 411/411; contracts 51/51; all typechecks and static checks passed.
- corepack pnpm test:worker: 7/7 tasks; unchanged isolated Workflow control proof 8/8; content-only AX suite 16/16 tests with 15 scenarios.

Failure/recovery evidence:
- Initial integration run caught stale tool/migration inventory assertions (29/10); updated explicitly for 31 tools/11 committed migrations.
- Initial tooling typecheck caught provider Worker globals imported through a domain type; replaced with a narrow domain-owned execution control port.
- Public-interface proof caught cancellation guidance hidden in the truncation-only footer; guidance now appears in ordinary model text.
- One broad run exposed existing Task-250 concurrent-create simulator dispositions created/created. Pinned create checks existence separately from waitUntil initialization, supporting a race explanation. Unchanged isolated proof, normal Worker lane and final full gate passed. Assertion, helper, retries, clocks and scheduling were not weakened. This observation remains in docs/testing.md and /private/tmp/vibeeasy-task97-check.log; hosted duplicate-identity proof remains acceptance work.

Docs impact:
- Architecture, code ownership, agent interface and testing docs describe current control semantics, retention, migration and failure evidence.
- Catalog now measures 6,542 characters / 1,636 estimated tokens, with explicit 6,550 / 1,640 ceilings for the two added control decisions.

Deviations:
- Retained missing/expired execution fails closed rather than creating another attempt. Current supported named restart does not require execution recreation.

Follow-ups intentionally not done:
- No Task-97 live migration or Worker publication; apply migration 0010 before later Platform publication.
- No provider/cloud suite rerun: phase algorithms are unchanged; owning-task deterministic unknown-effect tests remain in the full gate.
- Task 98 hosted release/domain/retention/global queue acceptance remained open at Task-97 completion. The later generic periodic reconciliation task was subsequently cancelled from beta scope.



Task-255 rollout completed (2026-10-05): development routing KV, migration 0009 and OpenTofu dispatch namespace are applied; matching Platform/Dispatch versions, deployed service-binding routing smoke and owned cleanup passed. The routing R2 bucket was already absent. Task 97 is complete; full hosted checkpoint-to-release and public-domain acceptance remain Task 98.
