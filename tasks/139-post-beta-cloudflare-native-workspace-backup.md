# Task 139 — Post-Beta Cloudflare-Native Workspace Backup

**Priority:** P2 — explicitly post-beta unless cold-start measurements reprioritize it

## Task-size gate / role

This is a **post-beta optimization task**, not a release gate.

Its purpose is to reintroduce workspace backup using Cloudflare's documented native model only after the Git+pnpm beta lifecycle is stable and measured cold-start latency justifies optimization.

Do not start this task merely to add an R2 bucket.

## Goal

Add one optional Project workspace accelerator:

```text
successful verified checkpoint
→ createBackup({ dir: PROJECT_DIR, excludes: ["node_modules/.vite"] })
→ persist serialized backup handle + checkpoint SHA

later cold physical Sandbox
→ eligible exact-SHA backup exists?
   yes → restoreBackup() DIRECTLY to PROJECT_DIR
         → validate minimally
         → use writable COW tree in place
   no  → ordinary Git + pnpm rebuild
```

Backup remains disposable acceleration. GitHub remains durable source truth.

## Provider research basis — re-check when implementation begins

Pinned dependency at this plan's creation:

```text
@cloudflare/sandbox = 0.13.0-next.751.1
```

The dependency may be different by the time this post-beta task begins. Re-run research against the exact pinned package and current official docs.

Official sources to inspect:

```text
https://developers.cloudflare.com/sandbox/guides/backup-restore/
https://developers.cloudflare.com/sandbox/concepts/backup-restore/
https://developers.cloudflare.com/sandbox/api/backups/
https://developers.cloudflare.com/sandbox/concepts/sandboxes/
https://developers.cloudflare.com/sandbox/configuration/dockerfile/
https://developers.cloudflare.com/changelog/post/2026-02-23-sandbox-backup-restore-api/
```

Verified as of September 28, 2026:

```text
- Cloudflare explicitly recommends backup/restore to avoid repeating expensive
  project setup such as clone/install after Sandbox sleep/restart.
- createBackup returns a serializable DirectoryBackup handle intended to be stored
  in durable application state.
- restoreBackup restores the directory to the requested path.
- production restore uses a FUSE copy-on-write overlay:
    backup archive = read-only lower layer
    runtime writes = writable upper layer
- the restored directory is intended to be USED DIRECTLY; it is not source material
  for a second recursive copy.
- production mounts are physical-container-local and need restore again after the
  container sleeps/restarts.
- local Wrangler behavior differs: local restore uses unsquashfs rather than the
  production FUSE overlay.
- Cloudflare documents node_modules/.vite as an EXDEV-sensitive cache and recommends
  excluding/deleting it.
- bucket mounts are suitable for a separate persisted path (for example /data), not
  as the primary project workspace filesystem.
```

Before coding, record:

```text
Pinned @cloudflare/sandbox version:
Matching Sandbox image/runtime version:
Official docs/source checked:
Current createBackup signature:
Current restoreBackup signature:
Current production COW semantics:
Known provider issues materially affecting realistic workspace sizes:
```

## Deliberately smaller architecture

### No prepared template snapshots

New Projects continue to use:

```text
GitHub template generation
→ Project Git repository
→ clone/hydrate
→ pnpm install
```

First boot happens once and does not warrant its own snapshot publication system.

### One Project accelerator only

Persist the latest eligible backup for one Project exact checkpoint.

Small conceptual metadata:

```text
ProjectWorkspaceBackup {
  projectId
  sourceSha
  backupHandle // serialized DirectoryBackup/provider-safe representation
  createdAt
}
```

Add a compatibility field only if a concrete runtime-format change requires it. Do not recreate a generic compatibility framework in advance.

### Minimal eligibility

A backup is eligible when:

```text
backup belongs to Project
AND sourceSha == durable current vibeeasy/dev SHA
```

Do not add dependency fingerprints unless measurements/bugs prove an exact-SHA backup can still be unsafe without one.

The backup is created from a known-good prepared working tree immediately after the checkpoint SHA was pushed and verified.

## Checkpoint behavior

Canonical durable operation stays:

```text
commit
→ push vibeeasy/dev
→ verify remote SHA
→ checkpoint SUCCESS
```

Only afterward, best effort:

```text
createBackup(PROJECT_DIR)
→ persist candidate
```

Backup/provider/database failure after the verified push must not turn the successful checkpoint into a failure.

Do not hold a PostgreSQL transaction across createBackup/R2/provider work.

Unknown backup-creation outcome may leave an orphan provider object; it must not cause duplicate Git commits or source loss.

## Restore behavior

On a genuinely cold Project workspace:

```text
1. establish/configure scoped Git provider access;
2. resolve durable current vibeeasy/dev SHA;
3. find latest backup matching exactly that SHA;
4. if none: ordinary Git+pnpm path;
5. restoreBackup(..., dir: PROJECT_DIR);
6. validate the smallest correctness set;
7. remove node_modules/.vite if present;
8. use restored Project tree directly;
9. start dev server.
```

Minimal validation should normally be:

```text
git rev-parse HEAD == expected source SHA
git branch --show-current == vibeeasy/dev
origin == expected Project repository
working tree clean
package.json / lockfile / node_modules exist when expected
```

Do not rehash/copy the entire filesystem unless real evidence shows these checks are insufficient.

## Restore failure model

Before restore/mount:

```text
missing backup metadata
invalid serialized handle
expired/not-found backup
remote SHA mismatch
```

→ ordinary Git+pnpm rebuild in the same clean generation.

After restore has successfully mounted state, if post-restore validation fails:

```text
DO NOT rm -rf a live provider mount
DO NOT recursive-copy to staging merely for fallback
```

Research the current officially supported provider lifecycle at implementation time. Preferred recovery, if still supported/documented by the pinned SDK/runtime:

```text
discard/destroy the physical Sandbox generation
→ reacquire the same logical Project Sandbox
→ retry exactly once with backup disabled / Git-only
```

If Cloudflare has introduced a documented unmount/discard primitive by then, prefer it over destroy/recreate.

Do not implement manual `fusermount`, mount namespace commands, or undocumented FUSE internals from application code.

## Explicitly prohibited Task-121 patterns

Do not reintroduce:

```text
template snapshot publication service
project_template_publications
workspaceBootstrapClaimedAt
TEMPLATE_BOOTSTRAP_DIR
PROJECT_SNAPSHOT_BOOTSTRAP_DIR
restore → cp -a → PROJECT_DIR
one image per template/Project
Project working directory mounted directly from an R2 bucket
manual squashfuse/fuse-overlayfs orchestration in application code
large snapshot corruption/fault matrix before ordinary happy-path evidence
cold-start optimization as a beta release gate
p50/p95 gate before correctness is stable
```

## Measurement gate before implementation

Before implementing Task 139, collect actual beta cold-start evidence from the ordinary Git lifecycle.

Minimum evidence:

```text
at least 20 real cold Project starts
container-ready median/p95
Git hydration median/p95
pnpm install median/p95
dev-server readiness median/p95
total ensure median/p95
```

State why the latency materially harms user experience.

If the measured problem is primarily container boot or dev-server startup rather than Git/install, do **not** implement workspace backup. Create the task that owns the measured bottleneck instead.

## Acceptance strategy if reprioritized

### Deterministic

Prove:

```text
checkpoint success does not depend on backup success
only exact durable source SHA is eligible
missing/expired backup chooses Git path
public API contains no provider backup handle
```

### Focused real-cloud provider proof

One happy path:

```text
Project ready
→ checkpoint
→ backup created
→ destroy physical compute
→ next ensure restores directly to PROJECT_DIR
→ exact HEAD/source correct
→ working tree writable
→ dev server ready
```

One failure path only initially:

```text
force backup unavailable before mount
→ Git fallback
→ ready
```

Do not begin with a dozen corruption cases.

### Performance

Only after the two correctness cases are green:

```text
10–20 direct restore samples
10–20 ordinary Git rebuild samples
```

Report phase p50/p95 and decide whether the feature is worth keeping.

If restore is not materially better, delete/defer the optimization rather than making it more elaborate.

## Config/infrastructure

The beta infrastructure does not provision a workspace-backup bucket. This task must provision any required bucket and lifecycle policy before enabling backups.

If Task 139 is actually implemented:

```text
- reintroduce bucket-scoped credentials through CONFIG_CONTRACT;
- bind only the Platform Worker that needs backup restore;
- keep canonical VibeEasy credential names and isolate Cloudflare SDK aliases at
  the provider adapter boundary if the SDK still requires generic names;
- use least privilege to the dedicated bucket;
- keep R2 lifecycle consistent with backup handle TTL/retention decisions.
```

Do not make backup configuration mandatory before the feature is actually enabled.

## Completion criteria

Task 139 is complete only if:

- [ ] measured cold-start data justified implementing it;
- [ ] current Cloudflare docs + pinned SDK behavior were re-researched;
- [ ] verified checkpoint remains independent of backup success;
- [ ] exact-SHA Project backup is the only accelerator;
- [ ] restore is directly to `PROJECT_DIR` and COW tree is used in place;
- [ ] Git rebuild remains the complete correctness fallback;
- [ ] no Task-121 template/staging/copy architecture was reintroduced;
- [ ] focused real-cloud restore + fallback passes;
- [ ] measured restore materially improves the bottleneck it was created to solve.

## Completion report

Report exactly:

```text
Why beta measurements justified this task:
Pinned Cloudflare research:
Implemented backup model:
Checkpoint independence proof:
Restore correctness proof:
Fallback proof:
Performance comparison:
Provider/config changes:
Task-121 patterns explicitly not reintroduced:
Decision: keep / remove / iterate in separate task
```
