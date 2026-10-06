# Task 98 — Automatic Production Release Cloud Acceptance

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [97 — Deployment Retry and Cancellation Semantics](97-deployment-cancellation-semantics.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: prove real explicit-checkpoint → automatic production release end to end
[x] real Cloudflare Workflow + D1 + Sandbox build + WfP + routing
[x] no new product feature
[x] <=3 scenario milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
public MCP/REST checkpoint
→ exact durable checkpoint
→ automatic deployment intent
→ Workflow queue/steps
→ clean build
→ persistent production D1 + migration
→ immutable WfP candidate
→ health
→ desired-gated durable activation intent
→ single-writer KV route update
→ eventual serving-plane convergence
→ exact inspect-first recovery after unknown write outcome
→ PostgreSQL active confirmation
→ production URL
~~~

## B. Known-good repository pattern

Reuse existing explicit cloud-test preflight, fixture ownership/cleanup, safe diagnostics, public API entry, bounded polling with absolute deadlines and direct runtime/provider proof where needed.

## C. State, race, and retry model

Scenarios must inject at least one response-loss/unknown boundary and one supersession race. Tests observe durable product state; they do not synchronize on Cloudflare dashboard lag.

## D. Trust and data-boundary model

Safe evidence includes public Project/deployment IDs, step/status, release marker and correlation IDs. No source body, SQL, token, provider UUID/script/Workflow ID is emitted as ordinary test output.

## E. External guarantees vs observations

Use real current Cloudflare account primitives. A skipped/unconfigured provider scenario is not a pass.

## F. Configuration and constant ownership

Cloud test targets are explicit non-production coordinates. Scenario deadlines are acceptance bounds, not product timeout changes.

## G. Applicable contract/developer rules

~~~text
entry → public product checkpoint operation
state → public deployment observation
provider diagnostics → internal fixture only
cleanup → exact fixture ownership
~~~

## Goal

Prove that a user/agent checkpoint automatically and safely releases a real Cloudflare-hosted production application, while automatic safety checkpoints do not deploy and newer checkpoints supersede stale queued work.

## Why now / dependency

This closes Phase I/J by exercising the actual Cloudflare primitives and the product semantics introduced by the rewritten tasks.

## Required context

~~~text
AGENTS.md
docs/testing.md
docs/architecture.md
tasks/31-production-d1-and-migrations.md
tasks/32-production-deployment-workflow.md
tasks/88-97
tasks/255-workers-kv-production-routing-cutover.md
current cloud test/preflight/cleanup helpers
~~~

## Current implementation / starting map

Old acceptance assumed a public deploy request, Git source and lost-response replay of that mutation. Replace with explicit checkpoint as the production trigger and DirectoryBackup source provenance.

## Locked decisions / invariants

~~~text
- acceptance begins through public explicit checkpoint, never direct DeploymentService/provider calls
- automatic safety checkpoint creates no deployment/provider production work
- exact checkpoint source marker appears in production; uncheckpointed change does not
- one Project production D1 persists across releases
- development DB rows are absent from production
- newer explicit checkpoint can supersede stale queued release
- broken/superseded release never changes active pointer
- production migration fixture respects forward-compatible beta migration policy
- retry control reuses same deployment/provider identities
- provider/Workflow IDs remain non-public
- cleanup never deletes current unrelated production
~~~

## Implementation decisions still open

~~~text
- exact release marker fixture
- deterministic way to hold Workflow queued/running for supersession test
- exact provider response-loss injection seam
- whether cancellation scenario is stable enough for mandatory acceptance or remains focused integration
~~~

## Scope

### Expected to change

~~~text
explicit production cloud acceptance suite
cloud preflight for Workflow/D1/WfP/build resources
safe diagnostics/cleanup helpers
docs/testing.md
task completion evidence
~~~

### Do not change in this task

~~~text
product architecture
production environment
manual provider dashboard state
new rollback feature
~~~

## External research questions

Immediately before execution re-check current Workflows/D1/WfP/Sandbox limits and APIs only where test orchestration depends on them.

# Engineering proof obligations

## Scenario 1 — first automatic release

~~~text
explicit checkpoint A
→ deployment automatically appears
→ Workflow/steps complete
→ real D1 created+migrated
→ real candidate built/published/health checked
→ active pointer A
→ production response marker A
→ production DB write/read works
→ development fixture row not copied
~~~

## Scenario 2 — supersession + failed next release

~~~text
arrange release B queued/not activated
→ explicit checkpoint C becomes desired
→ B superseded/skips new route admission; already-admitted route effects reconcile explicitly
→ C broken build/health fails
→ A remains current/serving production data
~~~

## Scenario 3 — successful later release + unknown/retry

~~~text
checkpoint D
→ inject one response loss after a provider/durable side effect
→ same deployment reconciles/retries safely
→ D becomes active
→ original production D1 row still present
→ exact new code marker served
~~~

Also prove automatic safety checkpoint creates no deployment row/Workflow/D1/candidate.

# Implementation playbook

## Milestone 1 — first release + production D1

Execute Scenario 1 from public checkpoint and record public plus internal provider evidence.

## Milestone 2 — supersession/broken release preservation

Execute Scenario 2 with deterministic barriers; no sleeps-as-synchronization.

## Milestone 3 — unknown response + successful cutover/cleanup

Execute Scenario 3, then cleanup only inactive/fixture-owned resources while preserving any fixture production needed until assertions finish.

# Cross-cutting implementation rules

~~~text
- no direct provider call as product trigger
- no manual deploy API
- no fixed sleeps for convergence
- no provider dashboard status as sole truth
- no secret/provider IDs in normal output
- no cleanup by name prefix
~~~

# Failure / recovery cases to exercise

~~~text
Workflow queued/concurrency: hold enough real running instances across distinct Projects
→ additional instance stays provider-queued and product-queued with no phase effects
→ running instances never exceed the configured beta budget
→ release owned hold; queued latest eligible release progresses
(Pinned Miniflare does not enforce this global cap; local Task-81 config/admission proof is not hosted acceptance.)
build failure
migration/apply behavior
publish or persistence response loss
health failure
supersession before activation
retry safe step
cleanup partial failure
~~~

# Tests

This is explicit real-cloud acceptance outside ordinary deterministic CI. Deterministic/focused gates remain prerequisites and rerun after any code correction.

# Verification ladder

~~~bash
corepack pnpm cloud:preflight
corepack pnpm check
# explicit Phase-I/J cloud acceptance command created by task
~~~

# Documentation impact

Record exact cloud acceptance command, required account resources/permissions, cleanup and automatic checkpoint→production semantics.

# Acceptance criteria

- [ ] public explicit checkpoint automatically deploys;
- [ ] safety checkpoint does not;
- [ ] exact checkpoint source builds/releases;
- [ ] real persistent production D1 migrates/binds and preserves rows across releases;
- [ ] development rows are not imported;
- [ ] superseded/broken next release preserves prior production;
- [ ] unknown provider result converges without duplicate D1/candidate/deployment;
- [ ] later successful release becomes control-plane active and its KV route converges without any claim of simultaneous global cutover;
- [ ] safe retry works for same deployment;
- [ ] provider/Workflow IDs remain internal;
- [ ] cleanup is ownership-scoped;
- [ ] deterministic gate remains green.

# Stop condition

Stop when the real automatic production release lifecycle is proven. Do not add production rollback/billing/custom domains.

# Non-goals

~~~text
- No production rollout
- No custom domains
- No rollback engine
- No billing
~~~

# Completion report

~~~text
Implemented:
Research/current provider versions:
Scenario 1:
Scenario 2:
Scenario 3:
Automatic safety-checkpoint proof:
D1 persistence/provenance:
Supersession/routing proof:
Unknown/retry proof:
Secrets/privacy:
Cleanup:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


Task-255 rollout note (2026-10-05): KV implementation and deterministic/provider proof passed; development routing KV and committed migration 0009 are applied. The dedicated routing R2 bucket was already absent. Matching Platform/Dispatch rollout remains pending a decision on the missing development dispatch namespace. Do not start the successor task until Task 255 closes.
