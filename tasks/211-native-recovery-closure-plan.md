# Task 211 — Native Recovery Closure Plan Before Task 193

**Type:** Parent Plan / Blocking Recovery Gate — execute children, not this file.
**Status:** Complete — Tasks 212–213 passed; final Task-193 acceptance remains behind R2 migration Tasks 214–221.
**Priority:** P0 — immediate; mandatory before resuming Task 193.
**Working branch:** `migrate-sandbox-1`.
**Current development state:** native Sandbox cutover is already live in development. Old namespace/application retirement and infrastructure reconciliation are complete. This gate owns only the unresolved reliability proof and the narrow correctness defects discovered during Task 193.

## Why Task 193 must stop absorbing fixes

Task 193 has already performed the infrastructure migration. It is now mixing three different jobs:

~~~text
native local test-harness reliability
cloud startup/process-supervision correctness
final same-Project recovery acceptance
~~~

That makes failures expensive and ambiguous.

From now on:

~~~text
Task 212
→ make the rebuilt-image native gate trustworthy and green

Task 213
→ prove the readiness/supervisor fixes through a narrow real-development process-lifecycle journey

Task 193
→ acceptance only: unchanged three-cycle source+D1 recovery + semantic/public smoke
~~~

Do not add more broad implementation/debugging directly inside Task 193. Any new independent defect found after 213 gets a new small task rather than another Task-193 patch.

## Evidence when this gate opened

The development migration itself is complete:

- native ProjectSandbox namespace/application is deployed;
- old Sandbox namespace and application were retired;
- development routes were restored and infrastructure state reconciled;
- Test1 Project/Git identity was retained;
- no production or Workers-for-Platforms dispatch namespace was created.

Strong recovery evidence already exists:

- isolated staging: three complete physical replacement cycles on one logical Project;
- development: two complete replacement cycles with exact source+D1 restoration, typecheck/build/preview;
- preview HMR, browser/dashboard, semantic role restart, idle/resume and bounded listing have successful real-development evidence.

The unresolved blockers are narrower:

1. latest readiness/supervisor fixes have not passed the rebuilt-image aggregate native gate;
2. latest fixes therefore are not deployed;
3. development checkpoint quiescence has failed with `Native supervision failed`;
4. the required third development recovery cycle has not completed.

## Known latest code changes

Current branch adds:

- readiness probe command budget: 2s → up to 10s within the original readiness deadline; curl network timeout remains 1s;
- supervisor identity re-observation for process disappearance/zombie/PID reuse races;
- bounded safe supervision error categories;
- focused deterministic tests for those races.

The broad deterministic repository gate is green.

Two rebuilt-image native aggregate runs each passed 28/29 but failed different DB-independent tests:

~~~text
run 1
→ atomic source I/O read exceeded its existing 10s operation deadline
→ exact case then passed in isolation

run 2
→ project-sandbox foundation lifecycle test exceeded 30s whole-test timeout
→ source I/O passed
~~~

This does not establish one common product defect.

## Structural issue found during review — fixed by Task 212

The former `vitest.sandbox-native.config.ts` globally started PostgreSQL/Testcontainers for all seven native files. Task 212 replaced this with disjoint foundation and DB/fencing selectors and shared native setup.

Only these currently require `databaseUrl`:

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

The local native foundation/file failures therefore currently run with an unrelated PostgreSQL Docker container and migration setup.

Task 212 removed this resource coupling and recorded fresh local acceptance below.

## Upstream facts to recheck

Before implementation, recheck current official Cloudflare:

~~~text
Workers testing overview
Workers Vitest isolation/concurrency
Durable Object testing
Durable Object Container API
current @cloudflare/vitest-plugin changelog
~~~

At authoring, Cloudflare recommends Workers Vitest for direct runtime/DO testing, with test files/processes governed by Vitest concurrency; whole-Worker integration is a separate concern.

The installed VibeEasy plugin is 1.2.2 while upstream is newer, but reviewed 1.2.3–1.3.6 changelog entries do **not** identify a specific Container lifecycle/test fix that explains these failures. Do not upgrade the plugin as a speculative remediation.

## Locked decisions

- No production changes.
- No Test1 destructive fault injection.
- No rollback to old Sandbox SDK.
- No blind retry of unknown mutations.
- No broader timeout inflation as a substitute for diagnosis.
- Product operation deadlines and Vitest whole-test deadlines are different concepts; treat them separately.
- A native test may have a larger outer harness budget only when all underlying product operations retain their existing explicit bounds and a deliberately stuck operation still fails at its owning inner deadline.
- Preserve Task-197 fencing, Task-196 unknown-outcome semantics and Task-199 post-exit cancellation guarantees.
- Preserve receipt-owned Docker cleanup.
- Do not delete unrelated historical Docker resources.

## Execution order

1. [212 — Native foundation fixture isolation and phase diagnostics](212-native-foundation-gate-stabilization.md)
2. [213 — Development startup/checkpoint process-lifecycle convergence](213-development-process-lifecycle-convergence.md)
3. Complete R2 source-durability Tasks 214–221 before resuming Task 193 for final acceptance only.

Required order:

~~~text
212 → 213 → 215–221 → close 214 → 193
~~~

Post-193 MCP Tasks 207–210 remain after Task 193.

## Queue handoff

Tasks 212–213 are complete. Task 215 is next under the DirectoryBackup persistence parent 214. The investigated runtime-plumbing simplification is deliberately deferred to [the Sandbox runtime plumbing discussion](../discussions/sandbox-runtime-plumbing.md): the current supervisor is proven and its descendant-settlement guarantees must not be weakened merely to reduce custom code. Task 193 remains paused until parent 214 closes.

## Exit condition

This parent closes when:

- rebuilt latest image passes the complete native gates under the corrected fixture topology;
- readiness/supervisor artifact is deployed once to development;
- narrow real-development startup/checkpoint/semantic process-lifecycle acceptance passes;
- Task 193's native lifecycle prerequisite is closed; its independent R2 persistence prerequisite remains with parent 214.

No claim about Test1's historical storage reset is required or permitted without evidence.

## Task 212 local gate closed — 2026-10-03

The unchanged rebuilt application manifest `sha256:6a611e54527c1adfd128403ec02901edb991833b78c6b84e80daa1f9f5bcbc1d` passed standalone foundation (25/25) and real-PostgreSQL fencing (4/4), followed by two fresh complete native aggregates (29/29 each). Both lanes verify receipt-owned native/sidecar cleanup; foundation creates no PostgreSQL fixture. Phase receipts preserve production deadlines and retry zero, with no whole-test timeout increase or dependency upgrade. Details and limitations are in [Task 212](212-native-foundation-gate-stabilization.md).

This closes only the local foundation gate. No deployment occurred; the artifact must still pass Task 213's two fresh owned-Project development startup/replacement/semantic-restart/checkpoint-quiescence journeys before Task 193 resumes. Historical failure evidence above remains preserved without a common root-cause claim.


## Native prerequisite gate closed — 2026-10-03

Task 213 published the verified `6a611e54...` image once to development, version `796c9e41-58e6-46d6-8127-eebd6125b6da`, 100% traffic. Two consecutive fresh owned Projects passed cold startup, physical replacement, semantic restart under the unchanged 60-second budget, shipped-helper identity decisions, checkpoint quiescence and independently verified exact source/D1 pairing, followed by runtime resume. Cleanup was verified separately across native compute, GitHub, R2 and PostgreSQL. Exact evidence is in [Task 213](213-development-process-lifecycle-convergence.md).

This closes the native process-lifecycle gate only. Preserve historical failure evidence and its attribution limits. Task 215 follows under parent 214; Task 193 remains acceptance-only and paused until the R2-native persistence/backend-removal work is complete.
