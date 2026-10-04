# Task 215 — DirectoryBackup Source Persistence Foundation

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** closed [222](222-sandbox-runtime-simplification.md)

## Task-size gate — must pass before implementation

One outcome:

```text
establish Cloudflare DirectoryBackup as the single source-backup provider boundary,
with durable VibeEasy metadata and lost-RPC reconciliation,
without yet changing workspace.checkpoint or cold hydration
```

Verify before coding:

```text
[ ] one provider/storage boundary
[ ] no Project creation migration
[ ] no checkpoint orchestration migration
[ ] no cold restore caller migration
[ ] <=3 implementation milestones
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

- [ ] DirectoryBackupGateway and binding are configured through canonical owners;
- [ ] ProjectSandbox owns DirectoryBackup construction/intercept;
- [ ] completed backup records survive RPC-loss reconciliation;
- [ ] source-backup DB metadata can reconstruct an exact record;
- [ ] provider integrity fields are validated;
- [ ] no custom archive/multipart/R2 source implementation exists;
- [ ] no R2 credential enters the container;
- [ ] incomplete multipart lifecycle behavior is explicitly verified;
- [ ] focused and full deterministic checks pass.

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
