# Task 213 — Prove Development Startup and Checkpoint Process Lifecycle

**Priority:** P0 — immediately after Task 212.
**Parent:** [211](211-native-recovery-closure-plan.md).
**Depends on:** [212](212-native-foundation-gate-stabilization.md).
**Blocks:** Task 193 final acceptance.

## Goal

Deploy the already-implemented readiness/supervisor fixes to development only after Task 212 passes, then prove the narrow process lifecycle that previously blocked Task 193 before rerunning the expensive three-cycle recovery suite.

This task owns:

~~~text
dev-server startup readiness
semantic managed-role readiness/restart
checkpoint quiesce/stop convergence
bounded process-supervision diagnostics
~~~

It does not own the full three-cycle source+D1 recovery acceptance.

## Current cloud failures to address

### Dev startup

Observed:

~~~text
initial ensure
~40s startup phase
readiness probe outcome uncertain
status/log observations unavailable
cleanup confirmed
no trustworthy readiness
~~~

Implemented correction:

~~~text
curl HTTP timeout remains 1s
native probe command budget grows from 2s to at most 10s
probe remains clipped by the original role-readiness deadline
~~~

### Checkpoint quiesce

Observed:

~~~text
workspace.checkpoint
→ prepareLocalCheckpoint
→ quiesceDevServer
→ stopRole
→ Native supervision failed
→ workspace.outcome_unknown / inspect_first
~~~

A real process-identity race was reproduced locally:

~~~text
process exits between /proc identity observations
cmdline may disappear/be empty for exited or zombie process
PID reuse/live mismatched identity must remain unknown
~~~

Implemented correction reobserves process state and only settles exit when the identity evidence proves exit/disappearance for the same process generation.

This task must prove the behavior in real development without claiming it caused every historical failure.

## Pre-deployment gate

Before deployment require:

- Task 212 complete;
- exact rebuilt image digest recorded;
- full deterministic repository check green;
- full native foundation + DB/fencing aggregate green;
- development still points at the intended native namespace/application;
- no production or dispatch changes;
- no unsettled owned checkpoint;
- prior synthetic fixtures inspected and cleaned by ownership.

## One controlled forward deployment

Deploy the verified development artifact once.

Record:

~~~text
repository SHA
Worker version
container image digest
ProjectSandbox namespace/application
coordinator/browser quota/Hyperdrive/R2 bindings
~~~

No deployment retry loop.

Verify 100% development traffic is on that exact artifact.

## Narrow cloud acceptance

Use owned synthetic Projects only. Do not start the three-cycle Task-193 recovery yet.

### A. Startup readiness

For one fresh Project:

1. cold ensure;
2. verify dev role running;
3. verify real preview HTTP readiness;
4. record phase timing;
5. physically replace owned compute once;
6. cold ensure again and verify readiness.

No outcome_unknown is allowed for a passing run.

### B. Semantic lifecycle

Run:

~~~text
source read
code.outline
terminate only owned semantic role
next semantic request restarts it
source read / workspace.exec still work
~~~

Use the existing 60s semantic budget. Record timing. Do not increase it again in this task.

### C. Checkpoint quiesce

With dev server running:

1. make unique source change;
2. write unique D1 marker;
3. invoke one checkpoint;
4. verify quiesce/stop completes;
5. independently verify exact Git SHA + checkpoint/snapshot pair;
6. verify runtime resumes afterward.

Require:

~~~text
no Native supervision failed
no unknown checkpoint certified as success
no blind retry
~~~

If checkpoint outcome is unknown, inspect Git SHA, PostgreSQL pointer and snapshot ownership before cleanup. Do not replay automatically.

### D. Process-exit convergence

Using an existing private owned test seam where safe, prove the fixed race:

~~~text
matching process exits/disappears/zombifies during identity observation
→ converges to exited/clean stop

PID reuse/live mismatched identity
→ remains unknown
~~~

Do not add a public arbitrary fault endpoint.

## Diagnostics

On failure preserve safe bounded evidence:

~~~text
phase
supervision category
role state
timing
cleanup result
current durable checkpoint pointer
~~~

No raw customer output in public errors.

## Repetition

After one full A–D pass, repeat the same narrow lifecycle journey on one fresh owned Project.

Two consecutive full narrow passes are required to unblock Task 193.

A failed run must be inspected and cleaned before another attempt; do not retry until green.

## Cleanup

For each run:

- destroy only owned compute;
- delete only receipt-owned repository/snapshot resources;
- verify absence before PostgreSQL ownership cleanup;
- retain Test1;
- no broad R2 deletion;
- no production changes.

## Acceptance

- [ ] Verified rebuilt image is deployed once to development.
- [ ] Two fresh owned Projects each pass cold startup.
- [ ] Each passes one physical replacement + re-ensure.
- [ ] Semantic role restart passes with timings.
- [ ] Checkpoint quiesce succeeds with independently verified exact source+D1 pair.
- [ ] Runtime resumes after checkpoint.
- [ ] Unknown checkpoint outcomes are never replayed automatically.
- [ ] Exit race converges correctly; PID reuse remains fail-closed.
- [ ] Two consecutive narrow lifecycle runs pass.
- [ ] Owned cleanup is independently verified.
- [ ] Task 193 is updated to acceptance-only and becomes next.

Stop after narrow process-lifecycle convergence. Do not run the full three-cycle recovery inside this task.
