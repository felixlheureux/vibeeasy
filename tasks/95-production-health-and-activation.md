# Task 95 — Production Candidate Health and Desired-Gated Activation

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [94 — Workers for Platforms Immutable Candidate Publisher](94-workers-for-platforms-staging-publisher.md)
**Successor:** [96 — Production Deployment Observation Surface](96-production-deployment-public-surface.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: health exact candidate and atomically activate only if deployment is still desired
[x] one health/cutover/supersession race model
[x] no public history/control UI
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
published exact candidate
→ direct internal dispatch health request to candidate
→ reload deployment + projects.desired_deployment_id + cancellation
→ short activation transaction
   verify still desired/eligible
   deployment=succeeded
   projects.active_deployment_id=deployment
→ normal production dispatcher resolves active pointer
~~~

## B. Known-good repository pattern

Reuse exact internal WfP dispatch identity, bounded health retries under one deadline, Project same-project FK, short PostgreSQL compare-and-set transaction and provider-neutral public errors.

## C. State, race, and retry model

Health can complete and then a newer checkpoint may become desired. Therefore eligibility is re-read immediately before the activation transaction and checked again transactionally.

~~~text
new desired deployment before cutover
→ old activation predicate fails
→ old deployment becomes superseded/not active

activation transaction commits, response lost
→ projects.active_deployment_id proves cutover
→ reconcile success without republish/re-health requirement
~~~

## D. Trust and data-boundary model

Candidate script identity is internal. Normal user traffic never chooses it; dispatcher resolves only from Project active deployment. Health endpoint response is bounded and must not expose platform secrets.

## E. External guarantees vs observations

WfP has candidate script existence/dispatch, not an ordinary per-script deployment activation primitive. VibeEasy's DB pointer is activation truth.

## F. Configuration and constant ownership

Health deadline/backoff uses Task-78/provider policy. Canonical health path belongs to app standard. Do not use arbitrary sleeps.

## G. Applicable contract/developer rules

~~~text
provider candidate truth → exact WfP script
desired release truth → projects.desired_deployment_id
active production truth → projects.active_deployment_id
cutover → one PostgreSQL transaction
~~~

## Goal

Verify the exact candidate and switch Project production routing atomically only when that deployment remains the latest desired release.

## Why now / dependency

Task 94 publishes inactive candidates. Automatic newer checkpoints can arrive at any time, so desired-state fencing is now a first-class activation requirement.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/app-standard.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/94-workers-for-platforms-staging-publisher.md
packages/db/src/schema/projects.ts
packages/db/src/schema/deployments.ts
apps/platform/src/routing.ts
~~~

## Current implementation / starting map

`DeploymentService` now supplies guarded atomic activation settlement under the Project lock. The `activate` phase port must prepare/inspect the exact verified candidate and never change provider routing; this task supplies candidate provenance and health policy before composing that port. Immutable candidates plus the PostgreSQL active pointer remain routing truth.

## Locked decisions / invariants

~~~text
- health exact candidate directly, never current production URL
- publishing/migrations may have completed without activation
- activation allowed only if deployment == current desired pointer and not cancel-blocked/reconciling
- desired check occurs immediately before and inside cutover transaction
- deployment succeeded + active pointer commit atomically
- newer desired release always prevents older cutover
- failed health leaves old active pointer
- activation DB commit response loss reconciles from DB pointer
- active candidate missing later is integrity incident, never heuristic fallback
- provider script name never public
~~~

## Implementation decisions still open

~~~text
- exact internal direct-dispatch health invocation
- exact health path/body contract
- exact routing cache policy, preferably no cache until needed
- exact superseded terminal representation after successful publish/health but lost desired eligibility
~~~

## Scope

### Expected to change

~~~text
candidate health adapter/service
production dispatch resolver
activation transaction/state transitions
health/supersession/lost-response tests
real WfP cutover fixture
~~~

### Do not change in this task

~~~text
public deployment history
retry/cancel API
D1 migrations
candidate upload algorithm
~~~

## External research questions

1. Current WfP direct dispatch invocation semantics for a known script.
2. Any provider propagation behavior requiring bounded health retry.
3. Production hostname/routing mapping under current Platform architecture.

# Engineering proof obligations

~~~text
candidate B health while A active → health B directly
B health fail → A remains active
B health pass + still desired → atomic B activation
B health pass + C becomes desired → B cannot activate
activation transaction commits + response lost → DB reconciliation returns B succeeded/current
stale Workflow state → cannot override active pointer
missing active candidate → production unavailable/integrity signal, no latest fallback
~~~

# Implementation playbook

## Milestone 1 — exact candidate health

Health the unpublished candidate through internal dispatch under one deadline/backoff budget.

## Milestone 2 — desired-gated atomic cutover + dispatcher

Implement short transaction with desired/current predicates and route normal production only through active pointer.

## Milestone 3 — races/lost response/provider fixture

Exercise B/C supersession around health/cutover, response loss after DB commit and real candidate routing.

# Cross-cutting implementation rules

~~~text
- no WfP latest heuristic
- no provider activation concept
- no pointer update before health
- no separate success/pointer transactions
- no stale desired activation
~~~

# Failure / recovery cases to implement

~~~text
candidate not yet reachable
health non-2xx/timeout
new desired deployment during health
new desired deployment before transaction
activation DB response lost
active candidate later missing
~~~

# Tests

Real PostgreSQL race tests plus configured real WfP candidate health/cutover fixture.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document desired pointer versus active pointer, direct candidate health and DB-owned routing cutover.

# Acceptance criteria

- [ ] exact candidate health precedes cutover;
- [ ] only current desired deployment can activate;
- [ ] succeeded + active pointer update are atomic;
- [ ] lost activation response reconciles from DB;
- [ ] prior production survives failed/superseded release;
- [ ] dispatcher never uses latest heuristic;
- [ ] real cutover/full gates pass.

# Stop condition

Stop when automatic release can safely become active. Do not add public history/control.

# Non-goals

~~~text
- No manual deployment trigger
- No rollback engine
- No public provider IDs
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- direct health:
- desired/cutover race:
- routing truth:
Research:
Provider fixture:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
