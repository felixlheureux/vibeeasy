# Task 245 — Cancellable and Bounded Project Lease Admission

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
HTTP/MCP request
→ withProjectLease
→ queueEpoch()
→ acquire(ticket, epoch)
→ polling sleep
→ acquire...
→ action after acquired
~~~

Current polling has no incoming request AbortSignal and no explicit waiter cancellation RPC. Waiter TTL is refreshed by every poll.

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

## Current implementation / starting map

`withProjectLease()` and browser lease acquisition poll every 500 ms and renew waiter TTL indefinitely while the calling Worker invocation remains alive. They do not consume the incoming request signal.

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

- [ ] exact queued waiter can be cancelled transactionally;
- [ ] incoming HTTP/MCP cancellation stops pre-admission polling;
- [ ] cancelled waiter can never later execute its action;
- [ ] bounded admission has one measured RuntimeConfig owner;
- [ ] admission budget is separate from lease/native/test clocks;
- [ ] cancel/acquire race is safe;
- [ ] admitted effects are not treated as rollback-capable;
- [ ] workerd/native/full gates pass.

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
