# Add shared database persistence

## 1. What this capability is

Game begins without database source or dependencies. The Project database
capability authorizes persistent shared server-side data, such as saved records
or shared application state. Enablement alone does not edit source or create a
Live database. localStorage is one-browser convenience state, not shared,
authoritative or account persistence; the database holds shared server truth.

## 2. Before you edit source

1. Inspect the current Project with `projects.inspect` for `database_enabled`.
2. If false, call `projects.database.enable` with `project_id` first.
3. Inspect package.json, wrangler.jsonc, src/server/env.ts, src/server/index.ts
   and any migrations already added to this customized application.
4. Extend existing canonical DB support instead of adding a second setup.
5. Reconcile partial configuration rather than reinitializing it.

Never duplicate DB bindings, ORMs or migration systems, blindly replace customized
configuration, or automatically convert/import browser or localStorage data.

## 3. Canonical package additions

Merge these exact pins and script into package.json and update the Project
lockfile through Corepack pnpm:

```json
{
  "dependencies": { "drizzle-orm": "0.45.3" },
  "devDependencies": { "drizzle-kit": "0.31.11" },
  "scripts": { "db:generate": "drizzle-kit generate" }
}
```

Do not use latest, RC/beta, Drizzle 1.0 prereleases, dotenv, remote D1 drivers or
provider-management SDKs. These packages are absent from the DB-less baseline.

## 4. Canonical Wrangler DB binding

Merge exactly one local DB entry into wrangler.jsonc, preserving existing settings:

```json
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "vibeeasy-local",
    "database_id": "00000000-0000-0000-0000-000000000000",
    "remote": false,
    "migrations_dir": "migrations"
  }
]
```

DB is the only supported application database binding. Keep remote false and
migrations_dir equal to migrations. Names/IDs here are local placeholders;
production identity is platform-owned. Never put production UUIDs or remote
credentials in source, or override migration discovery with nested paths.

## 5. Canonical Drizzle config

Create drizzle.config.ts:

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
});
```

Generation needs no D1 HTTP credentials, Cloudflare account IDs, tokens or remote access.

## 6. Canonical schema and runtime access

Put the real feature schema in src/server/db/schema.ts. Extend src/server/env.ts
so Bindings includes `DB: D1Database`, preserving ASSETS and other existing bindings:

```ts
export type Bindings = {
  ASSETS: Fetcher;
  DB: D1Database;
};
```

src/server/index.ts already types Hono with these Bindings. At the server
route/feature boundary, use:

```ts
import { drizzle } from "drizzle-orm/d1";
import { schema } from "./db/schema";

// Inside the requested feature's Hono handler:
const db = drizzle(c.env.DB, { schema });
```

Export `schema` from the feature's schema file if using that aggregate. Preserve
health and existing routes. Gameplay/canvas code never accesses DB directly; use the Worker API.

## 7. Design the real schema before generating a migration

Model the requested product feature first, including required ownership,
constraints and indexes. leaderboard_entries is an example name, not a required table.
Do not create a placeholder table or empty migration just because capability was
enabled. Extend the actual application model.

## 8. Generate and review migrations

```text
edit src/server/db/schema.ts
→ corepack pnpm db:generate
→ inspect generated migrations/*.sql
→ inspect migrations/meta/
→ commit schema + SQL + metadata together
```

Applied files are immutable: never rename, reorder, remove or change them, or
hand-edit Drizzle metadata. Do not generate an import migration from Working or
browser data. Generated SQL is not automatically a supported release.

Current beta production policy permits new ordinary tables and indexes only on
tables created in the same migration. Alter/drop/rename, indexes on older tables,
triggers/views/virtual tables, inserts/updates/deletes, PRAGMA, ATTACH and arbitrary
expressions/functions are unsupported release primitives. Review SQL before
checkpoint/release.

Production reads top-level regular NNNN_lowercase_name.sql files in numeric order
with unique sequence numbers. Inert migrations/meta/ is allowed; nested SQL,
symlinks, hard links and uncommitted bytes are rejected. Bounds are 256 files,
256 KiB per file and 1 MiB total in UTF-8 bytes. Partial failure does not roll back
previously applied files. Unknown outcomes require platform inspection, never
manual replay or repair.

## 9. Development behavior

Once canonical configuration and a real migration exist, `workspace.ensure`
detects the DB fingerprint and applies pending local migrations. Working state
lives outside source; DB-backed checkpoints pair a logical development snapshot
with exact source. Within VibeEasy, use workspace.ensure and its platform-owned
persistence path. Do not create remote D1 resources manually.

For standalone non-VibeEasy local development only:

```bash
corepack pnpm exec wrangler d1 migrations apply DB --local
```

When extending Game's tests, configure a real local D1 in the existing Worker
project and apply committed migrations. Do not fake D1 semantics.

## 10. Production behavior

- Do not run `wrangler deploy`.
- Do not run `wrangler d1 create`.
- Do not use Cloudflare account/API credentials from the workspace.

VibeEasy owns first production D1 lazy provisioning, exact migrations, DB binding
injection, candidate publication and activation. Development rows are never
implicitly copied to Live. Enablement without canonical DB source creates no
production D1. Live verification is separate from Working proof.

## 11. Feature implementation pattern

```text
game input → validated Hono endpoint → Drizzle/D1 → validated result
```

Add validation for real feature input (for example Zod) in src/server/index.ts or a focused feature
route. Use parameterized Drizzle queries, bound reads at the database boundary,
and validate the result before returning it. Keep provider/SQL errors private.
Never expose DB directly or add generic CRUD/repository abstractions.

Use Game's existing Vitest Worker project: `readD1Migrations` from
@cloudflare/vitest-plugin loads committed migrations into a test-only binding;
`applyD1Migrations` from cloudflare:test applies them to actual local env.DB in
setup. Exercise the actual feature endpoint with valid/invalid requests; prove
writes persist across reads and data is isolated according to feature ownership.
Test gameplay at its Worker API boundary; no hosted credentials are needed.

## 12. Verification checklist

- [ ] Project database_enabled is true
- [ ] exactly one DB binding exists
- [ ] remote is false
- [ ] migrations_dir is migrations
- [ ] drizzle-orm/drizzle-kit use the pinned recipe versions
- [ ] db:generate exists
- [ ] real feature schema exists; no placeholder migration
- [ ] migration SQL + metadata reviewed
- [ ] server accesses DB only at server boundary
- [ ] pnpm check passes
- [ ] workspace.ensure succeeds
- [ ] Working feature reads/writes real local D1
- [ ] checkpoint after DB use contains DB snapshot

Do not claim Live proof from local/Working checks.
