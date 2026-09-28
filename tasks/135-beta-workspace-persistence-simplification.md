# Task 135 — Beta Workspace Persistence Simplification — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**

## Decision

The Task-121 cold-start acceleration initiative is no longer a closed-beta release gate.

Closed beta returns to the simplest reliable workspace lifecycle:

```text
GitHub repository = durable source truth
Cloudflare Sandbox filesystem = ephemeral development compute

cold physical Sandbox
→ configure scoped Git access
→ hydrate /workspace/project from the Project's vibeeasy/dev branch
→ pnpm install --prefer-offline --frozen-lockfile --store-dir /pnpm/store
→ start/verify dev server
→ ready

checkpoint
→ commit
→ push vibeeasy/dev
→ verify remote SHA
→ done

container lost / sleeps / is replaced
→ repeat cold Git hydration
```

Workspace filesystem backup/restore is an **optional post-beta performance optimization**, not a correctness dependency.

## Why this change

The current `main` accumulated template prepared snapshots, Project checkpoint snapshots, R2 backup plumbing, snapshot compatibility/fingerprinting, restore/fallback branches, provider-specific FUSE acceptance, and performance benchmarking before closed beta required any of it.

Real-cloud acceptance became intermittent and the optimization began blocking unrelated product work. The beta product does not need snapshot acceleration to preserve user source: GitHub already owns durable Project source.

The objective is therefore not to repair every Task-121 edge case. The objective is to remove snapshot acceleration from the beta runtime and recover one boring, observable, testable workspace lifecycle.

## Research basis — September 28, 2026

Before changing any future backup implementation, re-check the current pinned `@cloudflare/sandbox` release and the official documentation below. The facts verified when this plan was authored are:

### Cloudflare's supported persistence model

Official sources:

```text
https://developers.cloudflare.com/sandbox/guides/backup-restore/
https://developers.cloudflare.com/sandbox/concepts/backup-restore/
https://developers.cloudflare.com/sandbox/api/backups/
https://developers.cloudflare.com/sandbox/concepts/sandboxes/
https://developers.cloudflare.com/sandbox/configuration/dockerfile/
https://developers.cloudflare.com/changelog/post/2026-02-23-sandbox-backup-restore-api/
```

Verified provider guidance:

```text
- Backup/restore is the intended mechanism when a project directory such as /workspace
  should come back after a Sandbox sleeps/restarts.
- DirectoryBackup is serializable and may be stored in durable application state.
- Production restore uses a FUSE copy-on-write overlay:
    backup = read-only lower layer
    later writes = writable upper layer
- The production overlay exists only for that physical container generation;
  after sleep/restart the application restores again from the stored handle.
- Local wrangler restore extracts with unsquashfs and does NOT prove production FUSE behavior.
- Vite's node_modules/.vite cache is a documented EXDEV risk and should be excluded or
  deleted after restore.
- Bucket mounts are recommended for a separate persistent path such as /data, not as a
  replacement working Project filesystem.
- The Sandbox package and container image must remain on the same release line/version.
```

This guidance supports a small provider-native backup feature later. It does **not** justify keeping the current Task-121 release gate.

## Historical implementation boundary

The last commit before snapshot restore entered the ordinary workspace runtime was:

```text
336681527f86a447672e93e8aeda82de16476978
```

The next commit, `2a6789f4875b09c4df599734f4968ce2fa28d5c2`, added template snapshot selection to `WorkspaceSource`, `HeadlessIdeService.authorizedWorkspace()`, and `WorkspaceManager.prepare()`.

Use `33668152...` only as a **semantic comparison reference** for the simple Git+pnpm lifecycle. Do not reset to it and do not blindly restore whole files from it; later unrelated config/tooling changes must survive.

Useful audit command:

```bash
git diff 336681527f86a447672e93e8aeda82de16476978..HEAD -- \
  apps/platform/src/ide \
  apps/platform/src/sandbox \
  apps/platform/src/http \
  packages/db \
  packages/config \
  apps/platform/scripts \
  scripts \
  tests/cloud
```

## What remains from the Task-121 era

### Keep — real product behavior

Task 123's template catalog/selection remains a closed-beta product capability:

```text
projects.create({ template?: "starter" })
→ resolve one immutable ProjectTemplateVersion
→ generate the Project's GitHub repository from that version's source repository
→ record the exact template version on the Project
```

This is independent of filesystem snapshots and remains useful when additional starter templates are added.

Keep:

```text
project_templates
project_template_versions
projects.template_version_id
optional public projects.create template key
GitHub repository generation from selected template source
immutable Project template selection
```

### Remove from beta runtime/product path

```text
workspaceBootstrapClaimedAt
WorkspaceSource.template_snapshot
WorkspaceSource.project_snapshot
project_template_publications
project_workspace_snapshots
internal template snapshot publication API/service/tooling
snapshot creation after checkpoint
snapshot restore during workspace preparation
snapshot compatibility/fingerprint selection used only for backup acceleration
snapshot-specific workspace telemetry/bootstrap_path branches
snapshot-specific cloud acceptance/fault injection
FUSE/runtime proof as a beta release prerequisite
R2 backup credentials as required Platform Worker beta secrets
BACKUP_BUCKET as an ordinary beta Platform Worker binding
```

### Provider resource handling

The existing workspace-backup R2 bucket may remain provisioned temporarily as an **inert post-beta resource** to avoid destructive infrastructure churn and to make Task 139 cheap to revisit.

The beta Platform Worker must not require or consume it.

Do not delete production/development R2 data as part of the runtime simplification. Existing lifecycle rules may age out experiment objects naturally. Physical bucket deletion is not required to prove beta correctness.

## Locked architecture after cleanup

```text
Persistent control plane
├── PostgreSQL
│   ├── Project ownership/lifecycle
│   └── Project template/version selection
│
├── GitHub
│   └── durable Project source, vibeeasy/dev
│
└── Cloudflare Sandbox
    ├── ephemeral /workspace/project
    ├── Git hydrate on a cold physical generation
    ├── dependency install on cold/relevant lockfile change
    └── dev server
```

GitHub is the only durable development-source truth required by beta.

The prepared marker inside one still-running physical Sandbox remains a cheap warm-generation optimization. It does not survive compute replacement and is not a durable persistence mechanism.

## Executable tasks

Run exactly:

```text
136 → 137 → 138
```

### Task 136 — Git workspace runtime simplification

Remove all snapshot selection/create/restore behavior from the live workspace path and restore one cold Git hydrate + pnpm install flow while preserving current auth, lease, timeout, output-bound, preview and Git checkpoint semantics.

### Task 137 — snapshot publication/config/schema cleanup

Delete dormant snapshot application/provider code, publication tooling, beta Worker backup secret/binding requirements and snapshot-only schema through a forward migration. Preserve Task-123 template selection.

### Task 138 — beta Git workspace cloud acceptance

Replace the cold-start optimization suite with one real-cloud lifecycle proof:

```text
create Project
→ ensure
→ edit
→ checkpoint/push
→ destroy physical Sandbox
→ ensure from Git
→ verify source + preview
```

No backup/R2/FUSE benchmark is part of beta acceptance.

## Post-beta task

Task 139 documents the deliberately smaller Cloudflare-native backup optimization. It is **not in the 136 → 137 → 138 beta sequence and must not block closed beta**.

Its starting principle is Cloudflare's own documented pattern:

```text
known-good /workspace/project
→ createBackup({ dir: PROJECT_DIR, excludes: ["node_modules/.vite"] })
→ persist serialized DirectoryBackup handle
→ later restoreBackup(handle) directly to PROJECT_DIR
→ use restored COW tree in place
```

No template prepared snapshots, staging-tree recursive promotion, per-template container image, bucket-mounted Project root, or transactional snapshot subsystem is assumed.

## Explicitly rejected cleanup strategies

Do not:

```text
- git reset/rebase main back to a historical commit;
- revert every commit after 66bdf439 or 2a6789f4 as a range;
- drop the Task-123 template catalog merely because it arrived during the same initiative;
- keep snapshot code behind an unused feature flag "for later";
- keep backup credentials mandatory in production "just in case";
- make the R2 bucket the Project working directory;
- rewrite already-applied historical migration files;
- weaken checkpoint Git verification;
- remove the warm prepared-marker path for a still-running container unless current code proves it is incorrect;
- add new cold-start optimizations while Tasks 136–138 are in progress.
```

The goal is fewer paths, not a disabled second architecture waiting to diverge.

## Beta completion condition

This parent is complete when:

```text
Task 136 complete
Task 137 complete
Task 138 complete
```

At that point:

```text
- `corepack pnpm check` is green;
- real-cloud cold workspace reconstruction works from GitHub after physical Sandbox destruction;
- checkpoint durability is proven through the remote vibeeasy/dev SHA;
- no runtime source/config/schema path requires workspace backup snapshots;
- Task 121 and its snapshot child tasks are absent from the active execution queue;
- Task 139 is clearly post-beta and non-blocking.
```

## Completion report

Report exactly:

```text
Implemented children:
Runtime architecture after cleanup:
Task-123 behavior explicitly retained:
Snapshot paths removed:
Provider resources intentionally left inert:
Deterministic validation:
Cloud acceptance evidence:
Closed-beta queue impact:
Post-beta follow-up:
```
