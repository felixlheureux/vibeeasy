# Task 215 — DirectoryBackup Source Persistence Foundation

**Priority:** P0  
**Status:** Complete — internal provider foundation, PostgreSQL metadata, native/RPC failure proof and full deterministic gate passed. Task 216 is next. No deployment or shared database migration performed.
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** completed [213](213-development-process-lifecycle-convergence.md). Runtime simplification is deferred discussion, not a prerequisite.

## Task-size gate — must pass before implementation

One outcome:

```text
establish Cloudflare DirectoryBackup as the single source-backup provider boundary,
with durable VibeEasy metadata and lost-RPC reconciliation,
without yet changing workspace.checkpoint or cold hydration
```

Verify before coding:

```text
[x] one provider/storage boundary
[x] no Project creation migration
[x] no checkpoint orchestration migration
[x] no cold restore caller migration
[x] <=3 implementation milestones
```

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

```text
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/index.ts
apps/platform/src/env.ts
apps/platform/scripts/wrangler-config.ts
apps/platform/wrangler.jsonc
apps/platform/Dockerfile
apps/platform/src/development-db-snapshots/**
packages/db/src/schema/development-db-snapshots.ts
packages/db/src/schema/development-checkpoints.ts
```

Current R2 durability is custom only for D1 snapshots.

This task adds a separate first-party source-backup capability using `DirectoryBackup`.

## B. Known-good repository/provider patterns

Reuse:

```text
ProjectSandbox as the only direct @cloudflare/sandbox owner
typed R2 bindings through generated/configured Worker env
PostgreSQL durable metadata pattern from development DB snapshots
ProjectCoordinator durable-effect reconciliation pattern
typed safe errors/telemetry
```

Do not create a generic blob/object-storage framework.

## C. State, race and retry model

DirectoryBackup guarantees relevant here:

```text
backup()
→ returns DirectoryBackupRecord only after completed backup object exists

restore(record)
→ verifies record size + SHA-256
→ extracts beside target
→ atomic rename replacement
→ failure before verified replacement leaves target unchanged

backup/restore in one container
→ serialized by the SDK

DO restart during backup
→ call result lost
→ helper exits
→ incomplete multipart upload may remain until R2 lifecycle abort

DO/RPC response loss after backup completed
→ VibeEasy must be able to inspect the exact completed backup record
→ do not create a second source backup blindly
```

VibeEasy needs a narrow reconciliation record because the SDK itself keeps no backup list.

Required mechanism:

```text
checkpoint/source-backup operation ID supplied by caller
→ ProjectSandbox runs DirectoryBackup.backup
→ ProjectSandbox durably stores completed DirectoryBackupRecord under that operation ID
   before returning it over RPC
→ retry/inspection may read that exact record
→ application metadata can converge after RPC loss
```

The exact durable temporary record owner may be ProjectSandbox DO storage or another already-authoritative per-Project durable seam. Do not invent global infrastructure.

## D. Trust/data boundary

Project backup contains customer source and `.git`.

Rules:

```text
- never log source/archive bytes or filenames
- DirectoryBackupRecord fields may be stored internally
- R2 object keys remain provider-internal
- container receives no R2 credentials
- DirectoryBackupGateway must never be exposed as a public HTTP route
```

## E. External guarantees — recheck before coding

Official sources:

```text
https://developers.cloudflare.com/sandbox/reference/directory-backups/
https://developers.cloudflare.com/sandbox/files/back-up-a-directory-to-r2/
https://developers.cloudflare.com/r2/buckets/object-lifecycles/
```

Record current pinned `@cloudflare/sandbox` version and verify:

```text
DirectoryBackup constructor API
DirectoryBackupGateway export requirement
backup/restore record schema
backup consistency warning
restore atomic replacement behavior
intercept() ordering
multipart orphan behavior
default/custom R2 incomplete-upload lifecycle
local wrangler EXDEV restriction
```

## F. Configuration and constant ownership

Use a typed R2 binding and one versioned prefix, conceptually:

```text
binding: DEVELOPMENT_SOURCE_BACKUPS
prefix: development-source/v1/
```

It may point to the existing snapshots bucket if that is the cleanest infrastructure choice; binding semantics must remain explicit.

No R2 access key/secret is introduced.

Source backup retention/size is product policy, not an ad-hoc literal. DirectoryBackup's provider maximum is not VibeEasy's user quota.

## G. Applicable rules

```text
provider SDK ownership
→ only Sandbox adapter/DO directly constructs DirectoryBackup

durable metadata
→ PostgreSQL/DO state, no provider calls inside DB transactions

deployment/config
→ generated Wrangler config + typed env; no raw process.env

errors
→ map SandboxBackupError/SandboxFileError safely; preserve private causes
```

---

## Goal

Introduce a durable, reconcilable DirectoryBackup source-backup provider seam and metadata model without changing checkpoint/hydration behavior yet.

## Locked decisions / invariants

```text
- DirectoryBackup is the source archive/transfer implementation
- no custom tar/zip/git-bundle/R2 multipart implementation
- backup includes .git
- backup uses gitignore semantics and explicit generated-cache exclusions
- container never receives R2 credentials
- SDK backup record is stored as durable internal metadata
- SHA-256/size/format from DirectoryBackupRecord are authoritative provider integrity metadata
- PostgreSQL current checkpoint remains the future mutable pointer
- no public backup ID/R2 key
```

## Source backup metadata

Create a canonical DB model representing at least:

```text
internal id
project_id
provider backup UUID
dir
size
sha256
format
git_commit_sha
status/ready timestamp if needed by final checkpoint protocol
created_at
```

Do not store a redundant object key when it is deterministically derived by provider binding/prefix unless reconciliation/cleanup requires it.

The application must be able to reconstruct an exact validated `DirectoryBackupRecord` for restore.

## Scope

### Expected to change

```text
packages/db/src/schema/development-source-backups.ts
packages/db/src/schema/index.ts
new Drizzle migration
ProjectSandbox DirectoryBackup composition
apps/platform/src/index.ts export DirectoryBackupGateway
typed Worker env/config/R2 binding
focused provider/DB/runtime tests
```

### May change

```text
OpenTofu/R2 lifecycle configuration if source prefix needs explicit incomplete-upload policy
docs/configuration.md
docs/code-architecture.md
```

### Do not change

```text
workspace.checkpoint
normal workspace hydration
ProjectsService creation
GitHub client/config
D1 snapshot implementation
```

---

# Engineering proof obligations

Prove:

```text
backup completed
→ exact record durably inspectable

RPC lost after completed backup
→ exact record recovered; no blind second backup

backup aborted normally
→ no ready record

DO restart during multipart backup
→ no checkpoint false-success; orphan handled by documented lifecycle policy

record validation
→ malformed dir/size/hash/format rejected

gateway
→ container can reach only active backup object
→ no public HTTP route
→ no R2 credentials in container

intercept coexistence
→ DirectoryBackup intercept remains valid across DO restart/container reuse
→ no conflict with current/future outbound intercept policy
```

---

# Implementation playbook

## Milestone 1 — binding/gateway/provider composition

Add typed source-backup R2 binding.

Re-export `DirectoryBackupGateway` exactly as required by the SDK.

Construct `DirectoryBackup` inside ProjectSandbox using the native container and `ctx.exports.DirectoryBackupGateway`.

Call `intercept()` during running-container configuration so DO restart with live compute restores the backup route.

If a catch-all outbound intercept exists or is later introduced, DirectoryBackup intercept must be installed first per official docs.

### Gate

Provider construction/intercept tests green before metadata work.

## Milestone 2 — durable completed-record reconciliation

Implement operation-ID keyed backup invocation/inspection.

A completed backup record must be written durably before the RPC returns.

Add canonical PostgreSQL source-backup metadata/service shape needed by Task 217.

Do not yet call it from workspace.checkpoint.

### Gate

Failure injection proves lost return after completed backup can be inspected exactly.

## Milestone 3 — provider failure/lifecycle proof

Test real native/Workers behavior for:

```text
backup success
abort signal
bad binding
record validation
integrity/provider error classification
DO restart/reconciliation seam
```

Verify incomplete multipart lifecycle behavior for the target R2 bucket. R2 has a default seven-day abort policy; if product cleanup requires a stricter prefix-specific rule, manage it through the existing infrastructure owner instead of runtime cleanup hacks.

---

# Failure / recovery cases

```text
backup transfer fails before complete
abort while backup runs
DO restarts during multipart upload
backup completes then RPC response lost
durable temp record write fails
Postgres metadata write fails after record exists
record malformed/corrupt
gateway intercept unavailable
```

No case may advance a Project checkpoint pointer in this task.

# Tests

Focused DB/provider/Worker/native tests, then:

```bash
corepack pnpm check:architecture
corepack pnpm check
```

A skipped real DirectoryBackup integration is not a pass for provider mechanics.

# Documentation impact

Document the provider seam and R2 binding only. Do not claim checkpoints use it until Task 217.

# Acceptance criteria

- [x] DirectoryBackupGateway and binding are configured through canonical owners;
- [x] ProjectSandbox owns DirectoryBackup construction/intercept;
- [x] completed backup records survive RPC-loss reconciliation;
- [x] source-backup DB metadata can reconstruct an exact record;
- [x] provider integrity fields are validated;
- [x] no custom archive/multipart/R2 source implementation exists;
- [x] no R2 credential enters the container;
- [x] incomplete multipart lifecycle behavior is explicitly verified;
- [x] focused and full deterministic checks pass.

# Stop condition

Stop when DirectoryBackup exists as a proven internal capability. Do not integrate checkpoint/restore callers.

# Non-goals

```text
no checkpoint migration
no source restore caller
no GitHub removal
no retention GC for completed backups
```

# Completion report

Use the standard task template report and additionally record:

```text
Pinned Sandbox version:
DirectoryBackup record fields:
R2 binding/prefix:
Intercept ordering:
Lost-RPC reconciliation:
Incomplete multipart lifecycle:
Provider errors exercised:
```

## Completion evidence — 2026-10-04

**Implemented:** ProjectSandbox constructs the pinned DirectoryBackup lazily and installs its intercept during running-container setup and live-container DO reconstruction. The Worker exports the gateway through the Sandbox adapter. Generated local/types/deploy Wrangler configurations project `DEVELOPMENT_SOURCE_BACKUPS` to the existing snapshots bucket; generated Worker types include the binding. Capture and passive inspection use operation-keyed DO receipts. Migration `0009_classy_jocasta.sql` adds immutable Project-owned source-backup metadata, provider identity uniqueness, integrity checks and a future composite checkpoint-FK target. The metadata service converges on the caller's operation ID and reconstructs the exact validated provider record.

**Engineering evidence:** The authoritative path remains ProjectSandbox plus ProjectCoordinator admission, not another runtime/service. A DO storage transaction claims pending intent before provider access; a completed record is durably written before RPC return. Concurrent/repeated pending capture fails closed, ready capture returns the same record, and known provider failures cannot silently recapture under the same identity. Uncertain runtime/abort/storage outcomes retain durable coordinator fencing. PostgreSQL registration performs no provider call inside its transaction/query sequence and rejects changed records/revisions or cross-Project/provider reuse. Prefix, format, canonical UUID and safe-integer integrity rules are adapter/schema correctness invariants; no provider maximum is treated as a product quota. No custom archive, upload implementation, public backup selector, R2 credential, HTTP gateway route or checkpoint-pointer mutation was introduced.

**Research:** Checked the [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/), [R2 backup guide](https://developers.cloudflare.com/sandbox/files/back-up-a-directory-to-r2/), [R2 lifecycle reference](https://developers.cloudflare.com/r2/buckets/object-lifecycles/), [September 30 SDK release](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [DO state/abort reference](https://developers.cloudflare.com/durable-objects/api/state/). Inspected installed 1.0.0 gateway/protocol/record types and implementation, pinned Wrangler 4.136.2, generated types and the image's matching shim. Skills still describe the older stable/preview split; current official 1.0.0 docs and pinned source govern this task. SDK cancellation can return before helper cleanup, DO reset can leave multipart uploads, and intercept replacement during transfer is forbidden. These constraints drive pending receipts/fencing and setup-only intercept installation. Restore into an image-layer target under local Wrangler can fail with EXDEV; the image/root change remains Task 216.

**Tests:** Final `corepack pnpm check` passed, exit 0, 25/25 tasks, 1,053 tests in 129 files, 1m13.342s. It includes the new one-test malformed-record corpus, five DO-storage/gateway runtime tests and three PostgreSQL source-metadata tests. Separate architecture check passed (176 source files). Final explicit native command selected `source-backups.runtime.test.ts` and `project-sandbox.runtime.test.ts`: 9/9 passed in 26.18s with retry zero. Cleanup verified 19 owned Docker creations and zero residue. The native image was `sha256:b67f88d29c55a7a922f92cd13dd3023ad4996b22ee3c6eb596d6c739c97d6bc9`.

**Failure/recovery evidence:** Real DO storage proves concurrent duplicate capture rejection, exact record recovery after discarded RPC return/eviction, failed completed-record write remaining pending without another provider invocation, and no ready record for malformed/aborted/provider-failed capture. Native compute plus local R2 proves actual archive hash/size, `.git` inclusion, gitignore/cache exclusions, SDK extraction into an absent runtime target, repeated completed capture creating no second object, receipt survival after physical destruction, inactive gateway denial and absent R2 credential variables. Real multipart creation followed immediately by `state.abort()` proves DO interruption leaves pending intent and no completed object; this fault is injected at multipart initiation, not during an observed large-data transfer. A separate abort after real multipart creation produces no ready record. Actual corrupt-object restore raises `BACKUP_INTEGRITY` and leaves the original target unchanged. PostgreSQL proves schema constraints, ownership, immutable reconciliation and unchanged current checkpoint pointer.

**Provider/cloud/AX evidence:** Native provider mechanics executed, not skipped or replaced with mocks. Read-only `doppler run -p platform -c dev -- corepack pnpm --filter @vibeeasy/platform exec wrangler r2 bucket lifecycle list snapshots-dev` confirmed the enabled `Default Multipart Abort Rule`, all prefixes, seven days. No lifecycle mutation or seven-day expiry observation was performed. No deployed backup journey, cloud deployment, retained Project mutation, shared database migration or AX run: this task adds no public interface or caller integration.

**Docs impact:** Updated architecture, code architecture, configuration, local development, infrastructure and testing docs plus the infrastructure README to describe only the internal seam and binding. Checkpoint/hydration descriptions retain their current GitHub path.

**Deviations from task:** Corrected the stale removed-Task-222 prerequisite to completed Task 213, matching the active queue; removed the stale runtime-simplification sequence from parent 214. Re-exporting the gateway through the Sandbox adapter preserves the existing SDK ownership checker. PostgreSQL rows represent completed records only, so no redundant status/ready timestamp or deterministically derived object key is stored. Initial full runs exposed the migration-count assertion and one formatting issue; both were corrected. Early runtime tests exposed eager container construction for passive inspection; lazy construction corrected it. Native fault-fixture attempts exposed drain-only eviction and incorrect RPC `.bind` forwarding; immediate owned DO abort and direct RPC forwarding corrected those tests without weakening assertions. Existing repository lint warnings remain non-fatal.

**Follow-ups intentionally not done:** Source consistency/atomic restore runtime and image-layer EXDEV correction (216), checkpoint pairing (217), Project bootstrap/hydration, retained Project migration, GitHub removal, completed-backup retention/receipt GC and final cloud recovery acceptance.

```text
Pinned Sandbox version: 1.0.0; matching published/digest-pinned shim
DirectoryBackup record fields: id, dir, size, sha256, format; no name requested
R2 binding/prefix: DEVELOPMENT_SOURCE_BACKUPS / development-source/v1/
Intercept ordering: DirectoryBackup before Git intercept during running setup/reinitialization; no catch-all exists
Lost-RPC reconciliation: caller operation UUID -> pending intent -> durable exact completed record -> passive inspect -> immutable PostgreSQL registration
Incomplete multipart lifecycle: enabled development bucket default, all prefixes, abort after 7 days
Provider errors exercised: BACKUP_INTEGRITY, ENOENT, missing binding TypeError, pre-start/active abort; BACKUP_TRANSFER classification injected at the narrow receipt seam
```
