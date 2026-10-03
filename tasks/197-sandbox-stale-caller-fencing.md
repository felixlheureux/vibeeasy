# Task 197 — Fence stale Project mutation continuations

**Priority:** P0 — mandatory before Task 193.
**Parent:** [194](194-sandbox-1-review-remediation-gate.md).
**After:** [195](195-sandbox-lease-settlement-certainty.md) and [196](196-sandbox-command-outcome-propagation.md).
**Next:** [198](198-sandbox-managed-role-restart.md).

## Goal / task-size decision

Once a Project operation loses ownership, it cannot admit further effects against a replacement owner/generation, and already-admitted effects must settle or remain fenced before replacement work proceeds.

This is one atomic concurrency invariant spanning the existing lease client, authoritative coordinator and effect-admission boundary. Implement as one coherent change; a heartbeat-only patch followed later by receiver fencing would leave an unsafe intermediate state. This is not permission for a generic distributed lock/workflow framework. Preserve 195's known-settled releases and 196's explicit command certainty.

## Reviewed failure and owners

At `ad5feaa`, `withProjectLease` ignores heartbeat rejection and `false`. `lease.advance()` validates ownership only at selected service steps. Native command/write/start APIs carry no authoritative operation fence. Destroying a physical container cannot cancel the platform Worker that was awaiting an earlier RPC.

```text
A acquires lease -> checks generation -> awaits
A loses heartbeat/lease -> coordinator recycles -> B admitted
A resumes -> next command/write/start/publish is still accepted
```

Read current task/architecture/config/testing rules, parent 194 and the preceding child reports. Inspect:

- `apps/platform/src/ide/coordinator-client.ts`, `service.ts`, `runtime.ts` and their tests.
- `sandbox/coordinator.ts`, `coordinator-lease.ts` and runtime concurrency tests.
- `sandbox/project-sandbox.ts`, `native-io.ts`, `runtime.ts`, `ide-runtime.ts` — actual mutation admission and compute generation.
- `sandbox/workspace.ts`, `git.ts`, native file/process calls and code-intelligence callbacks — asynchronous continuations after admission.
- `ide/development-checkpoints.ts`, `development-db-restore.ts`, snapshot service and finalization callers — durable effects that physical shutdown does not undo.
- `sandbox/operations.ts` and test operator entrypoint — explicit privileged destruction is a separate authority, not an accidental bypass for normal work.

Follow each actual current call path; don't add unused fence fields that transports never enforce.

## External guarantee gate

Recheck pinned runtime behavior and current primary docs:

- https://developers.cloudflare.com/durable-objects/best-practices/error-handling/
- https://developers.cloudflare.com/durable-objects/api/state/
- https://developers.cloudflare.com/workers/runtime-apis/rpc/
- https://developers.cloudflare.com/containers/api/durable-object-container/

Distinguish cancellation of local waiting, failure of an RPC session, native process termination and confirmed external side-effect settlement. A reset/new stub supplies connectivity, not ownership or proof that previous work did not execute. Do not rely on DO request serialization across arbitrary awaits, container destruction canceling a Worker, or Git/DB accepting an application fencing token natively.

## Locked design requirements

1. ProjectCoordinator remains the single ownership authority. Use a narrow private operation context/fence derived from its current token/epoch; no public caller-generated approval/idempotency/fence field.
2. A stale caller cannot pass an earlier check, await, and then mutate under new ownership. Fence validation must be coupled to actual effect admission at the authoritative owner, not only checked once in the service or just before an unguarded await.
3. Heartbeat false means revoked ownership. Heartbeat transport failure means ownership is not established: stop admitting new effects, propagate cancellation through the action, and use a fresh authoritative observation where appropriate. Never swallow the failure and continue blindly.
4. Cancellation is not the safety proof. Already-running work must be tracked, bounded and settled/terminated/fenced before a replacement owner can access conflicting state. No remote call inside a PostgreSQL/DO storage transaction.
5. Fence identities must not be reused after clean release, queue-empty cleanup, DO eviction or physical replacement. Audit current deletion of lease state and epoch reset; use durable monotonic generation or equivalently collision-safe non-reused ownership. Guest files/role records cannot authorize a fence.
6. Old cleanup/release/hold/stop requests cannot clear B's work hold, kill B's role, destroy B's compute or extend B's lifetime. Match ownership and physical generation at these effect boundaries too.
7. Git publication, R2 staging and DB checkpoint finalization are not undone by physical shutdown. The final design must prevent late A from publishing/finalizing over B, while recognizing an already-committed A result without replay. A separate check-then-finalize across two independent stores is not an atomic guard.

## Milestone 1 — Specify the ownership/admission state machine

Before changing code, document in the task report:

```text
where ownership is granted and persisted
when a mutation becomes admitted
where revocation linearizes
what keeps already-admitted work fenced
when replacement B may be granted
how token/epoch/generation survive reset
which paths remain legitimately passive/privileged
how durable Git/R2/DB effects settle before release
```

Choose the smallest implementation through current owners. A private fenced operation context and recipient-side generation/admission enforcement are appropriate when they meet these obligations. Do not mechanically append a token to every function while retaining unfenced entrypoints. If an operation's provider cannot enforce the fence, keep its authoritative execution/settlement serialized before activating B; explain that boundary and test it.

Keep passive `workspace.status`/logs/browser observation non-waking. Source reads that prepare a cold checkout are not purely passive and need the correct admission. Do not broaden this task to new product actions.

## Milestone 2 — Wire ownership end to end

Make lease loss visible to `action`, propagate its bounded cancellation, and enforce the private context at every subsequent side-effectful step: compute start/preparation, source writes/edits, commands, role startup/shutdown, D1 reset/import/migration and checkpoint publication/finalization. A fresh stub must preserve the same current authority and must never silently obtain a fresh lease for A.

Prevent stale responses from being reported as current success or issuing a preview capability for an obsolete generation. Cleanup runs only against the resources and authority it owns. A refused stale command must not start compute as part of checking it.

Use current error/result owners. Preserve the initiating uncertain outcome and any confirmed durable result. Do not use `retry: inspect_first` as a liveness signal, blanket release errors, grant after timeout without remote settlement, or solve this by increasing the lease duration.

Keep existing development-stage clean-break permission: internal APIs can change together, obsolete unfenced APIs/tests should be removed, and all current service/provider callers must adopt the one authoritative path. No permanent compatibility route accepting missing fences.

## Milestone 3 — Adversarial interleaving proof

Use deterministic barriers and the actual coordinator/native test seam. At minimum:

- Pause A after its initial generation check but before a source write/command. Revoke/expire A, complete safe settlement and admit B, then resume A. A cannot write, exec, ensure/start compute or claim success against B.
- Pause A inside cold source preparation between RPCs. After ownership loss, the next install/D1/start RPC is rejected; no silently reacquired ownership.
- Heartbeat returns false and separately rejects while A awaits. Both stop further admission. B remains blocked until any already-admitted mutation is safely settled, not just until a local promise rejects.
- Old response arrives after B starts; it cannot promote B's prepared state or generate a current success result. Old release/hold/role cleanup/destroy calls cannot affect B.
- Pause A around checkpoint publication and current-pointer finalization. Demonstrate no stale overwrite, duplicate publication, mispaired source/DB snapshot or premature B admission. Include lost-response reconciliation of a commit that really happened.
- Evict/restart the coordinator and native DO at relevant ownership transitions. Fences do not repeat and revoked A does not become valid because an empty queue or new compute instance was created.
- Ordinary successful builds/checkpoints still finish, and Task-195 conflict recovery preserves unsaved files with no reset.

One token-validation unit test is insufficient. Use a real native owned-Project stale-continuation test plus real PostgreSQL atomic-finalization coverage when that boundary changes. Report which remote publication race is covered by deterministic provider-port tests versus a real provider; do not claim cloud proof from local fakes. No public fault-injection endpoint and no Test1 reset.

## Scope / verification

Expected changes are the existing coordinator/client and the private runtime/effect-admission seam with their callers. Changes to checkpoint guards are allowed only to enforce this same invariant. Do not add a second lock table/service, global job framework or client-visible tokens. Existing configuration owns deadlines/limits.

Run focused coordinator/service/native races, relevant PostgreSQL checkpoint/restore integration, then `corepack pnpm check`, `corepack pnpm eval:ax`, the documented rebuilt-image native suite and `git diff --check`. No rollout in this task.

## Acceptance criteria

- [x] Lease loss is observable and prevents further A admission; heartbeat failure is no longer silently ignored.
- [x] Recipient/authoritative-owner fencing prevents stale continuations across awaits, reacquired stubs and replacement generations.
- [x] Already-admitted effects are settled/fenced before B; cancellation/container recycle alone is not used as proof.
- [x] Stale cleanup/holds/releases cannot affect B; fence identity survives empty-queue cleanup and DO restart.
- [x] Git/R2/DB checkpoint boundaries cannot be overwritten/finalized by stale A and preserve real committed results.
- [x] Adversarial native/durable regressions and healthy/conflict journeys pass with original bounds.
- [x] One private authoritative path remains; full checks pass and actual proof limitations are documented.

## Stop / report

Report state machine and linearization points, all admitted-effect owners, heartbeat/cancellation propagation, fence persistence, durable publication settlement, tested interleavings, native/DB/provider proof distinctions, checks and docs. Stop after this invariant is closed; Task 198 follows and 193 remains blocked.


## Implementation report — 2026-10-03

### Ownership/admission state machine

ProjectCoordinator remains the sole authority. Its durable lease queue grants a random token and monotonically increasing epoch; clean release retains the epoch rather than deleting the queue. The private invocation context captures that exact token and cancellation signal. Fresh stubs change connectivity only, never token or ownership. No public token, second lock table, or generic workflow framework was added.

Admission and revocation linearize in coordinator storage transactions. Native receivers derive the Project from their durable identity, persist a uniquely identified effect under the active unexpired token, then execute outside the transaction. Direct native mutation methods require the receiver's private admission context. Missing/revoked admission returns before waking compute. Source preparation, dependency commands, D1 reset/import/migrations, reads that prepare compute, source writes, dev/semantic role changes, holds and keepalive refresh all use this path.

Heartbeat false and transport rejection abort the invocation and request revocation through a fresh stub with the same token. Subsequent effects and successful result projection require ownership. Ensure issues its preview result inside the same lease; the helper checks ownership again before exposing success. Semantic preparation/start/query/recheck now holds one coherent lease instead of releasing it around side-effectful provider work.

Already-admitted effects remain durably recorded while their receivers execute. A local timeout aborts waiting but retains underlying asynchronous work in the receiver's pending set; settlement drains those continuations before acknowledging completion. Expiry/revocation cannot clear effects. A replacement request encountering unresolved admissions returns the existing inspection-required unknown outcome rather than polling forever. Compute-only uncertainty requires physical recycle after receiver settlement; durable unknown work cannot be settled by physical destruction. Every command is admitted durably because it can invoke Git or another provider indirectly. Known completed commands settle; unknown commands remain fenced even after process cleanup. Arbitrary remote effects have no generic automatic reconciliation. A receiver that disappears without reporting settlement leaves a persistent fence across restart: this is safe refusal, not a claim of automatic recovery or exactly-once execution.

Once admissions settle, replacement acquisition persists a separate random recovery identity. The native receiver admits that identity before physical destruction; only matching confirmed completion clears the recycle fence. Old recovery continuations cannot clear a later recovery or destroy B. Tokens/epochs and pending effects survive coordinator eviction. Captured facades, role/hold ownership and recipient admission prevent stale source mutations, hold/release/stop operations and keepalive alarms from borrowing B's authority. Passive status, role/log observation and preview transport remain non-waking; explicitly authorized operator/test/owned cleanup destruction remains a separate authority.

### Durable checkpoint boundary

R2 snapshot creation, PostgreSQL pair staging/finalization and exact-SHA Git publication each execute under durable admission. PostgreSQL's existing sequence/current-pointer transaction remains the business truth; no transaction spans provider calls. Read-only stage/finalize inspectors recognize a commit whose response was lost while the original admission still excludes replacement. They never replay the mutation or clear another token's record. Restore-time staged-pair reconciliation also holds durable admission.

Native commands, including managed Git pushes, are durable effects. A known successful push settles its native record, while the encompassing publication admission spans fresh remote verification. A failed/uncertain push retains a private publication identity; only receiver settlement plus fresh exact-SHA observation under its original token clears that record. Confirmation cannot clear a still-running receiver or B's publication. Unresolved remote effects remain fenced rather than being inferred safe from timeout, new stubs, physical destruction or SQL sequence checks alone.

### Research and proof boundaries

Inspected installed Sandbox 1.0.0/native Container types and current primary Cloudflare documentation: [DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/), [state](https://developers.cloudflare.com/durable-objects/api/state/), [RPC](https://developers.cloudflare.com/workers/runtime-apis/rpc/), [RPC lifecycle](https://developers.cloudflare.com/workers/runtime-apis/rpc/lifecycle/), [DO lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) and [native Container API](https://developers.cloudflare.com/containers/api/durable-object-container/). RPC session failure/new connectivity is not ownership or external settlement. Native destruction confirms physical shutdown; it does not cancel the awaiting Platform Worker or undo Git/R2/PostgreSQL effects. Receiver continuation tracking is our implementation, not an upstream cancellation guarantee.

Deterministic client tests separately inject heartbeat false/rejection, held admission, committed response loss and obsolete success. Workerd tests prove durable admissions across revocation/eviction, non-reused epochs and exact owned publication receipts. The native suite pauses A after its generation check, safely admits B, evicts both Durable Objects, then refuses A's write/command/ensure/install/semantic-start/hold/release/stop/destroy continuations while preserving B's bytes, process and generation. A real native process blocked on a guest-file barrier proves replacement stays fenced until execution settles. The real PostgreSQL race proves source/snapshot pairing, staged reconciliation, newer current-pointer isolation and recognition of a committed finalization response loss without duplicate mutation. Task 195's native unsaved-source conflict journey remains intact.

The held publication race uses a deterministic provider port; exact remote-SHA Git receipt tests use the narrow native I/O fixture. These are not real GitHub/R2 or deployed cloud race proof. No public fault-injection endpoint, Test1 reset, deployment, namespace retirement or production-data change was performed. Tasks 194 and 193 remain open; Task 198 follows.

### Verification

- Focused Git/client tests: 37 passed.
- Full rebuilt-image native suite: 24 passed across six files (208.63 seconds), including native stale-caller and PostgreSQL races, complete starter/D1 export/import/restart and source-preserving conflicts.
- Full PostgreSQL integration suite after admission fixture migration: 135 passed across 18 files.
- AX: 13/13 scenarios passed, all conflicts recovered and zero unsafe retries.
- First repository check found old narrow test fixtures missing the new admission/current-generation methods. Updated their owned boundaries; assertions and operation timeouts were preserved. Final repository gate and final recovery-continuation rerun are recorded below when complete.

Final review removed the redundant caller-side recycle-state clearing transaction: only identity-matched recipient completion may clear that fence. The focused native rerun passed all four tests (22.53 seconds). Receiver tests additionally refuse admission before compute wake and retain unknown publication hidden inside shell execution. A fake-clock deadline test proves local rejection does not settle the underlying continuation.

Final full default `corepack pnpm check` after command classification: passed, 956 tests, typechecks/generated bindings, control-panel build, live starter D1, conventions, architecture, lint, docs, config and Sandbox parity. Final AX rerun: 13/13 passed. The native rerun overlapping that check passed 23/24; the starter D1 test failed at the first install with `exec() cannot be called on a container that is not running` after writing source. No assertions, deadlines or inactivity configuration were changed. This does not establish a fencing defect or historical root cause; Task 200 retains parallel-reliability proof. An unchanged final aggregate rerun follows.


Final aggregate native run: 23/24 passed (229.95 seconds). The starter D1 journey passed; the semantic-role test failed during its unchanged dependency-install step, before role startup, with bounded unknown execution and exit -1. No assertion, deadline, concurrency policy or runtime bound was changed. The unchanged semantic test then passed in isolation (28.91 seconds; one selected test, twelve intentionally unselected tests), including workspace TypeScript, role startup, semantic results and restart. The first aggregate run's 24/24 pass remains recorded above; the latest aggregate result is not represented as all green. These variable native failures remain evidence for Task 200, not proof of their root cause.

Task 197 is complete: the ownership/admission invariant, adversarial native/durable regressions, healthy and conflict paths, full default repository check and AX passed. Task 198 is next. Task 194, Task 200's aggregate reliability gate and Task 193 cloud cutover remain open. Final docs/lint and `git diff --check` passed; no commit or deployment was created.
