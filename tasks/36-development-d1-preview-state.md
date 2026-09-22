# Task 36 — Recoverable Local D1 Preview State

**Priority: P0 — closed-beta development-state blocker**

## Goal

Give every standard VibeEasy development workspace a real `DB`-compatible D1 development experience **without provisioning a Cloudflare D1 database until production deployment**, while making checkpointed preview data recoverable after the physical Sandbox is destroyed and recreated.

The intended model is:

```text
DEVELOPMENT
Cloudflare Sandbox
  → Vite / Cloudflare local runtime
  → local D1 simulation
  → binding name: DB
  → local persisted state inside the Sandbox
  → workspace.checkpoint exports logical DB state
  → VibeEasy stores checkpoint snapshot durably in platform-owned object storage

PRODUCTION
production.deploy
  → provision/resolve real per-app D1
  → apply exact-source migrations
  → bind real D1 as DB
  → production data starts independently from development data
```

Development and production share the **same application binding/API contract** (`env.DB`, Drizzle schema/migrations) while using different storage resources and lifecycles.

This task extends the meaning of `workspace.checkpoint`: for the standard v1 app, a successful checkpoint makes both source and the supported development database state recoverable as one coherent development checkpoint.

## Product invariants

### No real D1 during ordinary development

Creating an app, ensuring a workspace, starting preview, applying local migrations, seeding local data, checkpointing, sleeping, or rehydrating a development Sandbox must not create or require a Cloudflare-hosted D1 resource.

A real customer D1 resource is a **production deployment resource** owned by Task 31.

### Same binding contract in dev and prod

Application code uses:

```text
binding: DB
API: Cloudflare D1 binding
schema/migrations: migrations/
```

Do not introduce a second app database API such as IndexedDB, `DATABASE_URL`, or an ad-hoc SQLite adapter for preview.

The Cloudflare local runtime may use SQLite internally, but generated application code should continue using the normal D1 binding contract.

### Checkpoint is the durability boundary

Within a live physical Sandbox, local D1 state may persist naturally across:

```text
LLM/client disconnect
browser reconnect
dev-server restart
HMR
Sandbox sleep/wake when the same filesystem is retained
```

After physical Sandbox destruction/recreation:

```text
checkpointed source + checkpointed development DB state recover
uncheckpointed source + uncheckpointed development DB changes may be lost
```

This must be understandable to agents/users and testable.

### Development data never implicitly becomes production data

A production deploy consumes:

```text
source
migrations
build artifacts
```

It must **not** import the development DB snapshot into production automatically.

Example:

```text
development DB rows: Alice, Bob, Test User
production first deploy: schema exists, zero copied development rows
```

A future explicit “copy development data” product would require a separate design and user action.

## 1. Canonical local D1 development configuration

Use the supported Cloudflare local development path behind the existing Vite/Worker starter so the standard `DB` binding is available during preview without remote D1 access.

The starter already declares a `DB` D1 binding and uses the Cloudflare Vite plugin. Inspect the pinned versions at implementation time and configure the supported local persistence mechanism rather than depending on undocumented Miniflare internals.

Requirements:

- `vite`/local Worker execution receives `env.DB`;
- local D1 is isolated per VibeEasy app/workspace;
- local state uses a deterministic VibeEasy-controlled persistence location inside the development workspace/runtime;
- development does not set the binding to `remote: true` or otherwise contact production D1;
- local migrations can be applied with the normal Wrangler/D1 tooling against the same persistence root;
- generated app code contains no development-only DB branch.

Do not couple product logic to the exact `.wrangler/state/...` internal subdirectory layout. Treat the supported Wrangler/Vite persistence root and CLI as the interface.

## 2. Local database initialization and migrations

Workspace hydration/ensure must converge local database state before declaring the standard app ready when the app contains migrations.

Conceptually:

```text
hydrate exact vibeeasy/dev checkpoint source
→ establish local binding persistence root
→ restore matching checkpoint DB snapshot if one exists
→ otherwise initialize empty local DB
→ apply committed pending migrations locally
→ start/ensure dev server
→ return preview
```

Requirements:

- use migrations from the hydrated durable source;
- migration ordering matches the app standard;
- retries are safe;
- an already-restored DB does not replay destructive work incorrectly;
- a migration failure prevents reporting the workspace as fully ready and returns a canonical safe error;
- output is bounded/redacted.

For an older/legacy app that has no stored development snapshot yet, creating an empty local database and applying current migrations is valid recovery behavior.

## 3. Durable development DB snapshot format

For the beta, use a **logical D1 SQL export** as the canonical durable database snapshot rather than copying Miniflare/SQLite implementation files.

Preferred flow:

```text
local D1
→ supported Wrangler local export
→ SQL snapshot file
→ optional compression
→ platform-owned durable object storage
```

The snapshot must contain the schema/data necessary to reconstruct the local D1 state corresponding to the checkpoint.

Do not commit database snapshots to the managed GitHub repository.

Do not expose snapshot object keys, R2 bucket names, or provider credentials to the generated application or ordinary MCP/REST results.

### Why logical export

The durable format should not depend on:

```text
Miniflare internal directory version
SQLite file-lock implementation
.wrangler/state private layout
container image filesystem layout
```

If the supported Wrangler export/import mechanism changes in the pinned toolchain, use the current supported equivalent while preserving the logical snapshot invariant.

## 4. Platform-owned snapshot storage

Store development DB snapshots in VibeEasy-owned durable object storage, initially an internal R2 bucket managed as long-lived platform infrastructure.

This does **not** make R2 a customer-facing app capability.

Use opaque/internal keys, conceptually:

```text
apps/<internal-app-id>/dev-checkpoints/<source-revision>/db.sql[.gz]
```

Exact object naming is internal and may differ.

PostgreSQL must hold the durable VibeEasy metadata needed to prove and restore the latest snapshot, for example:

```text
app_id
source_revision / checkpoint revision
object key or provider identity
size_bytes
checksum when useful
created_at
state: writing | ready | error | deleting
```

Prefer a focused development-checkpoint/snapshot representation rather than a generic blob/resource framework.

The authoritative user-facing identifier remains the VibeEasy app/checkpoint concept, not R2.

## 5. Extend `workspace.checkpoint` coherently

A successful standard-app checkpoint must converge:

```text
source checkpoint on vibeeasy/dev
+
matching development DB snapshot
```

The implementation must avoid falsely reporting success when only one side became durable.

The exact internal ordering may adapt to the current Git/checkpoint implementation, but it must support safe retry after partial outcomes such as:

```text
source pushed, DB export failed
DB snapshot uploaded, PostgreSQL pointer update failed
object upload timeout with unknown outcome
client retry after response loss
```

Requirements:

- keep the existing AppCoordinator/workspace serialization invariant;
- associate the DB snapshot with the exact durable source revision it belongs to;
- never restore a DB snapshot whose recorded source revision does not match the hydrated checkpoint;
- retrying checkpoint with an unchanged source/database must converge safely;
- snapshot failure must not be returned as a fully successful durable checkpoint;
- if source durability succeeded but DB durability did not, preserve enough internal state to retry/reconcile without rewriting or losing source history;
- public results may expose a high-level complete/incomplete durability state if needed, but never provider object identities.

Do not auto-checkpoint on every DB write.

## 6. Restore after physical Sandbox recreation

When `workspace.ensure`/hydration creates a fresh physical Sandbox:

```text
resolve latest durable vibeeasy/dev revision
→ find ready DB snapshot for exactly that revision
→ initialize local persistence root
→ import snapshot into local D1
→ apply any pending migrations from that same source revision
→ start dev runtime
```

If there is no snapshot, start from an empty local D1 and apply migrations.

If a matching snapshot is expected but corrupt/unreadable, do **not** silently discard user checkpointed development data and continue empty. Return/report a recoverable platform error requiring reconciliation/operator action.

Validate snapshot checksum/size where available before import.

## 7. Snapshot transfer and trust boundary

Development DB exports contain customer application data and must be treated as customer data.

Requirements:

- never include snapshot SQL/data in platform logs, Sentry, traces, or public errors;
- R2/platform credentials never enter customer code or the Sandbox environment;
- use narrow platform-mediated transfer, a short-lived scoped upload/download mechanism, or another current Sandbox/R2 primitive that does not expose long-lived platform credentials;
- prefer streaming/bounded transfer where current APIs support it;
- enforce the Task 30 maximum snapshot size before or during upload;
- time-bound export/import/upload/download operations.

Do not make the R2 bucket directly public.

## 8. Do not use IndexedDB as the D1 substitute

IndexedDB may be used by a generated application when its own product design explicitly needs browser-local/offline data.

It is **not** the VibeEasy development substitute for the backend `DB` binding because:

```text
browser IndexedDB is client-side
Hono/Worker backend code cannot use it as env.DB
it would create different dev/prod application architectures
```

The standard v1 backend database path remains D1-compatible in both environments.

## 9. Relationship to production D1

Task 31 owns the real production database lifecycle.

This task must make it possible to assert before the first production deployment:

```text
app exists
workspace preview used DB
local rows exist
multiple checkpoints/recoveries occurred
AND
no real Cloudflare D1 resource exists for the app
```

On first `production.deploy`:

```text
Task 31 provisions real D1
→ applies exact-source migrations
→ production starts with its own data
```

Do not upload/import the development snapshot as part of this flow.

## 10. Snapshot retention and deletion handoff

Task 34 owns long-term cleanup policy, but this task must expose enough durable metadata/state for safe cleanup.

Initial beta behavior should support:

- one current ready snapshot per durable development revision or an explicitly bounded recent set;
- safe replacement without deleting the only known-good snapshot before the new one is ready;
- app tombstone/purge cleanup of associated snapshots after the same ownership/grace rules;
- orphaned upload detection/reconciliation.

Do not accumulate an unbounded SQL snapshot for every checkpoint forever.

## 11. Quotas / bounds handoff

Task 30 must define conservative configurable limits for:

```text
maximum development DB snapshot bytes
snapshot export/import duration
snapshot transfer duration
optional retained snapshot count/age
```

A checkpoint that exceeds the beta snapshot limit should fail with a clear expected error rather than consume unbounded Worker/Sandbox/R2 resources.

This is a beta guardrail, not a billing limit.

## 12. MCP operating-contract update

Once this task is implemented, update the MCP instructions/tool descriptions established by Task 26 so agents understand:

```text
workspace.checkpoint makes supported development source + local DB state recoverable
uncheckpointed source/database changes may disappear after physical workspace recreation
production deploy uses migrations but does not copy preview data
```

Do not expand MCP context with storage-provider details.

## 13. Tests

### Local/Sandbox development tests

Prove:

- standard starter receives local `env.DB` in preview;
- creating/querying data through the Hono app works without any real D1 resource;
- Vite/HMR and dev-server restart preserve local DB state in the same Sandbox;
- local migrations apply correctly and idempotently;
- no production/remote D1 credentials or resource IDs are present in the Sandbox.

### Checkpoint durability tests

Against a real Sandbox + test object-storage fixture:

```text
create app + local migration
→ create row A
→ workspace.checkpoint
→ create uncheckpointed row B
→ physically destroy Sandbox
→ workspace.ensure
→ row A exists
→ row B does not
→ source is the exact checkpointed revision
```

Also prove:

- checkpoint upload/export retry converges;
- source-success/snapshot-failure is not falsely reported as complete;
- matching snapshot restores only to its recorded source revision;
- corrupt/missing expected snapshot fails safely rather than silently resetting;
- snapshot SQL/customer rows do not appear in telemetry/errors.

### No-real-D1-before-deploy assertion

Use provider-side evidence in the designated Cloudflare test account to prove the fixture has no provisioned app D1 after:

```text
create
preview DB use
checkpoint
Sandbox destruction
restore
```

Task 31 then proves first production deploy creates the real resource.

## Documentation impact

When implemented, update:

- `docs/architecture.md` — development local-binding lifecycle, checkpointed DB snapshot, recovery semantics, production separation;
- `docs/app-standard.md` — `DB` is the same logical binding in local development and production; migrations are portable, preview data is not production seed data;
- `docs/local-development.md` — local D1 persistence/export/import and provider test setup;
- `docs/platform-infrastructure.md` — internal R2 development-state bucket ownership/binding if used;
- `AGENTS.md` only for durable architecture invariants that future agents must not regress.

Do not describe the internal snapshot bucket as a customer capability.

## Verification

Run focused development/checkpoint tests plus:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
```

Run the real Sandbox + internal object-storage recovery fixture and record the environment. Verify through Cloudflare provider evidence that no real app D1 was provisioned before production deployment.

## Acceptance criteria

- preview/backend code receives the canonical `DB` binding through Cloudflare local D1 simulation;
- ordinary development provisions **zero** real Cloudflare D1 databases;
- local D1 state persists while the physical Sandbox/filesystem remains available;
- `workspace.checkpoint` durably associates local DB state with the exact durable source checkpoint;
- fresh physical Sandbox recovery restores checkpointed DB rows and source coherently;
- uncheckpointed DB/source changes are allowed to disappear after destructive recreation;
- durable snapshot format does not depend on private `.wrangler/state` file layout;
- customer DB snapshot contents never enter logs/telemetry/public errors;
- production deployment does not copy development data;
- Task 31 remains the only path that provisions the standard real production D1;
- real Sandbox/R2-style recovery acceptance passes.

## Non-goals

- No customer-facing R2 capability.
- No direct R2 bucket mount as the live SQLite/D1 database for MVP.
- No persistence of every database mutation outside checkpoints.
- No automatic development-to-production data copy.
- No browser IndexedDB replacement for backend D1.
- No generalized snapshot format for KV/R2/Durable Objects in this task.
- No production database rollback.
