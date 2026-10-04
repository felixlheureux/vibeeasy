# Task 212 — Stabilize the Native Foundation Gate Before Deployment

**Status:** Complete — local native gate passed; Task 213 is next.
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

- [x] DB-free native tests no longer start PostgreSQL/Testcontainers.
- [x] DB-backed native tests still use real PostgreSQL.
- [x] Foundation and DB/fencing lanes have explicit resource ownership.
- [x] Previously failing journeys identify exact phase on failure.
- [x] Any outer timeout correction is mechanism-sized and does not alter product deadlines.
- [x] Foundation lane passes fresh.
- [x] DB/fencing lane passes fresh.
- [x] Full rebuilt-image native aggregate passes twice fresh with retry 0.
- [x] Zero owned Docker residue after every completed run.
- [x] Exact image digest is recorded.
- [x] Task 213 is unblocked only after this gate passes.

Stop after local rebuilt-image reliability is established. Do not deploy in this task.

## Implementation and research — 2026-10-03

The foundation config selects only cancellation, development-db, io, network and project-sandbox. The DB/fencing config selects only lease-settlement and stale-caller and retains the real migrated PostgreSQL global setup. Shared native composition owns the offline image, starter payload and native Docker setup; egress retains its narrow separate composition. No dependency upgrade or production code/image change was made.

Root `test:native:foundation` and `test:native:db` expose the two uncached Turbo resource lanes. Root `test:native` schedules both with concurrency one; package `test:runtime:sandbox` runs the same commands sequentially and stops on failure. All seven files retain their existing assertions, operation deadlines and retry zero. No outer test timeout was increased. Previously unbounded raw lifecycle exec/Files observations now use ten-second test-phase deadlines through the guarded native helpers.

Test-only phase receipts identify every listed lifecycle step and source pin launch/handshake, Files launch/read/drain/exit, second read, atomic write, rename and pin cleanup request/temporary cleanup/exit. They record only fixed labels, status and elapsed time. Source tracing observes the actual container seam around the normal leased RPC, restores it afterward, and never prints source, argv, native bytes or provider error bodies. Native teardown additionally verifies every receipt-owned container/sidecar is absent and reports counts; historical Docker resources remain untouched.

Research checked installed `@cloudflare/sandbox` 1.0.0, `@cloudflare/vitest-plugin` 1.2.2, Wrangler 4.136.2 and Miniflare 5.20260921.0-alpha against current official [Workers isolation/concurrency](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/), [DO test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), and [native Container API](https://developers.cloudflare.com/containers/api/durable-object-container/). Reviewed current [Vitest-plugin changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/vitest-plugin/CHANGELOG.md) through 1.3.6, [Wrangler changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/wrangler/CHANGELOG.md) through 4.147.0, and [Miniflare changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/miniflare/CHANGELOG.md) through 5.20261001.0-alpha. None identifies a specific fix matching the recorded Files/whole-journey stalls; pinned packages remain unchanged. The installed Files implementation uses argv-based shim operations, which the fixture classifies without recording their arguments. Native cancellation still follows the documented process lifetime, not stream lifetime.

Rebuilt application artifact:

~~~text
application manifest sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d
application config   sha256:cc18408c75ed58bf2609d242082207e09c0392c06e4f30c17ce962fc50e12f85
local OCI index      sha256:b67f88d29c55a7a922f92cd13dd3023ad4996b22ee3c6eb596d6c739c97d6bc9
~~~

The application manifest/config match the task's previously failing image; the local OCI index includes regenerated build attestation metadata.

Initial standalone foundation: **25/25**, five files, 270.81s Vitest / 4m35.08s Turbo. Docker creation events during the run contained no PostgreSQL creation; receipt/name inventory found zero owned native/sidecar residue (24 native creation names). Trace refinements afterward preserve the ordinary leased source RPC and distinguish pin cleanup requests.

Standalone DB/fencing: **4/4**, two files, 72.76s Vitest / 1m15.122s Turbo; ten receipt-owned creations removed and zero native/sidecar residue verified. Its real PostgreSQL fixture completed setup/migrations and teardown. Both full aggregate results are recorded below.

Focused structural/receipt/command-result regressions: **23/23**. Platform and tooling typechecks, test conventions, architecture, lint (existing warnings only), documentation and whitespace checks passed. An additional temporary expansion of runtime-test typechecking found existing discriminated-result typing errors in `semantic-restart-fixture.ts` (outside the ordinary typecheck selectors); it was diagnostic only, no assertions were changed, and the temporary config was removed.

Docs impact: updated `docs/testing.md` and `docs/local-development.md` for resource ownership, commands, phase attribution and current development cutover status. No public/product/configuration semantics changed. No cloud deployment or provider acceptance was performed; this task's provider proof is local native Docker/workerd plus real PostgreSQL.

First full aggregate (fresh Turbo process, final tracing implementation): **29/29**, seven files, 5m23.724s; DB 68.32s and foundation 247.88s. Cleanup verified zero residue for ten DB-lane and fifty foundation-lane owned creations. The source-I/O journey took 6.055s (second read 472ms); the full attributed ProjectSandbox lifecycle took 1.095s. Turbo summary: `.turbo/runs/3KD98VjrCZ2nioFLldEEsDYzYFz.json`. No cached tasks or retries.

Second full aggregate (new Turbo/Vitest processes, unchanged code): **29/29**, seven files, 5m45.386s; DB 66.67s and foundation 271.05s. Cleanup again verified zero residue for ten DB-lane and fifty foundation-lane owned creations. Source I/O took 6.824s (second read 590ms); lifecycle took 964ms. Turbo summary: `.turbo/runs/3KD9t1Def2xlBlRpIFObESRuRoL.json`. No cached tasks or retries. The actual stuck-command/consumer cancellation tests still fail internally at their original deadlines and pass their assertions; no product deadline or whole-test budget was enlarged. This is fresh local reliability evidence, not a root-cause attribution for earlier failures or Test1.

Full deterministic `corepack pnpm check --summarize`: **passed**, 1,038 tests / 125 files, 25 executed Turbo tasks, zero cache replay, 1m7.48s. Includes workspace/tooling typechecks, dashboard build, live local D1, test conventions, architecture, lint (existing warnings), docs, config scan and Sandbox parity. Summary: `.turbo/runs/3KDA4KBpyVAebE7lYSsP2DaCAYc.json`. Final documentation/whitespace checks passed after queue updates. Docker creation-event inspection also found no PostgreSQL creation in either aggregate's foundation interval. Task 212 is complete; Task 213 is the next executable entry point, and Task 193 remains paused until 213 completes. No cloud deployment, shared database reset or unrelated Docker cleanup occurred.
