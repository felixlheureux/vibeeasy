# Task 136 — Beta Git Workspace Runtime Simplification

**Priority:** P0

## Task-size gate

This is one executable task with one dominant outcome:

> Remove workspace snapshot selection/create/restore from the live beta runtime and restore one deterministic cold path: Git hydrate → dependency install → dev server.

This task owns the **runtime behavior only**. Task 137 owns dead snapshot publication/config/schema removal. Task 138 owns real-cloud acceptance.

## Goal

After this task, ordinary workspace operations must not depend on template snapshots, Project snapshots, R2 backup handles, FUSE restore, snapshot compatibility versions, or snapshot-specific recovery.

Cold workspace truth is:

```text
Project repository + vibeeasy/dev branch
→ /workspace/project
→ pnpm install when needed
→ dev server
```

Warm physical-generation behavior through the existing prepared marker remains allowed.

## Why now / dependency

Task 121 became a beta blocker even though workspace snapshot acceleration is not required for product correctness. The current runtime now queries snapshot metadata, injects backup handles into `WorkspaceSource`, attempts restore branches, and creates snapshots after checkpoint.

This task removes those live paths before any deeper cleanup so the beta runtime becomes boring immediately.

Run before Task 137.

## Required context

Read:

```text
- tasks/135-beta-workspace-persistence-simplification.md
- docs/code-architecture.md
- docs/configuration.md
- docs/testing.md
- apps/platform/src/ide/service.ts
- apps/platform/src/ide/runtime.ts
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/ide-runtime.ts
- apps/platform/src/sandbox/git.ts
```

Historical semantic reference only:

```text
336681527f86a447672e93e8aeda82de16476978
```

Do not checkout entire historical files. Preserve newer unrelated config/types/telemetry changes.

Useful comparison:

```bash
git diff 336681527f86a447672e93e8aeda82de16476978..HEAD -- \
  apps/platform/src/ide/service.ts \
  apps/platform/src/ide/runtime.ts \
  apps/platform/src/sandbox/workspace.ts \
  apps/platform/src/sandbox/ide-runtime.ts \
  apps/platform/src/sandbox/git.ts
```

## Current implementation / starting map

### HeadlessIdeService currently mixes durable Project lookup with snapshot acceleration

`authorizedWorkspace()` currently:

```text
loads repository
→ atomically claims workspaceBootstrapClaimedAt
→ first call queries project_template_publications
→ later calls query project_workspace_snapshots
→ injects template_snapshot/project_snapshot into WorkspaceSource
```

This entire snapshot selection branch is removed.

Final `authorizedWorkspace()` should construct only:

```ts
const source: WorkspaceSource = {
  repository_full_name: repository.fullName,
  branch: repository.branch,
  repository_id: repository.providerRepositoryNumber,
};
```

### Checkpoint currently creates optional workspace snapshots

Current service behavior:

```text
runtime.checkpoint()
→ verified Git push
→ runtime.createCheckpointSnapshot()
→ insert/update project_workspace_snapshots
```

Final beta behavior:

```text
runtime.checkpoint()
→ verified Git push
→ return checkpoint
```

A successful checkpoint must not perform a backup provider call.

### WorkspaceManager currently owns multiple bootstrap algorithms

Current code contains:

```text
restoreTemplate()
restoreProjectSnapshot()
bootstrap_path
TEMPLATE_BOOTSTRAP_DIR
snapshot fingerprint/revision validation
snapshot fallback cleanup
copy/promotion logic
Git fallback after restore failure
```

All snapshot branches are removed from beta runtime.

The final cold path should structurally match the simple pre-snapshot implementation:

```text
mkdir /workspace
→ check prepared marker
→ if not prepared:
     configureGitAccess()
     git.hydrateWorkspace()
→ if dependencies required and not prepared/current:
     pnpm install --prefer-offline --frozen-lockfile --store-dir /pnpm/store
→ write prepared marker
```

## Locked invariants

Keep:

```text
- GitHub vibeeasy/dev is durable source truth.
- PROJECT_DIR remains /workspace/project.
- existing outbound Git host/repository policy stays mandatory.
- Project lease/serialization remains unchanged.
- checkpoint still commits, pushes, and verifies the remote durable revision.
- operation deadlines and command timeouts remain canonical RuntimeConfig values.
- output bounds/unknown-outcome semantics stay unchanged.
- dependency install remains frozen-lockfile and uses /pnpm/store.
- prepared marker may optimize a still-running physical Sandbox.
- Task-123 template selection remains in Project creation/GitHub repository generation.
```

Remove:

```text
- snapshot handles from WorkspaceSource;
- bootstrap_path values used only to distinguish snapshot paths;
- template_restore_ms/project_snapshot_restore_ms;
- snapshot-specific telemetry events/fields;
- snapshot restore selection/recovery from WorkspaceManager;
- checkpoint snapshot creation from HeadlessIdeService/WorkspaceRuntime.
```

If a timing field is used elsewhere for non-snapshot behavior, keep the generic timing structure and remove only snapshot-specific members.

## Bad fixes explicitly prohibited

Do not:

```text
- leave snapshot logic behind a feature flag;
- catch snapshot errors and silently fall through while still querying/creating snapshots;
- retain template_snapshot/project_snapshot as optional WorkspaceSource fields "for later";
- replace Git hydration with a local container image/template filesystem;
- increase timeouts to make snapshot code less flaky;
- weaken Git remote verification during checkpoint;
- remove Task-123 template selection from projects.create;
- delete schema/migrations in this task;
- modify R2/OpenTofu/config ownership in this task;
- add a new persistence abstraction.
```

## Scope

Expected to change:

```text
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/*.test.ts affected by WorkspaceSource shape
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/workspace.test.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/ide-runtime tests if needed
apps/platform/src/observability.ts if snapshot-only event schema remains
```

May change:

```text
apps/platform/src/sandbox/git.ts
```

only to remove template-attach helpers that have no caller after snapshot runtime removal.

Do not change:

```text
packages/db schema/migrations
config/OpenTofu/R2 resources
projects.create template contract
GitHub template repository generation
Cloudflare Sandbox image/runtime
```

## Implementation playbook

### Milestone 1 — Make WorkspaceSource and application service snapshot-free

1. Remove `template_snapshot` and `project_snapshot` from `WorkspaceSource`.
2. Simplify `HeadlessIdeService.authorizedWorkspace()` to repository lookup only.
3. Remove `workspaceBootstrapClaimedAt` updates/queries from runtime behavior.
4. Remove project-template-publication/project-workspace-snapshot queries.
5. Remove checkpoint snapshot creation and snapshot metadata persistence.
6. Keep checkpoint telemetry around the Git checkpoint itself.
7. Update service tests so DB fixtures no longer need fake bootstrap-claim update chains.

Focused validation:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run \
  src/ide/bounded-reads.test.ts \
  src/ide/edit.test.ts
```

Add/adjust a service test proving:

```text
checkpoint success does not call a backup/snapshot runtime method
```

If the runtime interface no longer contains such a method, type-level removal is sufficient plus checkpoint tests.

### Milestone 2 — Collapse WorkspaceManager to Git + pnpm

1. Remove backup-store dependency from `WorkspaceManager` constructor.
2. Delete template/Project restore methods and snapshot imports/constants.
3. Delete snapshot-specific bootstrap-path branching and cleanup.
4. Preserve prepared-marker warm path.
5. Preserve Git access policy and ordinary hydrate.
6. Preserve dependency fingerprint only if still used to avoid unnecessary install inside the same physical generation. If it is now solely snapshot metadata, simplify it to the smallest warm-marker need.
7. Remove snapshot-specific timing fields.
8. Remove dead `GitManager.attachRestoredTemplate()` if no remaining caller.

The resulting `prepare()` should be easy to read top-to-bottom and have only:

```text
warm marker valid?
  yes → return warm
  no  → configure Git + hydrate

dependencies requested/current?
  no → pnpm install

write marker
```

Focused validation:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run \
  src/sandbox/workspace.test.ts
```

Required test cases:

```text
cold workspace hydrates Git once
cold dependency path runs pnpm install
warm prepared workspace avoids Git hydrate/install
invalid/stale prepared marker rehydrates/reinstalls as appropriate
checkpoint uses existing GitManager semantics
```

There must be **no** unit test named around template snapshot, Project snapshot, backup miss, backup corruption, FUSE restore, or git_fallback when this milestone is complete.

### Milestone 3 — Remove runtime composition/telemetry remnants

1. Remove backup store injection from ordinary `CloudflareWorkspaceRuntime` / `WorkspaceManager` composition.
2. Remove runtime methods exposed solely for `createCheckpointSnapshot`.
3. Remove snapshot-only telemetry timing fields/outcomes.
4. Ensure public REST/MCP results did not change.
5. Search for live-runtime snapshot symbols.

Run:

```bash
git grep -nE 'template_snapshot|project_snapshot|createCheckpointSnapshot|template_restore_ms|project_snapshot_restore_ms|git_fallback' -- \
  apps/platform/src
```

Expected after Task 136:

```text
no live runtime matches
```

References in historical task markdown are handled separately and do not count.

## Failure/recovery model after this task

Cold bootstrap failure becomes intentionally simple:

```text
Git clone/fetch failure
→ workspace operation fails with existing canonical runtime/provider error
→ retry later re-runs ordinary Git hydration

pnpm install failure
→ workspace operation fails
→ no durable source loss because source remains in GitHub

physical Sandbox loss
→ local filesystem disappears
→ next operation rehydrates from GitHub
```

There is no secondary snapshot source to reconcile.

## Verification ladder

```bash
# focused
corepack pnpm --filter @vibeeasy/platform test:unit

# runtime
corepack pnpm --filter @vibeeasy/platform test:runtime

# integration if service/schema mocks changed
corepack pnpm --filter @vibeeasy/platform test:integration

# architecture + deterministic repo
corepack pnpm check:architecture
corepack pnpm check
```

Do not run the old workspace cold-start cloud suite as acceptance for this task. Task 138 replaces it.

## Acceptance criteria

- [ ] `WorkspaceSource` contains repository identity/branch only; no snapshot handles;
- [ ] `HeadlessIdeService.authorizedWorkspace()` performs no snapshot claim/query;
- [ ] checkpoint performs no workspace backup creation or snapshot DB write;
- [ ] `WorkspaceManager.prepare()` has one cold Git hydration path plus warm prepared-marker path;
- [ ] template/Project restore code is not reachable from ordinary workspace runtime;
- [ ] snapshot-specific timings/outcomes are removed from live telemetry/types;
- [ ] Task-123 template selection/repository generation remains unchanged;
- [ ] focused runtime/service tests prove cold, warm, dependency install and checkpoint behavior;
- [ ] `corepack pnpm check` is green.

## Completion report

Report exactly:

```text
Implemented:
Historical baseline semantics reused:
Live snapshot code removed:
Warm-path behavior retained:
Task-123 behavior retained:
Focused tests:
Full deterministic gate:
Remaining snapshot-only code intentionally left for Task 137:
Deviations:
```
