# Task 154 — Local D1 Runtime Coherence and Restart

**Priority:** P0 — required before Task 87

## Task-size gate — must pass before implementation

One outcome: make local D1 schema/config changes converge against a quiesced Project runtime and prove the newly started Vite/workerd instance observes the same migrated `env.DB` state.

```text
- Task-84 local D1 preparation/runtime seam only
- one restart/coherence model
- <=3 milestones
- no snapshot/restore implementation
```

## Goal

Prevent a running generated-application dev server from observing stale or partially changed local D1 state after migrations or runtime-binding config changes.

The authoritative sequence for a runtime-affecting local D1 change becomes:

```text
detect desired D1/runtime fingerprint change
→ quiesce canonical dev server if running
→ apply supported local migrations against canonical persist root
→ update prepared state
→ start a fresh dev server
→ verify the new application runtime sees the migrated DB through env.DB
→ ready
```

## Why now / dependency

Task 84 correctly established one explicit persistence root shared by Vite and platform-managed Wrangler commands:

```text
/workspace/.vibeeasy/d1
```

However, current `WorkspaceManager.prepare()` can apply migrations while the existing Vite/workerd dev server remains alive, then `ensure()` reuses that process.

That violates the intended invariant that migrations converge before starting/reusing the runtime that consumes them.

Current upstream Workers SDK reports also show that a running Vite D1 binding can observe stale schema even when the persisted local state itself is already updated. Task 87 must not build restore on top of a runtime that can reuse stale local binding state.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/84-local-d1-preview-runtime.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/TEMPLATE.md
docs/app-standard.md
docs/architecture.md
docs/testing.md
docs/external-dependency-research.md

apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/local-d1.ts
apps/platform/src/sandbox/processes.ts
templates/starter/vite.config.ts
templates/starter/wrangler.jsonc
tests/starter.runtime.test.ts
apps/platform/src/sandbox/local-d1.test.ts
```

## Upstream Cloudflare research — revalidate before implementation

Verify against the exact pinned toolchain and current Cloudflare docs/source:

```text
Wrangler 4.136.x behavior for local D1 migrations
@cloudflare/vite-plugin 1.57.x persistState.path behavior
Vite/workerd local D1 binding lifecycle across external persistence mutations
current Workers SDK issue(s) describing stale Vite D1 schema after migration
```

Relevant official docs:

```text
D1 local development
Workers local data persistence
D1 migrations
Cloudflare Vite plugin local persistence
```

Classify conclusions as documented guarantee, pinned implementation behavior, observed provider/runtime behavior, or assumption.

## Locked decisions / invariants

```text
- canonical local DB binding remains DB;
- canonical persist root remains /workspace/.vibeeasy/d1 unless verified upstream behavior forces a deliberate change;
- Vite and Wrangler local commands continue to use the same explicit root;
- migrations/config changes that affect DB/runtime state may not be applied underneath a live canonical dev server;
- ordinary source edits that do not alter dependency/runtime/D1 fingerprints must not restart the dev server;
- quiescence uses the exact canonical dev-server process identity;
- migration failure leaves the workspace not-ready and does not restart a runtime against partially unknown schema state;
- after successful migration/config change, readiness requires a fresh dev-server process;
- application-level verification must exercise the generated application's actual env.DB binding, not only Wrangler CLI state;
- no fixed sleeps for runtime refresh;
- no remote D1 is introduced.
```

## Implementation decisions still open

```text
- exact preparation result flag(s): devServerRestartRequired / runtimeChanged / equivalent;
- whether dependency fingerprint changes also force the same restart path or remain owned separately;
- exact lightweight application-level post-start DB verification endpoint/query;
- exact behavior if a prior dev server was absent before migration;
- exact recovery if migration succeeds but fresh dev-server startup fails.
```

Prefer one explicit runtime-restart signal rather than inferring later from filesystem state.

## Engineering proof obligations

Prove:

```text
- running dev server is quiesced before applying changed migrations;
- no DB writer remains before migration command begins;
- changed migration/config fingerprint forces a fresh dev-server generation;
- unchanged fingerprints reuse an existing healthy dev server;
- migration failure blocks ready and does not restart against ambiguous state;
- migration success + restart failure returns workspace availability failure without losing the migrated local DB;
- a real application request through env.DB sees a newly added table/column after ensure;
- no remote D1 calls/resources are introduced;
- prepared-state convergence remains idempotent across repeated ensure.
```

# Implementation playbook

## Milestone 1 — make preparation report runtime invalidation

### Deliverable

`WorkspaceManager.prepare()` explicitly reports whether the current generated-app runtime can be reused.

Conceptually:

```text
{
  warm,
  ...
  devServerRestartRequired
}
```

Do not infer this by checking process age or timestamps.

### Validate before continuing

Deterministic tests cover:

```text
ordinary source edit → no restart
migration file changed → restart required
wrangler/vite local-D1 config changed → restart required
first boot/no dev server → migration then normal start
```

## Milestone 2 — quiesce before migration and restart after convergence

### Deliverable

If runtime-affecting D1 state changes:

```text
find canonical dev process
→ kill + wait for absence
→ apply migrations
→ update prepared marker
→ fresh start
```

If migration fails, do not start/reuse the old runtime.

### Validate before continuing

Focused runtime tests inject:

```text
kill/quiesce failure
migration timeout
migration exit failure
successful migration
fresh start failure
```

## Milestone 3 — actual env.DB coherence proof

### Deliverable

A runtime/integration proof does:

```text
start preview with schema v1
→ write/read through env.DB
→ add schema migration v2
→ ensure
→ fresh runtime
→ query v2 through actual application env.DB
```

Wrangler CLI verification alone is insufficient.

## Prohibited shortcuts

```text
- apply migrations while dev server remains active;
- restart every ensure regardless of fingerprint;
- sleep after migration and assume binding refresh;
- validate only via wrangler d1 execute;
- reset/drop local DB to simplify restart;
- switch to remote D1.
```

## Failure / recovery cases

```text
dev server cannot quiesce
migration timeout
migration definite failure
migration succeeds but restart fails
prepared marker write fails
fresh runtime starts but env.DB schema is stale
```

## Tests

```text
runtime-change restart flag
pre-migration quiescence ordering
migration failure blocks restart
fresh runtime after migration
unchanged warm ensure reuses process
env.DB sees new schema
same persisted rows survive migration/restart
zero remote-D1 regression
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
```

Run the smallest real/local Vite+D1 integration needed to prove env.DB sees the post-migration schema.

## Documentation impact

Update `docs/app-standard.md` and `docs/architecture.md` so local D1 migration convergence explicitly includes runtime quiescence/restart when runtime-affecting state changes.

## Acceptance criteria

- [ ] local D1/runtime fingerprint change quiesces the canonical dev server before migration;
- [ ] successful change starts a fresh runtime before ready;
- [ ] unchanged warm state still reuses the existing runtime;
- [ ] application env.DB observes the new schema;
- [ ] rows survive ordinary migration/restart;
- [ ] no remote D1 behavior is introduced;
- [ ] deterministic repository gate is green.

## Stop condition

Stop when runtime and persisted local D1 state converge correctly. Do not implement checkpoint restore here.

## Non-goals

```text
- No snapshot format changes.
- No R2 changes.
- No restore.
- No production D1.
```

## Completion report

Report exactly:

```text
Implemented:
Pinned Cloudflare research:
Runtime invalidation rule:
Quiescence/migration ordering:
env.DB coherence proof:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
