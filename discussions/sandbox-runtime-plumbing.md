# Discussion — Sandbox runtime plumbing after Sandbox 1.0

**Status:** DISCUSSION / deferred technical debt — **not an execution task and not on the Sandbox 1.0 migration critical path**.

## Decision

Keep the current proven low-level runtime plumbing for now.

Adopt the first-party simplification that is clearly stronger and lower-risk: Cloudflare `DirectoryBackup` for durable Project source persistence.

Do **not** rewrite the working foreground/process-supervision path merely to reduce custom code. Revisit it only when a replacement can prove the same or stronger completion, descendant-settlement, certainty, confinement and bounded-resource guarantees.

The active migration queue is therefore:

```text
211 ✅
212 ✅
213 ✅

214 parent
→ 215
→ 216
→ 217
→ 218
→ 219
→ 220
→ 221
→ close 214

→ 193 final acceptance

→ 208
→ 209
→ 210
→ close 207
→ 187
```

Tasks 222–225 were removed from `tasks/`. Their analysis is preserved here so the idea is not lost and does not accidentally become a blocking implementation commitment.

## Why the runtime looks heavy

The native Sandbox implementation still contains custom machinery around:

- foreground command supervision;
- descendant/process-group settlement;
- timeout and cancellation ownership;
- bounded stdout/stderr capture and drain;
- certainty classification when a command may have outlived the observable parent;
- managed dev/semantic process roles;
- descriptor-pinned filesystem confinement;
- bounded directory production;
- preview WebSocket bridging.

That is more custom systems code than we would ideally want in an application backend. It is reasonable to keep looking for first-party Cloudflare/Linux primitives that can delete code without deleting guarantees.

The important rule is that **line-count reduction is not itself a correctness improvement**.

## What was researched

The investigation compared the current implementation and native regressions with the Sandbox 1.0 / Containers execution APIs and standard Linux mechanisms, especially:

- `Container.exec()` and its `exitCode`;
- manual stdout/stderr stream draining;
- `process.output()`;
- GNU `timeout`, including TERM/KILL and process-group behavior;
- `setsid` and detached descendants;
- Tini as PID 1 / zombie reaper;
- Cloudflare Files primitives;
- first-party `DirectoryBackup` for R2-backed directory persistence.

Relevant official material:

- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developers.cloudflare.com/sandbox/files/back-up-a-directory-to-r2/
- https://developers.cloudflare.com/sandbox/reference/files/
- https://developers.cloudflare.com/containers/guides/execute-commands/
- https://developers.cloudflare.com/sandbox/commands/run-a-server-in-the-background/
- https://developers.cloudflare.com/r2/buckets/object-lifecycles/
- https://www.gnu.org/software/coreutils/manual/html_node/timeout-invocation.html

## Clear simplification win: DirectoryBackup

Project-source durability should move away from GitHub and custom archive/bundle ideas to Cloudflare `DirectoryBackup`.

The locked architecture is:

```text
PostgreSQL
→ authoritative Project/checkpoint metadata and current pointer

DirectoryBackup + R2
→ durable Project source backup

existing D1 snapshot service + R2
→ durable development DB snapshot

Sandbox
→ local Git repository for agent UX:
   git status/diff/log/blame/restore

GitHub
→ absent from backend for now
```

Why this is a good deletion of custom machinery:

- `DirectoryBackup.backup()` stores the directory in R2 and returns a serializable integrity record;
- the record includes ID/directory/size/SHA-256/format;
- the backup can include `.git`;
- the container receives no R2 credentials;
- `restore()` validates size/SHA-256, extracts beside the target and atomically renames into place;
- failure before replacement leaves the target unchanged;
- VibeEasy does not need to own tar/zstd, Git bundles, multipart source upload, restore extraction or atomic directory replacement.

VibeEasy still owns the product-level correctness around that provider primitive:

- quiesce Project writers before backup;
- verify Git HEAD and clean status before and after backup because backup is not a concurrent-filesystem snapshot;
- persist the completed `DirectoryBackupRecord` durably in ProjectSandbox DO storage before returning, keyed by a VibeEasy operation ID, so a lost RPC after completed backup can reconcile without a provider list API;
- treat incomplete multipart uploads as incomplete operations, not checkpoints, and let R2 lifecycle policy clean abandoned multipart state;
- keep `/workspace/project` out of the Docker image layer so local `wrangler dev` restore does not fail with cross-device `EXDEV`.

That is a strong simplification because the provider primitive directly owns the hard mechanism we otherwise would have to implement.

## Why foreground exec should not be rewritten now

A direct `Container.exec + GNU timeout` replacement is not currently equivalent to the existing completion contract.

The key distinction is:

```text
root process exited
≠
the execution is fully settled
```

Cloudflare documents that a native process's `exitCode` can resolve while child processes continue. It also documents that `process.output()` waits for processes that still hold inherited output streams.

GNU `timeout` is useful when **its own timeout fires**: it can send TERM and later KILL to the monitored process group. But when the monitored parent exits normally first, `timeout` returns that status; that alone does not prove all descendants are gone.

A descendant that calls `setsid` can leave the original process group entirely.

Therefore:

```text
Container.exec exitCode
→ root completion signal, not descendant-settlement proof

GNU timeout
→ timeout/intervention mechanism, not a universal completion oracle

process.output / inherited streams
→ useful settlement evidence, but escaped descendants and uncertainty still matter
```

## Existing regressions that must not be weakened

The concrete native regressions are in:

`apps/platform/tests/runtime/native/io.runtime.test.ts`

### 1. Same-group child survives parent exit and ignores SIGTERM

Observed contract:

```text
parent exits 0
child remains in the owned group
child keeps stdout open
child ignores SIGTERM

current supervisor
→ continues settlement after root exit
→ escalates within the original bound
→ result may be completed only after the owned group settles
```

A replacement that returns immediately from root `exitCode === 0` would falsely certify completion.

### 2. Detached setsid descendant retains inherited pipes

Observed contract:

```text
parent exits 0
descendant calls setsid
descendant escapes the owned process group
descendant retains inherited output pipe

required result
→ execution_outcome = unknown
```

The system must not claim completion simply because the root and original group are gone while observable descendant-held work/output remains outside the supervisor's kill authority.

These are not theoretical edge cases invented for cleanup work; they are already encoded native regression requirements.

## Custom code that should remain

Keep these proven mechanisms until a replacement demonstrates equal or stronger behavior:

- current process supervisor;
- Tini;
- `OperationDeadline`;
- descriptor/file-pin source confinement;
- producing-side bounded directory listing;
- preview WebSocket bridge;
- existing generation/fencing/certainty semantics around commands and managed roles.

Do not add a second process-management stack around them.

Specifically, do not add merely for simplification:

- Execa;
- tree-kill;
- pidtree;
- p-retry;
- p-timeout;
- PM2;
- supervisord;
- s6.

Those packages/tools may move code around, but none currently establishes the VibeEasy-specific certainty and descendant-settlement contract better than the tested implementation.

## Managed dev / semantic roles

Long-lived dev and semantic processes also contain custom ownership/restart logic.

There may eventually be an opportunity to reduce this with more direct native background-process primitives plus Linux identity information such as session/process-group ownership, boot identity and process start time.

Do not refactor this during the persistence migration. The current managed-role behavior has already been through the native gate and real-development convergence work in Tasks 211–213.

Any future cleanup must preserve:

- Project/generation ownership;
- stale-caller fencing;
- no duplicate healthy role after DO restart;
- restart of exited/failed roles on the next valid request;
- bounded shutdown;
- correct distinction between observation and mutation;
- no false readiness from a stale process record.

## File wrappers

Cloudflare Files should be preferred whenever it fully owns a generic filesystem mechanism.

However, VibeEasy-specific security/resource boundaries should stay local when the provider API does not replace them.

In particular, descriptor-pinned confinement and producing-side directory bounds are not cosmetic wrappers. They defend against path races, source-root escape and unbounded work.

A future cleanup can delete wrappers that only translate one provider call into another, but should retain the narrow policy/security layer around provider Files.

## When to revisit process supervision

Reopen this discussion only when at least one of these becomes true:

1. Cloudflare provides an execution primitive that explicitly guarantees descendant-tree settlement after root exit, including a documented answer for escaped sessions and inherited streams.
2. Native Sandbox exposes enough process/session identity and lifecycle state to prove the existing regressions with substantially less VibeEasy-owned code.
3. The current supervisor becomes a demonstrated reliability/maintenance problem, not merely aesthetically heavy.
4. A small foreground-only extraction can delete meaningful general-purpose machinery **without** changing the current native regression contract.

Before accepting a rewrite, run a pinned-runtime matrix covering at minimum:

```text
root exits with no descendants
same-group child survives root
same-group child ignores TERM and requires KILL
child survives without inherited output
detached setsid descendant retains inherited output
zombie-only descendants
natural nonzero root exit
late cancellation after root exit
output overflow while settlement continues
deadline exhaustion during settlement
```

Record independently:

- root exit timing;
- stdout EOF timing;
- stderr EOF timing;
- output-helper completion timing;
- group/descendant liveness;
- TERM/KILL intervention;
- final VibeEasy certainty classification.

The replacement is acceptable only if it makes the implementation smaller **and** the proof at least as strong.

## Non-goal for the current migration

The Sandbox 1.0 migration is not the time to optimize every piece of low-level runtime plumbing.

The immediate high-value path is:

```text
finish DirectoryBackup source durability
→ remove GitHub backend dependency
→ migrate retained development Projects safely
→ prove repeated physical source + D1 recovery
→ close Task 193
```

Do not block that path on a speculative process-supervision rewrite.
