# Task 217 — DirectoryBackup Source + D1 Checkpoint Protocol

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [215](215-directorybackup-source-persistence.md), [216](216-directorybackup-source-runtime.md)

## Task-size gate — must pass before implementation

One application-service outcome:

```text
workspace.checkpoint finalizes one PostgreSQL checkpoint
pairing one verified DirectoryBackup source record
with one verified R2 D1 snapshot
without any GitHub publication
```

This task may evolve checkpoint schema/application orchestration, but must not own Project creation/template bootstrap or final GitHub cleanup.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

```text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/git.ts or its Task-216 local replacement
apps/platform/src/development-db-snapshots/service.ts
Task-215 source backup metadata/provider seam
Task-216 capture/restore runtime
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/projects.ts
tasks/86-checkpoint-source-db-coherence.md
tasks/156-development-checkpoint-durability-hardening.md
```

HeadlessIdeService remains the sole cross-resource checkpoint orchestrator.

## B. Known-good pattern

Reuse the existing staged checkpoint protocol:

```text
ProjectCoordinator lease
quiesce
prepare exact local source revision
capture durable source backup
capture durable DB snapshot
stage exact pair
verify pair
atomic PostgreSQL finalization
resume runtime
```

Replace the GitHub publication leg completely.

Do not introduce a generic saga/transaction engine.

## C. State, race and retry model

New successful invariant:

```text
current Project checkpoint
→ exact ready source_backup row
→ exact DirectoryBackupRecord
→ exact R2 source object
+
→ exact ready development_db_snapshot row
→ exact verified R2 SQL object
```

Only the PostgreSQL Project current-checkpoint pointer is mutable authority.

Required behavior:

```text
same source revision + changed DB
→ new checkpoint may reuse or create equivalent source backup according to chosen policy
→ checkpoint identity remains distinct

source backup succeeds, DB snapshot fails
→ source backup may remain unreferenced
→ current pointer unchanged

DB snapshot succeeds, source backup fails
→ DB artifact may remain unreferenced
→ current pointer unchanged

both durable, finalization response lost
→ inspect staged/current metadata and converge

runtime restart fails after finalization
→ checkpoint remains durable/current
→ workspace.ensure is recovery action
```

## D. Trust/data boundary

Backup records, hashes, provider backup UUIDs and R2 identities are internal.

Public `workspace.checkpoint` remains provider-neutral.

Never expose archive paths/source bodies/provider error dumps.

## E. External guarantees

Use the official DirectoryBackup guarantees established in Tasks 215–216:

```text
completed record returned only for completed backup
record carries size + SHA-256 + format
restore verifies exact object integrity
restore atomically replaces target
backup consistency requires quiesced writers
backup/restore do not retry automatically
```

No GitHub guarantee participates in checkpoint correctness.

## F. Configuration ownership

One absolute checkpoint deadline remains owned by existing RuntimeConfig operations policy.

DirectoryBackup accepts AbortSignal but sets no timeout itself. Derive its signal from the existing checkpoint deadline; do not add an unrelated backup timeout.

D1 snapshot limits remain current quota owners.

Source backup policy/retention comes from Tasks 215–216.

## G. Applicable rules

```text
application service owns cross-resource semantics
ProjectCoordinator lease remains held
no provider call inside PostgreSQL transaction
unknown durable outcome requires inspection, not replay
public checkpoint result remains provider-neutral
```

---

## Goal

Replace GitHub source publication in `workspace.checkpoint` with a verified DirectoryBackup source backup paired atomically with the verified R2 D1 snapshot.

## Current implementation / target map

Current:

```text
quiesce dev server
prepare local Git commit
D1 export + R2 snapshot
stage checkpoint(sourceSha,snapshotId)
GitHub fetch/push/fetch verify
finalize checkpoint
resume
```

Target:

```text
quiesce controlled source/DB writers
prepare local Git commit
verify HEAD + clean
DirectoryBackup source capture
verify HEAD + clean again
persist/reconcile source backup metadata
D1 export + verify R2 snapshot
stage checkpoint(sourceBackupId,dbSnapshotId)
verify exact source backup + DB snapshot
finalize current pointer
resume
```

No GitHub operation.

## Source consistency requirements

Because DirectoryBackup may capture mixed versions if files change during backup:

```text
checkpoint lease blocks VibeEasy source mutations
dev server must be quiesced for D1 coherence
any VibeEasy-controlled process that can mutate Project source must be stopped/quiesced
Git HEAD/status verified before backup
Git HEAD/status verified after backup
```

If post-backup validation differs, the source backup is not eligible for checkpoint finalization.

Do not falsely claim arbitrary user-started background daemons are impossible. If an uncontrolled process can still mutate source, either detect resulting dirty state or classify the checkpoint attempt uncertain/unavailable according to actual evidence.

## Schema transition

Existing checkpoint rows contain legacy `source_sha`.

Preferred migration:

```text
add nullable source_backup_id FK temporarily
new checkpoints MUST populate source_backup_id
legacy source_sha remains migration-only
Tasks 219–220 migrate retained Projects
Task 221 removes legacy source_sha and makes source_backup_id final/not-null
```

Git commit SHA remains on the source-backup metadata row for source-history verification.

Do not maintain two permanent restore authorities.

## Scope

### Expected to change

```text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
checkpoint composition
packages/db/src/schema/development-checkpoints.ts
new migration
checkpoint integration/native tests
```

### May change

```text
internal checkpoint/source types
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
```

### Do not change

```text
ProjectsService creation
template bootstrap
normal cold hydration selection
GitHub client/config/dependencies
legacy Project migration execution
```

---

# Engineering proof obligations

Prove:

```text
successful checkpoint
→ zero GitHub provider/network operations

source backup + DB snapshot exact pair
→ current only after both verified

source backup ready + DB failure
→ current unchanged

DB ready + source backup failure
→ current unchanged

source changes during backup
→ backup never becomes current checkpoint source

backup completed but RPC result lost
→ Task-215 operation record reconciles exact backup without blind second backup

stage/finalize response loss
→ exact inspection converges

concurrent/stale checkpoint attempt
→ sequence fence prevents older attempt replacing newer pointer

DB-only change
→ distinct checkpoint even if Git commit unchanged

restart failure after ready
→ durable pair remains current

DirectoryBackup provider error/abort
→ no false success
```

---

# Implementation playbook

## Milestone 1 — checkpoint schema/ledger transition

Add `source_backup_id` FK while retaining legacy `source_sha` temporarily.

Update ledger stage/inspect/finalize so new checkpoint rows identify:

```text
Project
source backup
DB snapshot
sequence
status
```

Validate both referenced artifacts belong to the same Project and are ready before finalization.

## Milestone 2 — application orchestration cutover

Replace remote publication with:

```text
runtime.prepare local Git checkpoint
source backup capture/reconcile
DB snapshot create/verify
ledger.stage
source backup verify
DB snapshot verify
ledger.finalize
runtime resume
```

Keep one absolute deadline.

If the backup provider returns only after completion but the RPC response is lost, inspect the durable operation record from Task 215 before deciding whether another backup is safe.

## Milestone 3 — failure/reconciliation proof

Inject:

```text
backup completed + RPC lost
backup transfer failure
source changed during backup
source ready then DB failure
DB ready then source failure
stage response loss
finalize response loss
restart failure
stale concurrent finalization
```

Prove current pointer truth after each.

---

# Cross-cutting implementation rules

```text
- no GitHub in checkpoint path
- no custom source archive/upload code
- no provider calls in DB transactions
- no source bodies/archives in telemetry
- previous ready checkpoint survives partial new attempt
- DirectoryBackup record fields are treated as provider integrity data, not user input
```

# Failure / recovery cases

Classify each as:

```text
safe retry
inspect/reconcile first
terminal unavailable
durable complete + runtime unavailable
```

Do not use generic retries.

# Tests

Focused unit/integration/native tests, then:

```bash
corepack pnpm check
corepack pnpm test:native
```

Add a regression that fails if `workspace.checkpoint` reaches GitHub provider/seam.

DirectoryBackup-specific provider proof must be real at the Worker/native test boundary; mocks alone are insufficient.

# Documentation impact

Update checkpoint durability docs to state:

```text
source = DirectoryBackup/R2
development DB = verified R2 snapshot
current pair = PostgreSQL
GitHub = no checkpoint authority
```

Mark legacy `source_sha` as temporary migration state until Task 221.

# Acceptance criteria

- [x] new checkpoint rows reference a ready source backup and ready DB snapshot;
- [x] successful checkpoint performs zero GitHub calls;
- [x] current pointer advances only after both artifacts verify;
- [x] source consistency is checked before/after DirectoryBackup;
- [x] completed-but-response-lost backup is reconciled without blind duplicate capture;
- [x] partial/unknown outcomes remain reconcilable;
- [x] stale attempt cannot replace newer checkpoint;
- [x] same source may pair with newer DB snapshot/checkpoint;
- [x] restart failure preserves durable checkpoint;
- [x] public result remains provider-neutral;
- [ ] focused/native/full deterministic tests pass — focused proofs and the full deterministic gate passed; final native aggregate completion is waived as a closure prerequisite by direct operator instruction. Earlier aggregate failures remain recorded below.

# Stop condition

Stop when all newly created checkpoints are DirectoryBackup + R2 D1 based. Do not migrate cold hydration or Project creation yet.

# Non-goals

```text
no legacy Project migration
no GitHub config/dependency removal
no completed-backup retention GC
no Project creation changes
```

# Completion report

Use the full task template report and include:

```text
Old checkpoint state machine:
New checkpoint state machine:
DirectoryBackup consistency proof:
Lost-RPC reconciliation:
Source/DB pair atomicity:
Legacy schema remaining:
```

## Implementation evidence — 2026-10-04

**Status:** Closed by direct operator acceptance on 2026-10-04: “ok close 217”. Implementation, focused native proof and the full deterministic gate are complete. The final native aggregate was still running at closure; it is not reported as a pass. Failure history and remaining uncertainty are preserved below. No Task 218 implementation or deployment was performed.

**Implemented:** `HeadlessIdeService.checkpoint` now prepares local source, captures an SDK DirectoryBackup, reconciles its operation receipt, registers immutable source metadata, verifies the actual R2 archive, creates/verifies the D1 SQL snapshot, stages the exact pair, re-verifies both artifacts and local source, and atomically finalizes the PostgreSQL current-checkpoint pointer. REST and MCP inject the same narrow source capability. New checkpoint rows use `source_backup_id` and leave legacy `source_sha` null. The migration retains legacy rows and adds a Project-scoped composite FK plus a source-identity check.

**Old checkpoint state machine:** Quiesce dev → local Git commit → D1/R2 snapshot → stage SHA/snapshot → GitHub publication and remote verification → finalize → resume.

**New checkpoint state machine:** Hold Project lease → quiesce controlled dev/semantic roles → local Git commit → DirectoryBackup capture/receipt inspection → immutable metadata registration/inspection → streamed archive size/SHA-256 verification → D1/R2 snapshot and verification → stage backup/snapshot pair → verify exact pair and clean local HEAD → fenced atomic finalization → resume dev.

**Engineering evidence:**

- Authoritative path remains REST/MCP → `HeadlessIdeService` → Project coordinator, checkpoint ledger and narrow source/snapshot capabilities → Sandbox SDK/R2/PostgreSQL. No transport-local orchestration or generic saga was added.
- PostgreSQL owns current-pair truth. Artifact creation occurs outside transactions; stage/finalize validate Project ownership and artifact readiness. The existing sequence fence prevents stale finalization. A new backup identity is created for each checkpoint, including unchanged source with a changed DB.
- The existing RuntimeConfig checkpoint deadline governs capture, streamed verification, D1 work and restart. R2 archive verification hashes a bounded stream without collecting the archive in Worker memory. SDK backup storage/retention and D1 quota owners remain unchanged.
- Public schemas and provider-neutral checkpoint results remain unchanged. Backup IDs, object keys, hashes and commit identity remain internal. Existing authorization runs before runtime/provider access; no source bodies or archive contents are added to telemetry.
- The publication seam is a throwing regression trap in checkpoint fixtures. No custom source archive/upload code, provider work inside DB transactions, second restore authority, or blind duplicate capture was introduced.

**DirectoryBackup consistency proof:** The Project lease excludes platform source mutations. Preparation stops dev and the controlled semantic process before the local commit; capture verifies clean HEAD before and after the SDK backup, and finalization verifies it again. Changed/unverifiable source is ineligible. Arbitrary customer background writers are not claimed impossible; observed dirty/change/unknown outcomes fail closed. Source object verification checks the actual SDK-owned R2 bytes, including same-size corruption.

**Lost-RPC reconciliation:** A platform-generated operation UUID identifies capture. Lost responses inspect the durable Sandbox capture receipt and reuse its exact completed record without starting a second capture. Failed receipts settle the effect and return unavailable; unresolved outcomes retain inspect-first fencing. Metadata registration, stage and finalization inspect exact durable rows after response loss. Restart failure after finalization reports durable checkpoint/runtime unavailable while preserving the current pair.

**Source/DB pair atomicity:** Neither artifact alone advances current. Stage and finalize require both artifacts for the same Project; finalization updates the ready checkpoint and Project pointer atomically under the existing sequence fence. Unreferenced completed artifacts after partial failure remain eligible for later retention work, not current source.

**Legacy schema remaining:** Nullable `source_sha` supports retained legacy rows only. New checkpoints populate `source_backup_id`; source-backup metadata retains Git SHA for local history checks. Legacy restore reconciliation cannot interpret new backup rows as GitHub SHA authority. Tasks 219–220 own hydration/migration; Task 221 owns final legacy schema removal.

**Research:** Checked the official [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/), [Sandbox 1.0 release notes](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/), installed `@cloudflare/sandbox` 1.0.0 types/source and Wrangler 4.136.2 configuration. Completed-record size/hash/format, caller-owned cancellation/deadline, non-retrying backup/restore and quiesced-writer requirements govern the protocol. Pinned code uses `<backup-id>.tar.zst` under the SDK storage prefix. The additional streamed verifier checks bytes rather than relying on existence/metadata alone. [Workers Node crypto documentation](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/) confirms the supported `createHash` used by the verifier. Local native observations are not treated as proof of hosted R2 availability. The skills' older stable/preview split was superseded by the pinned 1.0.0 implementation and current official documentation.

**Tests:** Focused checkpoint/hydration PostgreSQL tests passed (43); AX tests passed (14, including all 13 baseline scenarios). `corepack pnpm check` passed all 25 tasks, including migration/schema, app/runtime types, unit/integration/workerd tests, architecture, formatting and documentation checks. A separate `corepack pnpm docs:check` passed after the final prose updates. The standalone source-backup native suite passed all 13 tests with zero owned resource residue. Native aggregate outcomes are recorded below when validation finishes.

**Failure/recovery evidence:** Real PostgreSQL plus narrow runtime ports prove partial-source/DB failure preserves previous current; source mismatch, failed/unknown capture, lost capture/register/stage/finalize responses, stale finalization, DB-only change, absolute deadline and restart failure. Existing native capture/restore tests prove actual SDK archive integrity, source-change rejection and cancellation/receipt behavior. A new native PostgreSQL test exercises the production checkpoint orchestrator with actual DirectoryBackup, R2 SQL snapshot, local D1 and dev restart, without GitHub credentials. AX fixtures now save only upon checkpoint finalization and reject publication calls.

**Provider/cloud/AX evidence:** Native tests use the pinned image and actual SDK/container/R2/D1 runtime boundary; PostgreSQL tests use Testcontainers. No hosted cloud acceptance, provider mutation or deployment was performed. All 13 AX scenarios passed through the updated narrow source fixture.

**Docs impact:** Updated architecture, code architecture, configuration, agent interface and testing docs: DirectoryBackup/R2 source + verified R2 D1 snapshot + PostgreSQL current pair; legacy GitHub bootstrap/cold hydration/production remain explicitly transitional, outside checkpoint authority.

**Deviations from task:** Checkpoint preparation refuses a missing prepared marker instead of triggering legacy GitHub hydration. This is necessary to make every successful checkpoint GitHub-free while Task 219 still owns normal cold hydration. Normal ensure/read/write hydration selection and Project creation remain unchanged. No intermediate deployment is appropriate; the full parent migration must close before release acceptance.

**Follow-ups intentionally not done:** Project creation/template bootstrap (218), backup-based normal cold hydration (219), retained Project migration (220), final GitHub/config/schema cleanup (221), completed-backup GC and hosted acceptance. Existing native reliability history is preserved; test timeouts/assertions/retries are not weakened.

### Native gate investigation

- The first aggregate failed its foundation lane: 35 passed, 3 failed; cleanup verified 79 owned creations with zero residue. An existing process-recovery test exceeded the 30-second test clock, and two source cases returned unknown capture outcomes after their operation deadlines. This invocation overlapped deterministic checks; contention is a hypothesis, not an established cause.
- The standalone aggregate passed all 5 DB/fencing tests, including the new production-orchestrator DirectoryBackup/D1/PostgreSQL journey (98.4 seconds). That lane cleaned 12 owned creations with zero residue. Foundation passed 36/38 and failed two existing cases: interrupted atomic-write/errno proof exceeded the 30-second whole-test clock; lost completed restore response had `needsRecycle=true` instead of preserving the source without recycle. Foundation cleanup again verified 79 owned creations, zero residue. The preceding process-recovery timeout did not recur. The saved diagnostic log is `/tmp/task217-native-final.log` (local, not a committed artifact).
- Inspected pinned Files `writeFile`/`pumpSource`, ProjectSandbox receiver settlement, guarded native execution, coordinator effects and the native fixture. Rechecked official Files, DirectoryBackup and Cloudflare test APIs. Added phase diagnostics around the interrupted write and coordinator-state observations before/after capture, destruction, restore rejection and verification. Both cases passed in isolation with unchanged budgets (2 passed, 27 intentionally unselected; 6 owned creations, zero residue). That observation does not explain the aggregate failures.
- Corrected an independently demonstrated fixture defect: its `start()` enqueued then immediately errored, discarding queued bytes rather than proving an interruption after transfer. The stream now has zero prefetch, delivers one chunk on its first pull and errors on its second; the pinned SDK awaits the first stdin write before requesting that second read. The test asserts both reads and retains its exact source/errno assertions. This is stronger fault injection, not an attribution of the earlier timeout. Trace restoration now covers setup failures; unrelated dummy temporary-path cleanup was removed because it did not identify the helper-owned random temporary file.
- No timeout, retry, worker cap, product deadline or assertion was relaxed. The instrumented aggregate located the failing mechanism under normal lane scheduling, as recorded next. Testing docs now link the canonical timeout investigation policy and document native-specific phase, fault-injection and settlement evidence requirements.
- The instrumented aggregate passed all 5 DB tests and 37/38 foundation tests. Interrupted write failed at its intended injected point in 187ms, preserved old content, then completed replacement in 181ms; the full I/O file passed. Its earlier whole-test timeout remains historically unexplained, not claimed repaired by a budget change. The sole failure was lost-restore setup: coordinator recycle was false after capture, true immediately after physical destruction, and stayed true before/after restore. The injected restore rejection itself was correctly classified settled. Both lanes verified zero cleanup residue.
- Traced the active keepalive alarm through `ProjectSandbox.alarm → perform(refreshWork)` and the destruction receiver fence: admission during explicit destruction fails and intentionally sets recycle. A controlled native barrier around actual container destruction proved this with the real alarm/coordinator path, drained admitted effects and cold compute. The lost-restore fixture now releases its keepalive before destruction, asserts the setup remains recycle-free and retains the final strict no-recycle/source-integrity assertions. The controlled race and corrected restore case both passed (2 selected, 12 unselected; 6 owned creations, zero residue). No production fence is bypassed or cleared. Official alarm docs distinguish deleting a scheduled alarm from proof of in-flight effect settlement. This is a fixture ownership correction, not a change to restore or provider correctness.
- Final deterministic validation after these corrections passed all 25 tasks (`corepack pnpm check`, 1m6.476s). The final native aggregate (`/tmp/task217-native-verified.log`) passed all 5 DB/fencing tests, including actual checkpoint orchestration, and verified 12 owned creations with zero residue. Its foundation I/O file passed all 16 cases. The rest of that aggregate was still running when the operator explicitly instructed closure; no full-aggregate success is claimed. Closure does not establish a cause for the historical interrupted-write timeout or waive later parent migration/release acceptance.
