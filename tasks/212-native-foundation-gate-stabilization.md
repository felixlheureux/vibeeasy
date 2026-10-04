# Task 212 — Stabilize the Native Foundation Gate Before Deployment

**Priority:** P0 — immediate.
**Parent:** [211](211-native-recovery-closure-plan.md).
**Blocks:** Task 213 and Task 193.

## Goal

Make the rebuilt-image native test gate trustworthy and consistently green without changing product semantics merely to satisfy test timing.

This task owns local native fixture topology and phase observability, not cloud recovery.

## Current failure evidence

Latest rebuilt image:

~~~text
manifest sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d
config   sha256:cc18408c75ed58bf2609d242082207e09c0392c06e4f30c17ce962fc50e12f85
~~~

Two complete aggregate attempts each failed exactly one different DB-independent test:

~~~text
attempt 1
28/29 passed
atomic source I/O second read exceeded existing 10s operation deadline

attempt 2
28/29 passed
project-sandbox lifecycle test exceeded existing 30s whole-test timeout
~~~

The first failing case later passed unchanged in isolation. No aggregate green exists for this image.

## Structural defect to fix first

Current native config globally runs both native-container setup and PostgreSQL/Testcontainers integration setup for all seven native files.

Only these currently require databaseUrl:

~~~text
lease-settlement.runtime.test.ts
stale-caller.runtime.test.ts
~~~

These five do not:

~~~text
cancellation.runtime.test.ts
development-db.runtime.test.ts
io.runtime.test.ts
network.runtime.test.ts
project-sandbox.runtime.test.ts
~~~

The DB-free foundation/file tests must stop starting an unrelated PostgreSQL container and migrations.

## Milestone 1 — split native resource classes

Create two explicit native lanes.

### Native foundation lane

Includes:

~~~text
cancellation
development-db
io
network
project-sandbox
~~~

Global setup:

~~~text
native container ownership only
no PostgreSQL/Testcontainers
~~~

### Native DB/fencing lane

Includes:

~~~text
lease-settlement
stale-caller
~~~

Global setup:

~~~text
native container ownership
PostgreSQL/Testcontainers
~~~

Keep retry 0, deterministic offline dependencies, receipt-owned Docker cleanup, and fileParallelism false where shared Docker capacity requires it.

Expose clear scripts for foundation, DB/fencing and full native aggregate. Keep resource classes visible to Turbo.

Do not duplicate image/setup logic; factor only the minimum config composition required.

## Milestone 2 — identify the exact stalled phase

The existing 30s whole-test timeout only says the journey did not finish. Add narrow phase attribution to the two historically failing journeys.

For the project-sandbox foundation journey distinguish:

~~~text
initial inspect
concurrent ensureCompute
container exec write
Files read
holdWork
DO eviction
fresh inspect
fresh ensureCompute
container exec verify
alarm observation
releaseWork
destroyCompute
final cold inspect
~~~

For source I/O distinguish:

~~~text
file-pin startup
Files read
stream drain
pin cleanup/exit
second read
atomic write
rename
temporary cleanup
~~~

Do not add sleeps. Do not expose customer output.

## Whole-test timeout rule

A larger Vitest whole-test timeout is allowed only if the test is a legitimately long sequence of individually bounded native operations and the current 30s wrapper masks which bounded phase failed.

If changed:

- every underlying product/native operation keeps its current explicit deadline;
- a deliberately stuck inner operation still fails at its owning deadline;
- the outer timeout exists only to allow bounded phases and cleanup to report accurately;
- the change is local to the native fixture class, not a shared/default timeout increase.

Do not increase source read/write, readiness or supervisor product deadlines in this task.

## Milestone 3 — prove the rebuilt image

Run without retry-until-green:

~~~text
foundation lane alone
DB/fencing lane alone
full aggregate
full aggregate again in a fresh process
~~~

Require:

- all tests pass;
- current image digest recorded;
- zero owned Docker resources after each completed lane;
- foundation lane creates no PostgreSQL container;
- assertions remain unchanged in meaning;
- no generic retries;
- product deadlines unchanged unless a separately demonstrated source defect requires a new task.

If a failure remains, its exact named phase must be established before another behavioral change.

## Dependency review

Check installed and current upstream Cloudflare Vitest plugin/Wrangler/Miniflare release notes.

Do not upgrade because a newer release exists. The reviewed 1.2.3–1.3.6 Vitest-plugin changelog does not identify a specific Container lifecycle fix that explains these failures.

An upgrade belongs here only if authoritative changelog/source evidence directly matches the observed failure.

## Acceptance

- [ ] DB-free native tests no longer start PostgreSQL/Testcontainers.
- [ ] DB-backed native tests still use real PostgreSQL.
- [ ] Foundation and DB/fencing lanes have explicit resource ownership.
- [ ] Previously failing journeys identify exact phase on failure.
- [ ] Any outer timeout correction is mechanism-sized and does not alter product deadlines.
- [ ] Foundation lane passes fresh.
- [ ] DB/fencing lane passes fresh.
- [ ] Full rebuilt-image native aggregate passes twice fresh with retry 0.
- [ ] Zero owned Docker residue after every completed run.
- [ ] Exact image digest is recorded.
- [ ] Task 213 is unblocked only after this gate passes.

Stop after local rebuilt-image reliability is established. Do not deploy in this task.
