# Task 31 — Production D1 Provisioning and Migrations

**Priority: P0 — production beta blocker**

## Goal

Make the canonical v1 customer application's `DB` binding real in production **without provisioning or sharing that production resource during development preview**.

The standard lifecycle is:

```text
DEVELOPMENT
Task 36 local D1 simulation
→ env.DB works inside Sandbox preview
→ local data checkpointed separately
→ zero real app D1 resources provisioned

PRODUCTION
first production deploy
→ ensure exactly one real app D1 database
→ apply committed migrations from the exact source revision
→ attach database as DB to the production Worker
→ deploy/health-check application
```

The starter depends on:

```text
Cloudflare D1
binding name: DB
Drizzle migrations under migrations/
```

This task adds the **production** per-app D1 resource lifecycle and migration semantics required by the deployment domain. It does not implement development persistence; Task 36 owns that. It does not introduce a generic runtime-capabilities product or `@vibeeasy/sdk`.

## Product contract

For a standard v1 app:

```text
app creation / preview / checkpoint
→ no real production D1 provisioned
→ local DB comes from Task 36

first production deploy
→ ensure exactly one app D1 database
→ apply committed migrations from the exact source revision
→ attach database as DB to the production Worker
→ deploy/health-check application
→ production database starts independently from preview data

later deploy
→ reuse same D1 database
→ apply only pending migrations safely
→ deploy new exact source revision
```

Production source rollback does not imply database rollback.

Development DB snapshots are **never implicitly imported into production**. Production deploy carries schema evolution through committed migrations, not preview rows.

## 1. Durable app resource representation

PostgreSQL must store VibeEasy's durable representation of the customer **production** D1 resource.

Use either a focused `app_databases` table or a small provider-resource model if and only if it remains clear and Task 34 can reuse it without becoming a generic cloud framework.

Required information should include only what VibeEasy needs to safely reconcile/manage the resource, such as:

```text
app_id
provider
provider_resource_id
deterministic/resource name
state: provisioning | ready | deleting | deleted | error
created_at/updated_at
```

Enforce one standard production D1 database per app in PostgreSQL.

Do not create this durable production DB row/resource during ordinary development or Task 36 local snapshotting.

Do not expose the D1 UUID/name to ordinary user/agent contracts.

## 2. D1 provider port

Add a narrow deployment-owned/provider-facing interface for exactly the capabilities deployment needs, conceptually:

```text
ensure production app database
apply migrations
produce Workers-for-Platforms D1 binding descriptor
inspect/delete for reconciliation where necessary
```

Do not add `GenericCloudResourceProvider`.

The concrete Cloudflare adapter uses the current Cloudflare API/runtime capabilities and normalizes provider failures into the canonical VibeEasy error/telemetry model.

Task 36 local development D1 must not call this provider port.

## 3. Idempotent provisioning

Provisioning must survive:

```text
provider created DB, Worker crashed before DB row update
request retry
concurrent deployment attempts
provider timeout after create
```

Use the established pattern:

```text
persist/claim intent
commit
provider call outside DB transaction
persist identity/result
```

Prefer deterministic VibeEasy-owned database names/tags/metadata where Cloudflare supports them so reconciliation can prove ownership.

Never delete or adopt a provider database merely because a similar name exists; Task 34 will formalize orphan handling.

Add a provider-side assertion in the beta test path proving that no app production D1 exists before `production.deploy` for a Task 36 fixture.

## 4. Exact-source migration bundle

Migrations must come from the **same exact source SHA** being deployed, never from the live development Sandbox, a Task 36 DB snapshot, or the platform repository checkout.

The deployment build/source-preparation stage must produce or expose a trusted migration bundle from:

```text
migrations/
```

according to `docs/app-standard.md`.

Validate paths/content size. Do not execute arbitrary repository scripts as migrations.

## 5. Migration ledger and replay safety

Use D1's migration mechanism or an equivalent explicit migration ledger that preserves ordered, one-time migration semantics.

Requirements:

- migration ordering deterministic;
- already-applied migrations skipped safely;
- modified/reused migration identity after application is detected/fails clearly if the provider/tooling exposes enough information;
- a failed migration leaves deployment failed and does not publish/activate new code;
- retries resume safely;
- migration output/provider payload is bounded/redacted in public errors.

Do not edit/rewrite customer migration history at deploy time.

## 6. Binding contract

Production upload must receive a D1 binding named exactly:

```text
DB
```

matching the active v1 app standard and Task 36 local development contract.

The app should not need a development-only database branch: `env.DB` is local D1-compatible storage in preview and real D1 in production.

Do not require the customer/agent to know the D1 database ID.

Do not add `VIBEEASY_DB`, `DATABASE_URL`, or another competing standard binding in this task.

## 7. Development vs production

The separation is explicit:

```text
Development DB
  local D1 simulation in Sandbox
  checkpointed through Task 36
  no real D1 resource
  development rows may be test/fixture data

Production DB
  real Cloudflare D1
  provisioned only by deployment
  migrations from exact production source
  independent production data
```

Never bind the production D1 database directly into untrusted development Sandbox processes.

Never import Task 36 development snapshots automatically during deploy.

If a future user explicitly wants to copy development data into production, design that as a separate user-visible data operation with its own safety/authorization model.

## 8. Destructive migration policy

The first beta does not need an automated schema rollback engine.

Document clearly:

```text
code deployment rollback != database rollback
```

For obviously unsafe/destructive migrations, do not invent heuristic SQL parsing unless required. The beta can rely on the committed migration authored by the agent/user plus deployment failure handling, with a strong warning in MCP/control-panel deployment status when database migration fails.

Production activation occurs only after migrations and staged application health checks succeed.

## 9. Tests

PostgreSQL-backed tests:

- one production DB resource per app;
- concurrent/retried ensure does not create competing durable identities;
- provider success followed by local persistence failure can reconcile/resume;
- provider timeout/unknown outcome is represented safely;
- inaccessible app cannot provision/inspect another app's DB;
- development/checkpoint operations do not create production D1 durable state.

Provider contract tests against development Cloudflare account:

```text
create/ensure D1
apply a starter migration
re-run migration idempotently
attach DB binding to a disposable test worker if needed
query persisted data
clean test fixture safely
```

Deployment integration fixture:

```text
Task 36 fixture has used/restored local DB with zero real D1
→ exact production SHA contains migration
→ production.deploy
→ provision real D1
→ migrate
→ publisher receives canonical DB binding descriptor
→ production data starts independently from preview snapshot
```

Do not claim D1 support from mocked tests alone.

## Documentation impact

Update:

- `docs/architecture.md` for production D1 ownership/provision/migration semantics and explicit separation from Task 36 local preview DB;
- `docs/app-standard.md` to state `DB` is the same logical binding in dev/prod while storage lifecycle differs;
- `docs/platform-infrastructure.md` to state production D1 is dynamic per-app runtime infrastructure owned by platform APIs, not OpenTofu;
- `docs/local-development.md` for required Cloudflare API permissions/config used in provider tests/deploy.

## Verification

Run focused DB/deployment/provider tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
```

Run the real Cloudflare D1 contract fixture and record the exact account/environment used.

## Acceptance criteria

- ordinary development/preview/checkpoint provisions zero real app D1 databases;
- first real D1 provisioning happens through production deployment;
- one durable production D1 resource is ensured per app;
- standard binding is `DB` in both local preview and production;
- migrations come from the exact deployed SHA, not development snapshot state;
- migration replay/retry semantics are safe and explicit;
- deployment fails before activation when migration fails;
- development preview rows are not copied to production implicitly;
- D1 provider identity never leaks into normal agent/user contracts;
- real-provider D1 create/migrate/bind behavior is verified;
- OpenTofu is not used for per-app D1 creation.

## Non-goals

- No generic capabilities SDK.
- No R2/KV/Queues customer capability provisioning.
- No production DB browser/admin UI.
- No PostgreSQL customer database option.
- No automatic schema/data rollback engine.
- No sharing production DB credentials with development Sandbox.
- No automatic import of development snapshot data into production.
