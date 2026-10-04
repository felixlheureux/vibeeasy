# Discussion — Cold Hydration Performance: DirectoryBackup vs Container Snapshots

**Status:** DISCUSSION / deferred performance work — **not an execution task and not on the current persistence migration critical path**.

## Context

Cold Project hydration has been noticeably slow. The likely expensive phase is dependency materialization, especially node_modules, but this must be measured rather than assumed.

Current source durability intentionally excludes runtime-derived dependency/build state. The source backup policy uses:

```text
gitignore: true

exclude:
  node_modules/
  .wrangler/
  .vite/
  .cache/
  dist/
  .data/
  .pnpm-store/
  .turbo/
```

So a physical cold start currently behaves approximately like:

```text
new Sandbox
→ restore /workspace/project from DirectoryBackup
   ├── source
   ├── manifests/lockfile
   └── .git
→ node_modules absent
→ pnpm install
→ restore D1
→ start dev server
→ semantic/runtime readiness
```

## Current optimization already present

The Sandbox image pre-fetches the canonical starter dependency graph into an image-owned pnpm store:

```dockerfile
RUN cd /tmp/starter \
  && corepack pnpm fetch --store-dir /pnpm/store
```

Cold hydration installs with:

```bash
pnpm install \
  --prefer-offline \
  --frozen-lockfile \
  --store-dir /pnpm/store
```

This means the canonical starter dependency set should normally be materialized from the local image store rather than downloaded from the public registry. Dependencies added later by an agent may not be present in that baked store and can require network fetches on a fresh physical Sandbox.

The runtime already records `dependency_install_ms`. Use that measurement before concluding dependency downloads are the dominant cost.

## Why node_modules should remain outside DirectoryBackup

Cloudflare DirectoryBackup can persist arbitrary directory contents, including dependency trees, unless excluded. VibeEasy intentionally excludes node_modules.

The durable source artifact should stay:

```text
source code
+ manifests / lockfiles
+ local .git history
```

not:

```text
source
+ generated build state
+ package-manager layout
+ platform-specific native dependencies
```

Persisting node_modules in every source checkpoint would have several costs:

- larger traversal/compression/upload work on every durable checkpoint;
- more files/bytes even when dependencies did not change;
- coupling to Node, pnpm layout, OS/glibc, CPU architecture and native npm modules;
- weaker portability across Sandbox image/toolchain upgrades;
- mixing derived runtime state into the authoritative durability boundary.

The authoritative development state should remain:

```text
PostgreSQL current checkpoint metadata
+ DirectoryBackup source artifact
+ R2 D1 snapshot
```

Dependencies remain reconstructable from the lockfile plus runtime image/cache.

## Better future optimization: Container snapshots as an L1 cache

Cloudflare Container/Sandbox snapshots are a better conceptual fit for accelerating cold resumes because they can retain writable filesystem state such as source, .git, node_modules and other derived runtime state.

Recommended separation:

```text
DURABILITY / SOURCE OF TRUTH

PostgreSQL
→ current checkpoint metadata/pointer

DirectoryBackup + R2
→ durable Project source + .git

existing D1 snapshot service + R2
→ durable generated-application DB state


PERFORMANCE CACHE

Container snapshot
→ complete writable filesystem acceleration
→ may include node_modules and other derived state
→ never authoritative
```

## Proposed startup hierarchy

### Fast path

If a valid snapshot exists and is compatible with the required runtime/image generation:

```text
compatible snapshot
→ restore/resume snapshot
→ validate Project/checkpoint identity
→ validate source identity
→ reconcile dev + semantic roles
→ ready
```

Ideally no dependency installation is required.

### Durable fallback

If the snapshot is missing, expired, invalid, incompatible, or tied to a different image/runtime generation:

```text
fresh Sandbox image
→ DirectoryBackup restore
→ D1 restore
→ pnpm install --prefer-offline from /pnpm/store
→ fetch only dependency content absent from the store
→ start runtime
```

Snapshot loss must never cause source/data loss.

## Snapshot/image coupling is acceptable for a cache

Snapshots may be tied to exact provider/runtime image compatibility. That makes them unsuitable as durable Project source but acceptable as a performance cache:

```text
new image deployed
→ old snapshot unusable
→ fall back to DirectoryBackup + D1
→ rebuild dependencies
→ optionally create a new snapshot
```

Durability and image upgrades therefore remain independent.

## Do not implement snapshots during the current persistence migration

Finish the authoritative path first:

```text
217
→ 218
→ 219
→ 221
→ 226
→ 220
→ close 214
→ 193 final acceptance
```

Adding snapshots before the R2/PostgreSQL durability path is proven would make failures ambiguous: source restore, snapshot restore, snapshot freshness, image mismatch, dependency install, D1 recovery and runtime startup would all become competing explanations.

The durability path should be boring and correct before adding an acceleration layer.

## Measure before optimizing

Collect cold-start phase timings first. At minimum:

```text
container_start_ms
source_restore_ms
dependency_install_ms
development_db_restore_ms
dev_server_ready_ms
semantic_ready_ms
total_prepare_ms
```

Where useful also distinguish:

- pnpm store hit versus public-network fetch;
- dependency/lockfile changes;
- fresh physical compute versus already-running compute;
- source backup size;
- D1 snapshot size;
- provider startup/admission time.

Do not infer the dominant phase from a final timeout or total elapsed time.

## Questions to answer before creating an implementation task

1. What percentage of total cold hydration is actually dependency installation?
2. Does pnpm perform public network fetches during the slow cases?
3. If yes, are those agent-added dependencies absent from /pnpm/store, package lifecycle behavior, or something else?
4. How expensive is node_modules materialization when the pnpm store is a complete hit?
5. How much time is source restore versus D1 restore versus dev readiness versus semantic readiness?
6. What exact snapshot compatibility/lifetime guarantees does the pinned Cloudflare runtime provide at implementation time?
7. Can snapshot validity be tied to immutable runtime/image + authoritative checkpoint identity without creating another mutable source of truth?

## Snapshot identity if adopted later

A future snapshot cache should be tied to enough immutable state to reject stale resumes, conceptually including:

```text
Project internal ID
authoritative checkpoint/source-backup ID
expected Git SHA
D1 checkpoint/snapshot identity when relevant
Sandbox image/runtime identity
snapshot provider identity
creation timestamp / expiry
```

Never let a snapshot silently outrank a newer PostgreSQL current pointer.

## Invalid snapshot behavior

A cache failure should degrade cleanly:

```text
snapshot unavailable/invalid
→ ignore/discard cache
→ authoritative DirectoryBackup + R2 D1 recovery
```

It must not become a second source of truth, silently restore stale source, change the current checkpoint, or lose D1 state.

## Possible snapshot creation points

Candidates for later research include:

- after successful cold hydration + dependency install;
- after successful checkpoint/source+D1 convergence;
- before intentional inactivity shutdown.

Do not snapshot automatically on every edit/checkpoint without measuring the cost; that could simply move cold-start work into normal operation.

## Current recommendation

Keep the current durability boundary:

```text
DirectoryBackup
→ source + .git
→ node_modules/generated caches excluded

D1 snapshot
→ application DB

PostgreSQL
→ authoritative current pointer
```

Finish and prove it. Then measure cold hydration.

If `dependency_install_ms` is clearly the dominant cost, investigate:

```text
Container snapshot
→ opportunistic L1 workspace cache

DirectoryBackup + D1 + PostgreSQL
→ authoritative L2 recovery
```

This is preferable to adding node_modules to DirectoryBackup.

## References to re-check before implementation

- https://developers.cloudflare.com/sandbox/reference/directory-backups/
- https://developers.cloudflare.com/sandbox/files/back-up-a-directory-to-r2/
- https://developers.cloudflare.com/sandbox/concepts/lifetime/
- https://developers.cloudflare.com/containers/guides/snapshots/
- https://developers.cloudflare.com/sandbox/files/

Current repository owners relevant to measurement/design:

- `apps/platform/Dockerfile`
- `apps/platform/src/sandbox/source-backups.ts`
- `apps/platform/src/sandbox/workspace.ts`
- `apps/platform/src/sandbox/project-sandbox.ts`
- `tasks/216-directorybackup-source-runtime.md`
- `docs/testing.md`

**This file is a discussion, not authorization to implement snapshots.**
