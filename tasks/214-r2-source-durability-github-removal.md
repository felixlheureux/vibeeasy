# Task 214 — R2-Native Project Source Durability and GitHub Backend Removal

**Type:** Parent Plan / Blocking Persistence Migration — execute children, not this file.  
**Priority:** P0 — persistence migration; completed before Task 193 final acceptance.
**Status:** Complete — 2026-10-04; child execution and final development proof are recorded in Task 220.
**Working branch:** `main`.  
**Predecessor:** Tasks 211/212/213, foundation Task 215 and capture/restore Task 216 are complete and remain closed. Task 217 is closed by operator acceptance with validation limitations recorded; Tasks 218–219 are complete with PostgreSQL-only creation, offline immutable template bootstrap and internal DirectoryBackup hydration; Task 221 is complete with GitHub provider/config/packages removed; Tasks 227, 226 and 220 are complete. Task 193 is next for acceptance only. Runtime-plumbing simplification is deferred discussion and is not a prerequisite for this parent.

## Goal

Make VibeEasy Projects fully creatable, checkpointable, recoverable and editable with GitHub completely unavailable by using Cloudflare `DirectoryBackup` for durable Project source in R2, keeping Git only inside the Sandbox for agent/developer ergonomics, and removing all GitHub backend/config/schema dependencies.

## Final architecture — locked

```text
PostgreSQL
└── Project
    └── current development checkpoint
        ├── source_backup_id ─────────────┐
        └── db_snapshot_id ───────────┐   │
                                      │   │
R2                                    │   │
├── development-source/v1/<uuid>.tar.zst ◀┘
└── development-db/v1/.../*.sql ◀─────────┘

Sandbox
└── /workspace/project
    └── local .git repository
        ├── status/diff/log/blame/restore for agents
        └── NO required remote

Cloudflare DirectoryBackup
→ source archive/transfer/integrity/atomic restore implementation

GitHub
→ absent from backend for now
```

Authoritative responsibilities:

```text
PostgreSQL
→ mutable Project/checkpoint metadata and current pointer

DirectoryBackup + R2
→ immutable source backup object + provider integrity record

local Git in Sandbox
→ working-tree/history tool and source revision identity

existing D1 snapshot service + R2
→ immutable development database artifact

GitHub
→ no runtime dependency
```

A successful `workspace.checkpoint` must perform no GitHub API call, fetch or push. A cold `workspace.ensure` must require no GitHub. A new Project must provision no GitHub repository.

## Why this architecture

VibeEasy currently depends on GitHub smart HTTP to publish source and verify remote SHA before checkpoint finalization. That puts a third-party Git host on the durability and recovery critical path.

Cloudflare Sandbox 1.0 now provides the source persistence primitive we actually need:

```text
DirectoryBackup.backup()
→ one R2 object
→ serializable DirectoryBackupRecord
→ size + SHA-256 + format
→ no container R2 credentials

DirectoryBackup.restore(record)
→ verifies size + SHA-256
→ extracts beside target
→ atomically renames into place
→ failure before verified replacement leaves target unchanged
```

This removes the need to build custom source archives, multipart R2 upload, source checksum protocols, Git-bundle transfer or atomic directory replacement.

Official references to re-check before implementation:

```text
https://developers.cloudflare.com/sandbox/reference/directory-backups/
https://developers.cloudflare.com/sandbox/files/back-up-a-directory-to-r2/
https://developers.cloudflare.com/r2/buckets/object-lifecycles/
https://developers.cloudflare.com/sandbox/reference/files/
```

## Source backup v1 — locked decisions

Use Cloudflare `DirectoryBackup` directly.

Do not build Git bundles, tar/zip helpers, R2 multipart code or a Git server.

DirectoryBackup record fields are provider integrity metadata:

```text
id
dir
size
sha256
format = tar+zstd/1
optional name
```

VibeEasy stores enough of that record durably to reconstruct an exact restore request.

Separate identities:

```text
checkpoint UUID
→ product durability identity

source backup internal ID
→ VibeEasy-owned source artifact identity

DirectoryBackup record UUID/SHA-256
→ provider object/integrity identity

Git commit SHA
→ local source-history identity
```

Git commit SHA is not the checkpoint identity because DB-only state changes may produce a new checkpoint with unchanged source revision.

## Source consistency — locked decisions

DirectoryBackup does not detect concurrent changes while reading the directory.

Therefore a VibeEasy checkpoint must:

```text
hold Project mutation lease
quiesce controlled Project writers
prepare/commit local Git state
verify exact HEAD + clean worktree
run DirectoryBackup.backup(/workspace/project)
verify exact HEAD + clean worktree again
only then accept the backup for checkpoint pairing
```

If source changed during backup, the backup is not eligible for finalization.

Use `gitignore: true` plus explicit generated-cache exclusions so source backup semantics do not start persisting ignored secrets/caches that the previous Git publication path omitted. Do not exclude `.git`.

## Restore — locked decisions

DirectoryBackup restore is the cold source reconstruction mechanism.

Before restore:

```text
container running
/workspace parent exists
/workspace/project absent
no dev/semantic process using target
exact DirectoryBackupRecord loaded from durable metadata
```

After restore:

```text
verify local Git repository exists
verify expected HEAD
verify expected branch/local source identity
verify clean worktree
then install/start runtime
```

Do not restore over an active/dirty workspace.

Critical local-dev constraint:

```text
/workspace/project must NOT be created in the Docker image layer
```

Cloudflare documents that `restore()` under `wrangler dev` cannot replace an image-layer directory and fails with EXDEV. The image may create/use `/workspace`; Project root must be runtime-created/restored.

## Gateway/security — locked decisions

DirectoryBackup traffic goes through `DirectoryBackupGateway`.

Requirements:

```text
- re-export DirectoryBackupGateway from the Worker main module
- never route public HTTP to it
- container receives no R2 credentials
- gateway grants access only to the active operation's object
- call DirectoryBackup.intercept() on running-container setup/reinitialization
- if interceptAllOutboundHttp exists/is added, backup intercept is installed first
```

## Lost response / reconciliation — locked decisions

`DirectoryBackup` keeps no backup list.

If backup completes and the RPC response is lost, VibeEasy must not blindly create a second backup.

Required pattern:

```text
caller chooses operation ID
→ ProjectSandbox performs backup
→ completed DirectoryBackupRecord is stored durably under that operation ID
  before RPC return
→ caller may inspect the exact record after lost response
→ application metadata converges from the recovered record
```

A DO restart during an in-progress multipart backup can leave an incomplete upload but no completed record. This is not checkpoint success. R2 incomplete multipart lifecycle owns eventual cleanup; verify/configure it through infrastructure rather than custom bucket scanning.

## Starter template — locked decision

GitHub is not the template source.

For a Project with no ready checkpoint:

```text
selected immutable VibeEasy template version
→ materialize exact version into runtime-owned staging
→ initialize local Git branch
→ deterministic initial commit
→ verify clean worktree
→ atomic promote to /workspace/project
```

For Projects created after the clean development cutover, no-checkpoint bootstrap must resolve the exact immutable template version selected at creation. A recorded checkpoint that is missing/corrupt must fail closed rather than silently rebuilding from a template. Pre-cutover development Projects are disposable and do not require compatibility reconstruction.

## Development cutover safety

The product is still development-only. The user explicitly authorized a clean break: pre-cutover development Project/source/checkpoint/runtime data, including Test1's live Project data, may be deleted instead of migrated. Historical incident/task evidence remains documentation; it is not a data-retention requirement.

Cutover sequence:

```text
1. establish DirectoryBackup provider/metadata seam
2. establish capture/atomic restore runtime
3. switch checkpoints to DirectoryBackup source + existing D1 snapshot
4. stop creating GitHub repositories for new Projects
5. make internal backup/template hydration the only normal source path
6. remove GitHub backend/config/dependencies after normal source paths are internal
7. audit the full PostgreSQL schema across every domain, remove all no-owner pre-release residue and replace Drizzle history with one fresh baseline
8. freeze development writes and clean disposable Project-owned external artifacts
9. fully reset the entire Neon development database and apply only that baseline
10. create fresh identity/workspace/Projects and prove R2-only cold source+D1 recovery with GitHub source access unavailable
11. run Task-193 acceptance against the architecture that remains
```

Do not build a legacy GitHub importer, salvage path, migration state machine or dual source-of-truth. Task 226 owns the whole-schema cleanup/migration squash; Task 220 owns the full Neon development reset and fresh recovery proof.

## Execution plan

1. [215 — DirectoryBackup source persistence foundation](215-directorybackup-source-persistence.md)
2. [216 — DirectoryBackup Project capture and atomic restore runtime](216-directorybackup-source-runtime.md)
3. [217 — DirectoryBackup source + D1 checkpoint protocol](217-r2-native-checkpoint-protocol.md)
4. [218 — GitHub-free template bootstrap and Project creation](218-github-free-project-bootstrap.md)
5. [219 — Internal R2 source hydration cutover](219-r2-source-hydration-migration.md)
6. [221 — Remove GitHub backend, configuration and dependencies](221-remove-github-backend.md)
7. [227 — Remove legacy GitHub starter publication tooling](227-remove-github-starter-publication.md)
8. [226 — Canonical PostgreSQL schema and single migration baseline](226-canonical-postgres-schema-migration-baseline.md)
9. [220 — Reset Neon development database and prove R2-only cutover](220-development-r2-source-cutover.md)
10. Close this parent, then resume Task 193.

Required queue:

```text
213
→ 215 → 216 → 217 → 218 → 219 → 221 → 227 → 226 → 220
→ close 214
→ Task 193 final recovery acceptance
→ 208 → 209 → 210 → close 207 → 187
```

## Final-state invariants

At parent close:

- [x] Project creation performs no GitHub provider call.
- [x] Platform runtime has no GitHub App secret/IDs/organization config.
- [x] No checkpoint or cold hydration operation uses GitHub.
- [x] Local workspace remains a real Git repository for agents.
- [x] Local Git has no required remote.
- [x] Source durability is a stored/validated `DirectoryBackupRecord` backed by R2.
- [x] Source backup includes `.git` and excludes ignored/generated state per explicit policy.
- [x] D1 snapshot remains the existing verified immutable R2 artifact.
- [x] PostgreSQL current checkpoint is the only mutable durable pointer pairing source backup + DB snapshot.
- [x] Pre-cutover development Project-domain state is clean-reset; no legacy import/fallback compatibility path exists.
- [x] GitHub provider code, Octokit dependencies and GitHub cloud-test config/fixtures are removed.
- [x] The legacy GitHub starter publication path is gone: no sync script/command/CI/config, and the operator-reported deleted `vibeeasy/starter` returned 404 in Task 227 (404 alone does not establish provider ownership/deletion).
- [x] PostgreSQL schema contains only currently owned product state across all domains, not merely GitHub cleanup.
- [x] Drizzle migration history is rebased to one clean baseline.
- [x] Neon development is fully reset and recreated from that baseline before final acceptance.
- [x] No custom Git-bundle/archive/R2 source upload implementation exists.
- [x] Task 220 proves DirectoryBackup source + R2 D1 physical recovery with GitHub absent; Task 193 can now perform remaining final acceptance on that architecture.

## Explicit non-goals

Do not build:

```text
Git smart HTTP server
R2 mutable Git refs
Git bundles for persistence
custom tar/zstd source archiver
custom source multipart uploader
GitHub import/export/sync
customer BYO Git provider
production rollout
```

GitHub integration can return later only as a separate interoperability/export feature with no checkpoint authority.

## Closure / Task 193 handoff — 2026-10-04

All child tasks are complete or closed with their recorded operator-acceptance limits. [Task 220](220-development-r2-source-cutover.md) reset local and Neon development to the single baseline, removed deployed GitHub credentials, recreated the requested personal accounts, and passed fresh hosted consumers, two lifecycle journeys, Git recovery and three same-Project physical source+D1 replacements with owned cleanup. PostgreSQL, DirectoryBackup/R2 and local Git have their intended authority. Production and dispatch were untouched.

The last invariant above is a handoff requirement, consistent with this plan’s explicit sequence of closing 214 before executing 193; it does not claim Task 193 is complete. Its remaining semantic/public/inactivity acceptance stays queued. Historical native identity intermittence and legacy repository ownership uncertainty remain documented in Task 220; passing fresh runs are not root-cause proof.
