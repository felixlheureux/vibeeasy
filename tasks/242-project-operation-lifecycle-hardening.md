# Task 242 — Project Operation Lifecycle Hardening Before Automatic Checkpointing

**Type:** Parent Plan / P0 lifecycle prerequisite — execute children, not this file.
**Priority:** P0 — prevent queued Project work from compounding into stale-resource and retained-lease failures.
**Status:** Complete — 2026-10-05; Tasks 243–246 and their local/native/development proof are complete.

## Goal

Close the lifecycle gaps exposed by the October 4 preview/missing-file incident before automatic checkpointing is added.

Preserve the scoped fix that already landed:

~~~text
acknowledged missing file
→ workspace.file_not_found
→ invocation-local settled rejection
→ clean lease release

one-time operator recovery
→ persistent queue epoch
→ stale queued callers fenced
~~~

Do not reopen those completed fixes.

## Incident-derived failure chain

Observed:

~~~text
settled file absence was misclassified
→ lease retained
→ later requests waited behind it
→ a queued request eventually acquired after ~15 minutes
→ its request-scoped pg.Client had been opened before the wait
→ post-admission checkpoint/source query failed because the client was no longer queryable
→ that new unclassified failure retained another lease
~~~

The broader issue is not one error code. It is the interaction between durable effect settlement, Project lease admission, request-scoped resource lifetime, authorization freshness, and caller cancellation.

## External research — current 2026-10-05

Cloudflare Hyperdrive documents that Worker-side database clients are cheap to create because Hyperdrive maintains the underlying origin pool. New clients per invocation are recommended; stale long-lived clients and driver-level global pools can produce hard failures. Hyperdrive also recommends keeping transactions short and avoiding external/provider work inside transactions.

Cloudflare Workers exposes incoming cancellation through `Request.signal` when `enable_request_signal` is enabled.

Cloudflare Durable Objects changed on 2026-10-01: pending Service Binding calls, DO RPC/fetch, `ctx.container.monitor()`, `waitUntil()` promises, and timers can keep a DO alive after its client disconnects. This is default for compatibility date 2026-10-01+ or opt-in earlier through `durable_object_io_tasks_prevent_eviction`.

Workers tracing now automatically follows JavaScript RPC sessions across Worker and Durable Object boundaries when tracing is enabled.

Current node-postgres behavior is also explicit: after a connection error, the same `Client` remains non-queryable. Transparent reconnect of one broken Client is therefore not the recovery model.

Current sources to re-check in children:

~~~text
https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/
https://developers.cloudflare.com/changelog/post/2025-05-22-handle-request-cancellation/
https://developers.cloudflare.com/changelog/post/2026-10-01-pending-io-keep-alive/
https://developers.cloudflare.com/changelog/post/2026-09-17-javascript-rpc-session-spans/
https://github.com/brianc/node-postgres
~~~

## Locked architecture

~~~text
ProjectCoordinator durable admitted-effect ledger
→ authoritative answer to whether release is safe

request/project authorization before queue
→ resolves trusted internal Project identity only

queue wait
→ no live PostgreSQL client held
→ caller cancellation can remove its waiter
→ bounded admission policy

after lease admission
→ fresh PostgreSQL client
→ re-authorize same user + public Project
→ verify same internal Project and active membership/state
→ resolve template/current checkpoint from fresh durable truth

after admission
→ caller disconnect does NOT blindly revoke already-admitted provider work
→ internal lease/effect settlement continues to completion/fencing

ProjectSandbox / ProjectCoordinator pending I/O
→ Cloudflare DO post-disconnect lifetime protection enabled explicitly
~~~

## Important non-equivalences

~~~text
request cancellation != rollback
lease expiry != provider settlement
public error code != settlement proof
empty local catch state != no durable effect
broken pg.Client != reconnectable session
queue timeout != command/checkpoint timeout
caller disconnect after admission != permission to kill admitted mutation
~~~

## Execution plan

1. [243 — Effect-ledger-authoritative safe Project lease release](243-effect-ledger-safe-lease-release.md)
2. [244 — Fresh post-admission PostgreSQL and Project reauthorization](244-post-admission-db-reauthorization.md)
3. [245 — Cancellable and bounded Project lease admission](245-cancellable-bounded-project-admission.md)
4. [246 — Durable Object post-disconnect lifetime and tracing](246-durable-object-post-disconnect-lifetime.md)

Required order:

~~~text
243
→ 244
→ 245
→ 246
→ close 242
→ 248
→ 249
→ close 247
→ 234
→ 235
→ 236
→ close 233
~~~

## Parent acceptance

- [x] arbitrary failures with no outstanding admitted effect cannot strand a Project lease;
- [x] unresolved/unknown provider effects still prevent release and retain the existing recycle/reconciliation fence;
- [x] no PostgreSQL client survives the Project admission wait;
- [x] Project authorization and mutable source truth are re-read after admission on a fresh client;
- [x] a caller cancelled while queued is removed and cannot later execute;
- [x] queue admission has its own measured/bounded policy rather than borrowing lease/native/test clocks;
- [x] caller disconnect after admission does not silently kill correctness-critical DO/native settlement;
- [x] Platform explicitly enables the current Cloudflare DO pending-I/O lifetime behavior without an unrelated compatibility-date jump;
- [x] development tracing can show Platform → ProjectCoordinator → ProjectSandbox RPC time without custom tracing plumbing;

Successor obligation (not an unfinished lifecycle implementation): Tasks 234–236 must consume the hardened lifecycle instead of compensating for old behavior, after preview/status parent 247 closes.

## Non-goals

~~~text
no blanket release-on-error
no automatic reconnect of a broken pg.Client
no global pg.Pool
no Workflow/Queue orchestration product
no arbitrary timeout increase
no preview-marker timing fix without separate evidence
no automatic checkpoint implementation in this parent
no production rollout
~~~

## Parent closeout — 2026-10-05

Tasks 243–246 close this prerequisite: effect-ledger-authoritative release, fresh post-admission authorization/source truth, cancellable bounded waiting and explicit post-disconnect DO lifetime protection. Task 246 passed the 1,116-test deterministic gate, 6/6 native DB tests, 4/4 idle/restart lifecycle tests and exact hosted ProjectCoordinator/ProjectSandbox RPC trace inspection. Development Platform is published with the unchanged compatibility date and both lifecycle flags; production is excluded. The runtime flag remains a safety net, not a replacement for durable effects/fencing/reconciliation. Short local disconnect proof and explicit native eviction do not claim a measured natural hosted eviction window. Detailed evidence and harness limitations are retained in [Task 246](246-durable-object-post-disconnect-lifetime.md).

Current queue successor is Task 248, then 249 and parent 247 closure before Task 234. No automatic checkpoint behavior is claimed by closing this parent.
