# Task 244 — Fresh Post-Admission PostgreSQL and Project Reauthorization

**Status:** Complete — 2026-10-05. Fresh admission scopes, PostgreSQL regression proof, native DB gate and full deterministic gate passed.

**Priority:** P0
**Parent:** [242 — Project Operation Lifecycle Hardening](242-project-operation-lifecycle-hardening.md)
**Depends on:** [243 — Effect-Ledger-Authoritative Safe Project Lease Release](243-effect-ledger-safe-lease-release.md)
**Successor:** [245 — Cancellable and Bounded Project Lease Admission](245-cancellable-bounded-project-admission.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: no PostgreSQL client or stale authorization survives a long Project lease wait
[x] one primary failure model: request-scoped DB/resource state goes stale before lease admission
[x] 1–3 implementation boundaries: service composition, DB scope factory, authorization/source selection
[x] no queue cancellation/budget
[x] no coordinator-release redesign
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Historical starting path (replaced by this task):

~~~text
transport/MCP request
→ createDb()
→ ProjectsService authorization
→ HeadlessIdeService construction with same Database
→ Project lease wait
→ serialized()
→ sources.currentCheckpoint(projectId) on the old Database
→ runtime operation
~~~

Implemented authoritative path:

~~~text
short DB scope before admission
→ authenticate/authorize enough to resolve public Project to trusted internal Project identity
→ close DB scope

wait for Project lease
→ no PostgreSQL client retained

fresh DB scope after admission
→ re-authorize same principal/public Project
→ require same internal Project identity + active state/membership
→ resolve template/current checkpoint
→ construct DB-backed checkpoint/source services used by the operation
→ close DB scope after application work that needs it
~~~

## B. Known-good repository pattern

Reuse `createDb`, `ProjectsService`, `WorkspaceSourceService`, and existing application services through a narrow injected database/session factory. Do not make HeadlessIdeService import raw environment/config.

## C. State, race, and retry model

Authorization before waiting is only an identity hint, not permission to execute later.

~~~text
membership/project changes while queued
→ fresh post-admission authorization sees current truth
→ action does not run if no longer authorized/active

pg.Client breaks while queued
→ irrelevant because no client is held during wait

fresh post-admission DB connect/query fails
→ operation fails before provider mutation
→ Task-243 release path can release safely
~~~

Do not transparently reconnect an already-broken `pg.Client`; node-postgres treats it as non-queryable after connection error.

## D. Trust and data-boundary model

Trusted control data carried across the queue wait:

~~~text
principal userId
public Project ID
expected internal Project ID resolved during pre-admission authorization
~~~

Post-admission authorization must independently re-derive and compare the internal Project ID.

Do not carry mutable Project/source/checkpoint rows across the wait.

## E. External guarantees vs observations

Cloudflare Hyperdrive recommends short-lived Worker-side clients and maintains origin pooling underneath them. Re-check current Hyperdrive connection-lifecycle docs before coding.

Observed incident evidence: a request-scoped `pg.Client` opened before a ~15-minute wait later failed as not queryable. node-postgres current source/tests explicitly keep a client non-queryable after connection error.

## F. Configuration and constant ownership

No new timing/configuration values.

Do not add a pool, keepalive query, reconnect loop, or environment knob.

## G. Applicable contract/developer rules

~~~text
DB lifecycle → @vibeeasy/db createDb + narrow application-owned scope/factory
authorization → ProjectsService current membership/project checks
source truth → WorkspaceSourceService after lease admission
provider effects → existing lease/effect fencing
testing → real PostgreSQL/Testcontainers with controlled long/admission wait
~~~

## Goal

Ensure queued Project operations execute only with fresh PostgreSQL resources and fresh authorization/source truth after lease admission.

## Why now / dependency

The October 4 incident proved the current request-scoped DB lifetime can outlive the connection's usefulness. It also revealed an authorization freshness gap: a caller authorized before a long wait may execute after membership or Project state changed.

Task 243 first ensures pre-effect DB failures release safely.

## Required context

~~~text
AGENTS.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
tasks/242-project-operation-lifecycle-hardening.md
apps/platform/src/http/context.ts
apps/platform/src/http/api.ts
apps/platform/src/mcp/server.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/workspace-source.ts
apps/platform/src/projects/service.ts
packages/db/src/client.ts
~~~

External:

~~~text
https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/
https://github.com/brianc/node-postgres
~~~

## Current implementation / starting map

`withActor()` still owns the short non-queued Project CRUD path. REST IDE/browser composition now resolves identity without opening a request-wide DB. MCP owns no shared DB. `HeadlessIdeService` closes its initial authorization scope before admission and constructs `AdmittedIdeOperations` with fresh DB-backed capabilities after reauthorization. Browser authorization also uses independent scopes and rechecks the Project after admission. The old request-scoped client path described above is historical incident context only.

## Locked decisions / invariants

~~~text
- no live PostgreSQL client during Project lease wait
- post-admission authorization is mandatory
- post-admission internal Project ID must match the pre-admission resolved identity
- mutable template/checkpoint truth is resolved after admission
- no automatic pg.Client reconnect
- no global pg.Pool
- no DB transaction across lease wait or provider/network work
- public API/MCP contracts remain unchanged
~~~

## Implementation decisions still open

~~~text
- exact narrow `DatabaseScope` / `withDatabase` factory interface
- whether pre-admission resolution returns only internal/public/workspace IDs or an even smaller identity record
- whether DB-backed checkpoint capabilities are instantiated lazily inside the post-admission scope
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/http/api.ts composition
apps/platform/src/mcp/server.ts composition
narrow DB scope/factory module
PostgreSQL integration tests
~~~

### May change if required

~~~text
apps/platform/src/http/context.ts
apps/platform/src/projects/service.ts narrow identity method
apps/platform/src/ide/workspace-source.ts
docs/code-architecture.md
~~~

### Do not change in this task

~~~text
ProjectCoordinator queue policy
Request.signal handling
lease durations
Cloudflare compatibility flags
automatic checkpoint scheduler
~~~

## External research questions

1. Reconfirm Hyperdrive's current recommended Worker-side connection lifecycle.
2. Reconfirm current node-postgres broken-client semantics.
3. Audit every DB-backed object captured by HeadlessIdeService that may currently survive a lease wait.

# Engineering proof obligations

~~~text
queue wait occurs
→ original/pre-admission Database is closed before wait

after admission
→ fresh Database is created
→ membership/project active-state rechecked
→ same internal Project identity required
→ current checkpoint/source loaded fresh

membership revoked while queued
→ action never reaches runtime/provider

Project archived while queued
→ action never reaches runtime/provider

pre-admission DB client intentionally broken after authorization
→ post-admission operation succeeds through fresh client

post-admission DB failure before provider effect
→ clean lease release through Task 243
~~~

# Implementation playbook

## Milestone 1 — introduce narrow DB-scope composition

Separate short pre-admission identity/authorization from post-admission DB-backed operation composition.

## Milestone 2 — fresh reauthorization/source resolution after lease admission

Re-authorize and compare internal Project identity before any runtime/provider call.

## Milestone 3 — real PostgreSQL race/regression proof

Exercise stale/broken pre-admission client and membership/project changes during controlled queue waits.

# Cross-cutting implementation rules

~~~text
- no reconnecting a broken pg.Client
- no DB client retained in closures across queue wait
- no transaction across remote/provider work
- no stale authorization snapshot treated as execution permission
- no duplicate authorization implementation outside ProjectsService
~~~

# Failure / recovery cases to implement

~~~text
fresh post-admission DB unavailable
membership removed during wait
Project archived during wait
Project identity mismatch
checkpoint/source row changes during wait
pre-admission request DB becomes broken
~~~

# Tests

Use real PostgreSQL/Testcontainers. A fake DB cannot prove stale-client elimination or authorization freshness.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:native:db
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update code architecture to state that Project lease waits do not retain DB connections and that execution authorization/source truth is refreshed after admission.

# Acceptance criteria

- [x] no Database/pg.Client is retained across Project lease waiting;
- [x] post-admission authorization is performed on a fresh DB scope;
- [x] same internal Project identity is revalidated;
- [x] mutable source/checkpoint truth is resolved after admission;
- [x] revoked membership/archive during wait prevents runtime execution;
- [x] broken pre-admission client cannot poison post-admission work;
- [x] no reconnect/pool workaround is introduced;
- [x] integration/native/full gates pass.

# Stop condition

Stop when DB and authorization lifetime are correctly scoped around admission.

Do not add cancellation/bounded admission yet.

# Non-goals

~~~text
- No queue cancellation
- No admission timeout policy
- No Cloudflare runtime flag
- No automatic checkpointing
- No PostgreSQL pool/reconnect framework
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Hyperdrive/node-postgres research:
DB scope model:
Post-admission authorization proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Completion evidence — 2026-10-05

Implemented:
- `createDatabaseScope` owns a new `createDb` client and awaited cleanup for each invocation. Initial Project authorization returns only the expected internal identity; no DB-backed service, source row or client crosses the coordinator wait.
- `HeadlessIdeService` snapshots the principal identity, re-authorizes through `ProjectsService` after admission, verifies the same internal Project and constructs the existing workspace algorithms in `AdmittedIdeOperations` under the exact admitted lease. Template/checkpoint selection, recovery, snapshots, backup persistence and checkpoint ledger use that fresh scope.
- REST and MCP use the same provider composition. MCP Project tools own individual scopes, discovery opens no database, and started tools retain their own scopes until settlement through stream EOF/failure/cancellation. Browser composition no longer holds its authorization client across IDE or browser admission; browser actions re-authorize before provider/session access.

Engineering evidence:
- PostgreSQL remains authorization/source/checkpoint truth. ProjectCoordinator remains lease/effect authority; its Task-243 release logic, fencing and unknown-outcome semantics are unchanged. No transaction crosses queue admission or provider work.
- No new configuration, operational value, pool, keepalive, reconnect loop, queue budget, cancellation policy or compatibility flag was added. Public REST/MCP contracts remain unchanged.
- Existing editing/hydration/checkpoint integration tests continue to prove their algorithms at the admitted boundary. The AX harness and native combined source-preservation journey traverse the admission service.

Hyperdrive/node-postgres research:
- Checked current [Hyperdrive connection lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/) and [release notes](https://developers.cloudflare.com/hyperdrive/platform/release-notes/). Hyperdrive owns origin pooling; short Worker-side clients are appropriate. Automatic end-of-invocation cleanup does not replace deliberate closure before an in-invocation admission wait.
- Inspected exact lockfile/runtime `pg@8.23.0` and its client implementation, plus [upstream client source](https://github.com/brianc/node-postgres/blob/master/packages/pg/lib/client.js). Connection errors leave a client non-queryable; no attempt was made to reconnect that instance. The upstream releases page contains no published releases.

DB scope, authorization and recovery proof:
- Nine real PostgreSQL/Testcontainers cases use controlled admission barriers without arbitrary sleeps. They observe actual pre-admission client closure, terminate the exact fixture backend after initial authorization and prove fresh-client success, revoke membership/archive while queued, reject internal identity mismatch, fail a real fresh connection against a nonexistent database, observe clean release without runtime work, and resolve a checkpoint finalized during the wait.
- Ensure, exec and checkpoint also reject an archive introduced while queued. Request-owned scopes and pending fixture operations are drained before fixture removal.
- Native F1–F5 retains unsaved source and physical generation through settled rejection and unknown-work fencing while using fresh authorization scopes and the actual coordinator/native filesystem boundary.

Tests:
- Platform PostgreSQL integration: **191/191 passed**, 22 files; focused admission regression **9/9 passed** after strengthening post-admission failure to a real connection failure.
- Platform unit: **429/429 passed**, 49 files. MCP stream lifecycle proves started-tool settlement and scope cleanup for completion/cancellation/failure.
- Native DB aggregate: **6/6 passed**, 2 files, 165.97 seconds. Fixture cleanup verified **14 owned creations, zero residue**. Log: `/tmp/vibeeasy-task244-native.log`.
- AX: **16/16 tests passed**, including **13/13 baseline scenarios**, with unchanged outcome assertions.
- Final `corepack pnpm check`: **1,090 tests passed; 26/26 tasks successful**, zero cache hits, 56.766 seconds. Includes typechecks, local workerd/PostgreSQL/starter D1, dashboard build, architecture/conventions/lint/docs/config/version checks. Log: `/tmp/vibeeasy-task244-check-complete.log`.
- `git diff --check` passed.

First-failure evidence and corrections:
- Initial unit run found four obsolete stream-wide DB expectations. During their migration, three tests hit their unchanged 5-second deadline because the SDK mock never invoked the server factory and therefore never registered/started the controlled tool. The mock now invokes that factory; the unchanged settlement assertions pass. No runtime/test clock increased.
- Initial PostgreSQL proof used the wrong expected membership error; the existing canonical rejection is `workspace.not_found`, and provider exclusion/release assertions remain intact.
- First full-gate attempt retained the old simulated DB-failure wording after changing the fixture to a real fresh-client connection failure. The actual failure was the expected PostgreSQL query rejection; its expectation was corrected.
- Next full gate exposed the AX harness's old constructor composition. It now uses the same admission service with its established explicit AX capabilities; no scenario or assertion was weakened. Logs remain `/tmp/vibeeasy-task244-check.log` and `/tmp/vibeeasy-task244-check-final.log`.
- Initial sandboxed PostgreSQL preflight could not access Docker; all required PostgreSQL/native/full validation subsequently ran with approved local-runtime access.

Provider/cloud/AX evidence: actual local native/workerd/PostgreSQL executed; remote Hyperdrive/cloud/hosted-client acceptance was not run. No deployment or persistent environment reset.

Docs impact: updated `docs/code-architecture.md`, `docs/architecture.md` and `docs/testing.md` for admission/resource lifetime and MCP settlement. Task queue and parent acceptance reflect completion.

Deviations: browser and scoped MCP Project composition were included because they otherwise retained the old shared client across IDE/browser waits. No separate business semantics were introduced.

Follow-ups intentionally not done: Task 245 admission cancellation/budget, Task 246 DO lifetime/tracing, and automatic checkpointing. Parent 242 remains open.
