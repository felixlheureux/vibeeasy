# Task 31 — Production D1 Provisioning and Migrations

**Priority: P0 — production beta blocker**

## Goal

Make the canonical v1 customer application's `DB` binding real in production.

The starter already depends on:

```text
Cloudflare D1
binding name: DB
Drizzle migrations under migrations/
```

This task adds the per-app D1 resource lifecycle and migration semantics required by the deployment domain. It does **not** introduce a generic runtime-capabilities product or `@vibeeasy/sdk`.

## Product contract

For a standard v1 app:

```text
first production deploy
→ ensure exactly one app D1 database
→ apply committed migrations from the exact source revision
→ attach database as DB to the production Worker
→ deploy/health-check application

later deploy
→ reuse same D1 database
→ apply only pending migrations safely
→ deploy new exact source revision
```

Production source rollback does not imply database rollback.

## 1. Durable app resource representation

PostgreSQL must store VibeEasy's durable representation of the customer D1 resource.

Use either a focused `app_databases` table or a small provider-resource model if and only if it remains clear and task 34 can reuse it without becoming a generic cloud framework.

Required information should include only what VibeEasy needs to safely reconcile/manage the resource, such as:

```text
app_id
provider
provider_resource_id
deterministic/resource name
state: provisioning | ready | deleting | deleted | error
created_at/updated_at
```

Enforce one standard D1 database per app in PostgreSQL.

Do not expose the D1 UUID/name to ordinary user/agent contracts.

## 2. D1 provider port

Add a narrow deployment-owned/provider-facing interface for exactly the capabilities deployment needs, conceptually:

```text
ensure app database
apply migrations
produce Workers-for-Platforms D1 binding descriptor
inspect/delete for reconciliation where necessary
```

Do not add `GenericCloudResourceProvider`.

The concrete Cloudflare adapter uses the current Cloudflare API/runtime capabilities and normalizes provider failures into the canonical VibeEasy error/telemetry model.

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

## 4. Exact-source migration bundle

Migrations must come from the **same exact source SHA** being deployed, never from the live development Sandbox or from the platform repository checkout.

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

matching the active v1 app standard.

Do not require the customer/agent to know the D1 database ID.

Do not add `VIBEEASY_DB`, `DATABASE_URL`, or another competing standard binding in this task.

## 7. Development vs production

Do not accidentally bind the production D1 database directly into untrusted development Sandbox processes.

Development/local D1 behavior remains the current starter/dev concern. Production D1 is a deployment/runtime resource.

If a future remote-development database is required, design it explicitly later rather than sharing production credentials/resources by accident.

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

- one DB resource per app;
- concurrent/retried ensure does not create competing durable identities;
- provider success followed by local persistence failure can reconcile/resume;
- provider timeout/unknown outcome is represented safely;
- inaccessible app cannot provision/inspect another app's DB.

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
exact SHA contains migration
→ provision DB
→ migrate
→ publisher receives canonical DB binding descriptor
```

Do not claim D1 support from mocked tests alone.

## Documentation impact

Update:

- `docs/architecture.md` for per-app D1 ownership/provision/migration semantics;
- `docs/app-standard.md` if deployment expectations/migration conventions need clarification;
- `docs/platform-infrastructure.md` to state D1 is dynamic per-app runtime infrastructure owned by platform APIs, not OpenTofu;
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

- one durable D1 resource is ensured per app;
- standard production binding is `DB`;
- migrations come from the exact deployed SHA;
- migration replay/retry semantics are safe and explicit;
- deployment fails before activation when migration fails;
- D1 provider identity never leaks into normal agent/user contracts;
- real-provider D1 create/migrate/bind behavior is verified;
- OpenTofu is not used for per-app D1 creation.

## Non-goals

- No generic capabilities SDK.
- No R2/KV/Queues provisioning.
- No production DB browser/admin UI.
- No PostgreSQL customer database option.
- No automatic schema/data rollback engine.
- No sharing production DB credentials with development Sandbox.
