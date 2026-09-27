# Task 126 — Existing-Project Workspace Snapshot Resume

**Priority:** P0

## Goal

Persist a prepared Project workspace snapshot only after a checkpoint is durably pushed and verified, then restore that exact-revision snapshot on later cold physical generations instead of recloning/reinstalling.

## Why now / dependency

Runs after Task 125. This task owns the different invariant for existing Projects: snapshot freshness must be tied to one exact durable `vibeeasy/dev` revision.

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/122–125 completion reports
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/git.ts
- ProjectCoordinator / workspace mutation serialization path
- repository/project DB schema
- Task 114 filesystem/source-mutation audit contract
```

## Current implementation / starting map

Current `workspace.checkpoint` commits local changes, fetches remote, prevents divergence, pushes, then re-fetches to verify remote durability. Cold workspace preparation later has no durable prepared snapshot metadata, so a new physical container clones and may reinstall dependencies.

## Locked decisions / invariants

```text
- GitHub `vibeeasy/dev` remains source truth.
- snapshot creation happens only after remote checkpoint SHA is verified durable.
- Project snapshot metadata stores exact source SHA, dependency fingerprint, runtime compatibility version, backup handle, and creation time.
- only a snapshot whose source SHA matches the current durable development SHA may be restored as the fast path.
- a newer checkpoint invalidates/obsoletes the prior current snapshot until a new snapshot is successfully published.
- snapshot creation failure does not fail an already successful Git checkpoint; it only loses the acceleration optimization.
- restore failure/mismatch falls back to Git hydrate + install.
- do not hold a DB transaction open across GitHub/Cloudflare network calls.
- concurrent checkpoint/snapshot operations preserve ProjectCoordinator serialization and cannot mark an older snapshot current after a newer checkpoint.
```

## Scope

Includes:

```text
- durable ProjectWorkspaceSnapshot metadata/model;
- snapshot creation after verified checkpoint;
- atomic/current pointer or equivalent ordering guard preventing stale snapshot promotion;
- exact-SHA validity check before restore;
- existing-project cold restore path;
- fallback to existing Git/install preparation;
- cleanup handoff metadata needed by later Task 106/maintenance without implementing broad retention cleanup here;
- focused race/failure tests.
```

### Expected to change

```text
- packages/db/src/schema/**
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/git.ts / checkpoint orchestration seam
- workspace coordinator/service path as required
- relevant tests
```

### Do not change

```text
- new-project template bootstrap
- template publication
- public checkpoint response unless required for truthful existing contract
- broad snapshot retention workflow
```

## State / race / retry model

```text
Authoritative source revision:
verified remote GitHub vibeeasy/dev SHA.

Snapshot publication:
1. checkpoint commits/pushes/verifies SHA N;
2. create backup for prepared workspace representing SHA N;
3. persist candidate metadata;
4. promote candidate current only if Project durable dev revision/current generation is still SHA N.

Race:
if checkpoint SHA N+1 completes before N snapshot promotion, N must not become current.

Backup failure:
checkpoint remains successful; record/emit acceleration failure and use Git fallback next time.
```

## Engineering proof obligations

```text
- successful checkpoint durability does not depend on backup provider availability;
- only exact-SHA snapshot can be used for resume;
- stale snapshot cannot overwrite/promote after newer checkpoint;
- restored workspace HEAD/source matches current durable SHA;
- valid snapshot avoids git clone + pnpm install on cold generation;
- missing/expired/corrupt/incompatible snapshot falls back and reaches ready;
- no DB transaction spans Cloudflare/GitHub calls.
```

## Implementation playbook

### Milestone 1 — Snapshot durable metadata + ordering invariant

Add exact-revision snapshot records/current-selection mechanism with atomic stale-promotion guard.

### Milestone 2 — Post-checkpoint snapshot publication

After remote SHA verification, create backup and conditionally promote it without changing checkpoint success semantics.

### Milestone 3 — Cold resume + fallback

Restore only exact current SHA/compatible runtime snapshot; otherwise use existing Git/install path.

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check:architecture
corepack pnpm check
```

Provider-backed performance proof belongs to Task 127.

## Acceptance criteria

- [x] checkpoint succeeds independently of snapshot provider availability;
- [x] snapshot metadata is tied to exact verified remote SHA;
- [x] stale/concurrent snapshot publication cannot become current after a newer checkpoint;
- [x] valid existing-project snapshot restores without clone/install;
- [x] exact-SHA/runtime mismatch falls back safely;
- [x] restored Project source/HEAD matches durable GitHub truth;
- [x] focused + full deterministic validation is green.

## Non-goals

```text
- No historical snapshot browser.
- No generalized retention cleanup.
- No automatic source rollback from snapshots.
- No D1/data snapshot behavior; Tasks 84–87 own development DB state.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

Completion (September 27, 2026): Added revision-keyed Project snapshot metadata with a unique Project/SHA constraint and creation timestamp. `HeadlessIdeService` keeps Git checkpoint, backup creation, and metadata publication under one Project lease; backup/DB publication failures leave the verified Git checkpoint successful. Repeated checkpoints of the same SHA refresh the candidate. There is no mutable current snapshot pointer: cold restore compares a candidate's SHA with GitHub's current `vibeeasy/dev` ref before mounting, and verifies restored HEAD, branch, origin, clean source, installed dependencies, and fingerprint afterward. A stale, missing, corrupt, or incompatible candidate falls back to Git hydration and install. This remote equality guard also rejects an older candidate published after a newer checkpoint.

Research: Rechecked the pinned `@cloudflare/sandbox@0.13.0-next.751.1` line against Cloudflare's current [backup API](https://developers.cloudflare.com/sandbox/api/backups/) and [directory backup behavior](https://developers.cloudflare.com/sandbox/concepts/backup-restore/). The documented backup is a point-in-time R2 artifact; production restore uses a copy-on-write overlay, and generated Vite caches must be excluded. The backup remains an acceleration cache and requires Task 127 real-cloud proof.

Tests: `corepack pnpm --filter @vibeeasy/db test`, platform workspace unit tests, PostgreSQL Testcontainers integration suite, and `corepack pnpm check` passed. The full gate initially encountered an unrelated timing-sensitive OAuth test and then an AX fixture missing the new query method; the fixture was updated, and the final full gate passed. Task 127 owns real Cloudflare cold-generation, R2, overlay, and performance acceptance. Docs impact: `docs/architecture.md` and `docs/testing.md` updated. No public checkpoint result changed. No snapshot retention workflow was added; Task 106 owns cleanup.
