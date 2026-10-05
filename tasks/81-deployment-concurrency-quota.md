# Task 81 — Deployment Execution Concurrency and Backlog Bounds

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [92 — Durable Deployment Workflow and Step Orchestration](92-durable-deployment-workflow-orchestration.md)
**Successor:** [93 — Clean Exact-Checkpoint Deployment Builder](93-clean-exact-sha-deployment-builder.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: bound expensive automatic deployment execution without adding a scheduler/Queue
[x] Cloudflare Workflow concurrency + Project durable running claim/latest-wins backlog
[x] no provider/build logic
[x] <=2 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
explicit checkpoints
→ latest desired deployment pointer
→ deterministic Workflow instances
→ Cloudflare Workflow concurrency queues excess

per Project
→ at most one running deployment
→ at most one meaningful latest desired queued deployment
→ older queued deployments superseded
~~~

## B. Known-good repository pattern

Use Task-78 typed beta policy, Task-91 desired/supersession state, Task-92 guarded transitions, Cloudflare's native Workflow concurrency setting, and PostgreSQL uniqueness/CAS where per-Project serialization is product correctness.

## C. State, race, and retry model

Global execution capacity is the Workflow's configured concurrency. Per-Project execution is guarded durably before the first expensive phase. A new checkpoint does not add unbounded backlog because prior not-running desired deployments are superseded.

Queued Workflow instances for superseded deployments may still exist internally; when scheduled they immediately observe superseded state and exit. Optional terminate is optimization/control, not correctness.

## D. Trust and data-boundary model

Concurrency settings and internal Workflow queue positions are not public. Public status may say queued but does not expose account capacity/queue rank.

## E. External guarantees vs observations

Cloudflare Workflows current concurrency setting queues instances beyond the limit; waiting/sleeping do not consume running slots. Re-check provider limits/current configuration before final defaults.

## F. Configuration and constant ownership

Task-78 deployment execution concurrency is the VibeEasy product policy and should drive the Workflow concurrency configuration where practical. Provider account limits are ceilings, not defaults.

Per-Project one-running/latest-desired behavior is correctness and not operator-configurable.

## G. Applicable contract/developer rules

~~~text
global execution cap → Workflow binding config from typed policy
per-Project running claim → PostgreSQL deployment state
backlog coalescing → Task-91 desired pointer/supersession
~~~

## Goal

Bound automatic deployment resource use while keeping queue semantics simple: Cloudflare queues globally; VibeEasy coalesces each Project to the latest desired release and runs one at a time.

## Why now / dependency

Automatic checkpoint releases can occur faster than builds. Without latest-wins/backpressure, a Project could waste compute deploying obsolete checkpoints.

## Required context

~~~text
AGENTS.md
tasks/78-beta-quota-policy-foundation.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/250-cloudflare-long-running-operation-workflow-foundation.md
packages/config/src/policy.ts
deployment schema/service
Workflow config
~~~

## Current implementation / starting map

Old Task 81 assumed multiple durable queued deployment intents and explicitly avoided supersession/scheduling. New automatic releases make that assumption wasteful; Task 91 now provides latest-wins semantics.

## Locked decisions / invariants

~~~text
- one running deployment per Project
- one latest desired release per Project
- older not-running release intents are superseded
- Cloudflare Workflow concurrency is the global execution queue/cap
- no Cloudflare Queue
- no process-global semaphore
- no DB transaction held while Workflow/provider work runs
- superseded Workflow eventually exits without expensive provider work
- running older deployment cannot activate after desired pointer advances
~~~

## Implementation decisions still open

~~~text
- exact closed-beta global Workflow concurrency from Task-78 policy/current account ceilings
- exact durable running-claim representation if status alone is insufficient
- whether safely terminable queued superseded Workflow instances are proactively terminated or simply self-skip
~~~

## Scope

### Expected to change

~~~text
Task-78 deployment policy reader/enforcement
Workflow concurrency config
per-Project guarded queued→running transition
supersession/backlog tests
~~~

### Do not change in this task

~~~text
build/provider phases
cancellation/retry semantics
generic scheduling
Cloudflare Queue
~~~

## External research questions

1. Current Workflow account/plan concurrency ceiling and configured concurrency syntax.
2. Behavior of queued instance termination if optional optimization is used.
3. Measured closed-beta build duration/cost only if needed to choose a lower product default.

# Engineering proof obligations

~~~text
many explicit checkpoints same Project
→ only latest desired queued deployment remains meaningful
→ no more than one running

many Projects
→ running Workflow instances never exceed product concurrency

old queued Workflow later scheduled
→ observes superseded before expensive step

new desired deployment while older running
→ older cannot activate

crash/retry running claim
→ no two deployments for same Project concurrently enter expensive phase
~~~

# Implementation playbook

## Milestone 1 — product/global concurrency projection

Wire Task-78 deployment execution policy into Workflow configuration with startup/config validation.

## Milestone 2 — per-Project execution/backlog proof

Add guarded running transition and stress concurrent checkpoint/release/Workflow starts. Prove one-running/latest-wins semantics.

# Cross-cutting implementation rules

~~~text
- no Queue
- no generic scheduler
- no SELECT COUNT then act race
- no provider work before running claim
- no stale deployment activation
~~~

# Failure / recovery cases to implement

~~~text
concurrent Workflow starts same Project
Workflow queued then superseded
running worker crashes
desired pointer advances during running deployment
global concurrency full
~~~

# Tests

PostgreSQL concurrency tests plus actual Workflow concurrency/queued behavior where local runtime supports it.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm config:scan
corepack pnpm check
~~~

# Documentation impact

Document latest-wins per-Project backlog and Cloudflare Workflow as global queue/cap.

# Acceptance criteria

- [x] one Project cannot run two deployments concurrently;
- [x] stale queued releases are superseded;
- [x] global execution uses configured Workflow concurrency;
- [x] no Cloudflare Queue/custom scheduler exists;
- [x] superseded deployments cannot consume expensive phases when later scheduled;
- [x] full gates pass.

# Stop condition

Stop when automatic deployment load is bounded and coalesced. Do not implement build/provider phases.

# Non-goals

~~~text
- No generic priority scheduler
- No Queue
- No billing quotas
~~~

# Completion report

Implemented:

- Typed `deployments.maxConcurrentDeployments` replaces the unused tunable
  per-Project/per-user deployment queue knobs. Default one, validated 1–100;
  generated local/deploy Workflow configuration and Worker policy agree, while
  type generation remains independent of ambient overrides. Retired variables
  fail closed. No Queue, scheduler or process-global semaphore exists.
- PostgreSQL active statuses (`building`, `deploying`, `reconciling`) retain one
  Project execution claim, with a generated partial unique index and Project-first
  lock order. Phase admission rechecks other owners even after cached Workflow
  admission. Failed suffixes must prove retry safety before reacquiring a claim.
- A native Workflow admission step retries only known Project contention, using
  typed 30-second/10,000-retry defaults. DB/unknown admission failures stop for
  inspection. Exhaustion preserves queued truth; restart admission only after
  prior ownership settles. Unknown provider effects never expire or free claims.
- Existing checkpoint intent coalescing is reused without another backlog store.
  Superseded instances self-skip; running old effects settle without activation.

Engineering evidence:

- Twelve independently connected concurrent checkpoint declarations leave one
  latest desired queued release and eleven superseded releases behind the running
  owner. Direct conflicting status writes fail the real PostgreSQL unique index.
- Latest execution remains blocked while an older build runs or its response is
  unknown. Fresh services retain that fence. Exact settlement releases it; only
  the latest release can progress and become active.
- Actual workerd Workflow contention retries exhaust without phase calls or false
  product failure, then a named admission restart progresses after settlement.
  A smaller test-only retry budget exercises exhaustion within the existing test
  clock; production retry, timeout and scheduling behavior are not substituted.

Research:

- Checked current [Workflow create/modify API](https://developers.cloudflare.com/api/resources/workflows/methods/update/):
  `concurrency.limit` queues excess instances and must not exceed account capacity.
- Checked [Workflow limits](https://developers.cloudflare.com/workflows/reference/limits/)
  and the [April 2026 limit increase](https://developers.cloudflare.com/changelog/post/2026-04-15-workflows-limits-raised/):
  current ceilings are 100 Free / 50,000 Paid. The limits page's explanatory prose
  still mentions 10,000; policy uses the current table and a conservative default.
- Inspected pinned Wrangler 4.147.0 schema/validation and Miniflare
  5.20261001.0-alpha types/runtime. Local Miniflare accepts concurrency configuration
  but was observed executing a second Project while a first phase was held; its
  Workflow runtime does not enforce the hosted global cap. No fake cap was added.
- Checked Workflow trigger/status/retry documentation and Workers best practices.

Tests:

- Focused PostgreSQL/native Workflow: 25/25 passed.
- Config package: 28/28 passed; generated configuration override proof passed.
- Final `corepack pnpm check --summarize`: **26/26 uncached tasks and 1,357 tests passed**. Includes all 313 Platform PostgreSQL tests, 62 Platform Worker tests, typechecks, local live D1, dashboard build and static checks. Summary: `.turbo/runs/3KIO4gS6A7dfpVNuzxuzk3DgGpi.json`.
- Separate complete Platform integration gate: 313/313 passed. `check:static`, configuration scan and `git diff --check` passed. No hosted provider/cloud suite ran.

Failure/recovery evidence:

- Sandbox Docker access required ordinary local execution escalation. No approval
  rejection or provider mutation occurred.
- New race fixture initially reused one request-scoped connection for concurrent
  transactions; corrected to independent scoped connections with owned cleanup.
- Real constraint assertions inspect PostgreSQL's nested 23505 cause. Short native
  retries do not imply a `waiting` state; exhaustion/restart proves the applicable
  admission behavior instead. No existing timeout or assertion was weakened.
- An initial full gate hit the unchanged Auth concurrent-sign-in five-second test
  deadline; isolated unchanged reproduction passed in 268 ms. Original evidence is
  retained at `/tmp/vibeeasy-task81-check.log`; cause remains unconfirmed.
- A later full run observed two `created` dispositions in the unchanged Task-250
  concurrent-create test. Unchanged isolated reproduction passed; pinned Miniflare
  checks instance existence before separate asynchronous initialization, suggesting
  a provider-emulator race (inference, not hosted evidence). The original assertion
  remains intact; failure evidence is `/tmp/vibeeasy-task81-check-final2.log`.
  The final normal gate passed without timeout, retry or scheduling changes to
  existing suites. Neither earlier intermittent failure is claimed fixed.
- Final projection order changed the generated-type hash; regenerated Worker types
  rather than bypassing `wrangler types --check`.

Docs impact:

- Updated architecture, configuration, local development and testing for claim
  ownership, latest-wins backlog, native contention retry bounds and local/provider
  evidence limits. Task 98 explicitly retains hosted global concurrency proof.

Deviations from task:

- Global default stays one until build-cost evidence justifies increasing it.
- Active deployment status is sufficient for the durable claim; no new claim table.
- Superseded queued instances self-skip; proactive termination is unnecessary.
- Native global queue proof is unavailable in the pinned local runtime. Generated
  configuration and current documented provider behavior are verified; hosted proof
  remains Task 98, not a claimed local result.

Follow-ups intentionally not done:

- No concrete build, D1, publication, health or activation provider phase, deployment
  or live database migration. Task 93 is the next implementation task after the gate.
- Task 97 must select admission restart when a queued contention budget exhausts;
  no new public retry/cancel surface is introduced here.
