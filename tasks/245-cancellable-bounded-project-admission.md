# Task 245 — Cancellable and Bounded Project Lease Admission

**Status:** Complete — 2026-10-05. Bounded/cancellable admission, actual HTTP/MCP workerd disconnect proof, native DB gate and full deterministic gate passed.

**Priority:** P0
**Parent:** [242 — Project Operation Lifecycle Hardening](242-project-operation-lifecycle-hardening.md)
**Depends on:** [244 — Fresh Post-Admission PostgreSQL and Project Reauthorization](244-post-admission-db-reauthorization.md)
**Successor:** [246 — Durable Object Post-Disconnect Lifetime and Tracing](246-durable-object-post-disconnect-lifetime.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: queued callers can cancel/expire before admission and can never execute afterward
[x] one primary failure model: abandoned/overlong waiter keeps polling and later executes
[x] coordinator queue + transport signal + RuntimeConfig only
[x] no admitted-operation cancellation
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
HTTP/MCP request signal + bounded cleanup retention
→ workspace/browser coordinator
→ acquireProjectLease (fixed admission deadline)
→ queueEpoch()
→ acquire(ticket, epoch, deadline)
→ cancellable polling wait
→ cancelWaiter(ticket, epoch, deadline) on abort/expiry
→ action only after an authoritative grant
~~~

At task start, polling had no incoming request AbortSignal or explicit waiter cancellation RPC, and every poll refreshed waiter TTL. The completed path below adds a fixed admission deadline and exact cancellation while preserving admitted-operation settlement.

## B. Known-good repository pattern

Reuse queue tickets, queue epochs, FIFO state and pure `coordinator-lease.ts` transitions. Add the smallest explicit waiter-cancel transition/RPC.

Use `Request.signal` only for pre-admission caller lifetime. After lease acquisition, existing Project operation/effect settlement owns correctness.

## C. State, race, and retry model

~~~text
queued + request aborts
→ cancel exact ticket/epoch
→ stop polling
→ ticket can never acquire later

queued + admission budget expires
→ cancel exact ticket/epoch
→ return canonical safe busy/unavailable result

cancel races grant
→ transaction decides one state
→ if already granted, caller follows admitted-operation settlement path
→ never delete another holder

queue epoch changes
→ existing cancellation semantics remain
~~~

Do not propagate request abort into already-admitted native mutations as if cancellation were rollback.

## D. Trust and data-boundary model

AbortSignal is request-local control data. Ticket, epoch and internal queue positions are private.

Public errors must not expose internal Project IDs, queue ticket/token, or provider state.

## E. External guarantees vs observations

Cloudflare Workers supports incoming request cancellation via `Request.signal` with `enable_request_signal` compatibility behavior. Re-check current docs before coding.

Cloudflare does not guarantee that client disconnect rolls back work; VibeEasy must separate pre-admission cancellation from post-admission settlement.

## F. Configuration and constant ownership

Introduce one explicit `RuntimeConfig.coordinator` admission-wait budget only after measuring current normal admission/recycle waits in deterministic/native fixtures.

Required relationships:

~~~text
admissionWaitMs > retryAfterMs
admissionWaitMs is independent of leaseDurationMs
admissionWaitMs is independent of native command/checkpoint deadlines
test timeout is not its owner
~~~

Do not increase leaseDurationMs or test timeout.

## G. Applicable contract/developer rules

~~~text
queue state → ProjectCoordinator + coordinator-lease pure transitions
runtime policy → RuntimeConfig.coordinator
request cancellation → transport passes Request.signal to application coordinator
public error → canonical @vibeeasy/contracts error
testing → deterministic queue races + actual workerd request cancellation
~~~

## Goal

Ensure abandoned or excessively queued Project requests stop waiting, remove their queue ownership, and never execute later.

## Why now / dependency

Repeated Preview clicks during the incident could add queued callers rather than fixing the original holder. Queue epoch solved the one-time operator recovery, but normal caller cancellation and bounded admission are still missing.

Task 244 first removes DB resources from the wait so cancellation does not need to unwind a live DB client.

## Required context

~~~text
AGENTS.md
docs/configuration.md
docs/testing.md
tasks/242-project-operation-lifecycle-hardening.md
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/browser/coordinator-client.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/ide/http.ts
apps/platform/src/http/api.ts
apps/platform/src/mcp/server.ts
packages/config/src/policy.ts
packages/contracts/src/errors.ts
~~~

External:

~~~text
https://developers.cloudflare.com/changelog/post/2025-05-22-handle-request-cancellation/
~~~

## Original implementation / starting map

Before this task, `withProjectLease()` and browser lease acquisition polled every 500 ms and renewed waiter TTL indefinitely while the calling Worker invocation remained alive. They did not consume the incoming request signal.

## Locked decisions / invariants

~~~text
- cancellation applies while waiting, not as rollback after admission
- exact ticket + queue epoch identifies the waiter to cancel
- FIFO and recycle fences remain
- cancelled/expired ticket can never execute its action
- one measured admission-wait RuntimeConfig owner
- no queue details exposed publicly
- no blind retries
~~~

## Implementation decisions still open

~~~text
- exact canonical public error code for bounded admission (reuse workspace.unavailable if semantics fit, otherwise add one narrow contract error)
- exact measured default admissionWaitMs
- whether browser and IDE share one private admission helper
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/browser/coordinator-client.ts
request-signal plumbing from HTTP/MCP adapters
packages/config/src/policy.ts
focused workerd/integration tests
~~~

### May change if required

~~~text
packages/contracts/src/errors.ts
docs/configuration.md
docs/code-architecture.md
control-panel safe message only if public semantics change
~~~

### Do not change in this task

~~~text
post-admission provider cancellation
lease effect/release semantics
Cloudflare DO eviction flag
preview startup clocks
automatic checkpoints
~~~

## External research questions

1. Reconfirm `Request.signal` behavior in the pinned/current Workers runtime.
2. Measure normal lease wait/recycle durations in current deterministic/native tests before selecting admissionWaitMs.
3. Confirm MCP handler request signal remains available through the current server wrapper.

# Engineering proof obligations

~~~text
waiting HTTP caller disconnects
→ exact waiter removed
→ later caller is not blocked by it
→ cancelled action never executes

waiting MCP caller aborts
→ same behavior

admission budget expires
→ waiter removed
→ truthful safe error returned

cancel races acquisition
→ if cancel wins: no action
→ if acquisition wins: normal admitted settlement; no destructive cancel

queue epoch changes
→ stale ticket remains cancelled
~~~

# Implementation playbook

## Milestone 1 — exact waiter cancellation primitive

Add pure transition + DO RPC for ticket/epoch cancellation and deterministic FIFO/race tests.

## Milestone 2 — Request.signal + bounded admission

Thread caller signal into IDE/browser/MCP/HTTP admission and add measured RuntimeConfig admission budget.

## Milestone 3 — actual workerd cancellation proof

Abort real waiting requests and prove their actions never execute and no waiter remains.

# Cross-cutting implementation rules

~~~text
- no abort-as-rollback after lease grant
- no queue polling forever
- no arbitrary sleeps in tests
- no lease-duration increase
- no test-timeout increase
- no public internal queue identity
~~~

# Failure / recovery cases to implement

~~~text
abort before first acquire
abort while waiting
abort racing acquire
budget expiry
cancel RPC failure
queue epoch change
recycle_pending wait cancellation
~~~

On cancel-RPC uncertainty, action must still not execute from the cancelled request; durable waiter expiry/epoch remains fallback.

# Tests

Use pure queue transition tests plus actual workerd request cancellation. Browser UI automation is not required unless a public UI behavior changes.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm test:native:db
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update architecture/config/testing with pre-admission cancellation semantics and the distinct admission-wait clock.

# Acceptance criteria

- [x] exact queued waiter can be cancelled transactionally;
- [x] incoming HTTP/MCP cancellation stops pre-admission polling;
- [x] cancelled waiter can never later execute its action;
- [x] bounded admission has one measured RuntimeConfig owner;
- [x] admission budget is separate from lease/native/test clocks;
- [x] cancel/acquire race is safe;
- [x] admitted effects are not treated as rollback-capable;
- [x] workerd/native/full gates pass.

# Stop condition

Stop when queue admission is cancellable and bounded without weakening post-admission fencing.

# Non-goals

~~~text
- No admitted-operation cancellation
- No automatic checkpointing
- No DO lifetime flag
- No preview phase UI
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
Request.signal research:
Measured admission timing:
Cancellation/race model:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


## Completed implementation and evidence — 2026-10-05

Implemented:

- Workspace and browser clients reuse `ide/lease-admission.ts`; HTTP and MCP composition supply the incoming request signal and a narrow cleanup-retention callback using the actual `ctx.waitUntil`.
- `ProjectCoordinator.cancelWaiter` and pure `cancelLeaseWaiter` cancel the exact ticket/queue epoch in the same durable transaction boundary used by acquisition. Cancellation preserves any granted holder, admitted effects and recycle fence. FIFO survivors keep their order.
- Every acquisition RPC carries its original absolute deadline, including the post-recycle continuation. Waiter refresh is clipped to that deadline; cancellation tombstones expire at it, and delayed expired RPCs are rejected even after pruning. Cancelled/expired queue entries are removed.
- `RuntimeConfig.coordinator.admissionWaitMs` owns a 60,000 ms default, validated above `retryAfterMs`. Epoch lookup, polling and recycle waits share this fixed budget. Active lease, native operation, checkpoint and test clocks did not change. No environment variable was introduced.
- Cancellation confirmation is one attempt bounded by the existing 500 ms poll interval. Failed/stalled confirmation stops the caller without action or replay; waiter expiry and the original deadline remain the fallback. A transactionally granted lease is returned to normal settlement, including a lost acquisition reply that cancellation authoritatively resolves.
- Admission expiry/abandonment uses existing `workspace.unavailable` (503/backoff) without public queue identity. Operator epoch cancellation and unsettled effects preserve their existing inspection-required semantics. Original private RPC causes are retained for diagnostics; arbitrary request abort reasons are not trusted diagnostics.

Engineering evidence:

- Authoritative path reused: the existing ProjectCoordinator storage transactions and pure queue transitions, existing IDE/browser admitted-operation helpers, fresh PostgreSQL admission scopes and canonical errors.
- State authority and atomicity: coordinator storage decides grant/cancel ordering; no provider call occurs inside a queue/cancellation transaction. Cleanup never deletes another token or clears a recycle fence.
- Request cancellation ends at grant. The admitted operation uses its independent ownership signal/effect ledger, never the incoming request signal. Unit tests explicitly prove post-admission caller abort does not revoke that context.
- All admission timers/listeners are cleared. No live PostgreSQL client crosses the wait. Exact-edit, source/D1 durability, unknown-work fencing and authorization checks remain on their established paths.
- No blind retries, admission-duration renewal, command/checkpoint/test timeout increase, lease-duration increase, public ticket, application-service execution context, or provider-wide capability was added.

Request.signal research:

- Checked current [Cloudflare request cancellation changelog](https://developers.cloudflare.com/changelog/post/2025-05-22-handle-request-cancellation/), [Request.signal documentation](https://developers.cloudflare.com/workers/runtime-apis/request/#properties), [waitUntil lifetime documentation](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil), and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Repository pins: Wrangler 4.136.2, workerd 1.20260921.1, Miniflare 5.20260921.0-alpha, MCP server 2.0.0 and Cloudflare OAuth Provider 1.2.1. Inspected pinned MCP request serving/abort teardown and OAuthResourceServer dispatch: the provider forwards the original Request to authorized serving; the request-local composition retains its signal for both protocol paths.
- Enabled `enable_request_signal` on Platform, regenerated its runtime type header, and retained compatibility date 2026-09-21. No DO pending-I/O flag or tracing change from Task 246 was included.
- Observed local workerd distinction: a received abort event alone did not keep the asynchronous cancellation continuation alive. A diagnostic `waitUntil` proved the event reached the Worker; production now retains the bounded cancellation promise itself. Final HTTP/MCP proofs contain no unrelated diagnostic hold.

Measured admission timing:

- Before selecting the new policy, the existing local native settled-rejection fixture measured immediate admission at **11 ms** and physical-recycle admission at **167 ms**. Baseline: one native case passed with three receipt-owned creations cleaned. Temporary timing instrumentation was removed; log: `/tmp/task245-baseline-native-authorized.log`.
- Normal real workerd queued admission, with holder release after observing the waiter and no arbitrary sleep, measured **508 ms** in the complete Worker gate. This validates the existing 500 ms polling behavior under the new independent 60-second budget. Log: `/tmp/task245-worker.log`.
- These are local deterministic/native measurements and conservative headroom, not hosted tail-latency or production-load claims. Waiting behind a legitimately long holder can expire safely and return backoff rather than wait for the 15-minute active lease.

Tests:

- Platform unit: **443/443 passed** in the final gate, including 11 admission lifetime/race cases and 12 pure queue cases. Covers pre-abort, abort while queued, delayed acquisition, grant winning a lost-reply race, fixed budget, failed/stalled cancel RPC, bounded epoch lookup, timer cleanup and independent post-grant signal.
- Config: **22/22 passed**, including admission-budget validation.
- Platform PostgreSQL integration: **191/191 passed**, 22 files, retaining fresh-client authorization/source/checkpoint evidence.
- Complete `corepack pnpm test:worker`: **7/7 tasks successful**, including Platform direct workerd **38/38**, coordinator **18/18**, Node-driven runtime **5/5** (two real HTTP/MCP disconnect cases plus local D1), Auth provider and starter runtime suites.
- Durable workerd cases prove cancellation persistence across eviction, FIFO survivors, cancel/acquire ordering, pre-cancelled/expired tickets, old-epoch cancellation isolation, recycle-fence preservation, normal queued admission and bounded expiry.
- Native `corepack pnpm test:native:db`: **6/6 passed**, two files, 158.92 seconds; the same-Project F1–F5 case completed in 48.12 seconds. Cleanup verified **14 owned creations, zero residue**. Log: `/tmp/task245-native-db.log`.
- Final `corepack pnpm check`: **1,113 tests passed; 26/26 tasks successful**, zero cache hits, 67.895 seconds. Includes all deterministic types/runtime/PostgreSQL/AX/build/static checks. Log: `/tmp/task245-check-final.log`.
- Generated Worker types, focused Platform typecheck, Biome, docs checks and `git diff --check` passed.

Failure/recovery evidence:

- Initial sandboxed baseline attempts failed before tests because loopback/Docker access was restricted; authorized local runs passed. No product clock changed.
- Initial service-binding and loopback cancellation fixtures retained queued waiters when asynchronous cleanup lacked invocation lifetime retention. Evidence is retained in `/tmp/task245-worker-cancellation.log`, `/tmp/task245-real-http-direct.log` and `/tmp/task245-real-http-reset2.log`. The diagnostic event hold passed; final production-helper proofs passed with the bounded cancellation hold and no diagnostic state.
- The first full gate failed its root fixture inventory because the Node runtime lane listed only local D1. The exact expected inventory now includes the new cancellation fixture; ownership/DB-isolation assertions were preserved. Focused lane tests **7/7** and final full gate passed. Initial log: `/tmp/task245-check.log`.
- No automatic retries, arbitrary sleeps, test assertion weakening or unexplained timeout increase was used.

Provider/cloud/AX evidence: actual local workerd, real MCP SDK, native Docker and PostgreSQL were exercised. Existing deterministic AX scenarios passed in the full gate. No hosted provider run, deployment, reset, UI browser automation or production claim was required/performed.

Docs impact: updated architecture, agent interface, code architecture, configuration and testing for pre-admission cancellation, the separate clock, cleanup retention and the Node-driven real-HTTP fixture. Queue and parent acceptance updated in the same change.

Deviations: the real workerd proof uses the existing Node runtime lane with direct HTTP sockets and the same pinned esbuild/Miniflare versions already used by Auth. Bounded `waitUntil` cleanup retention was necessary to prove actual queued cancellation; it does not implement Task 246's DO lifetime/tracing work.

Follow-ups intentionally not done: Task 246 post-disconnect admitted DO lifetime/tracing, automatic checkpointing, preview phase UI, production rollout and hosted latency measurement.
