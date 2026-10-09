# Add shared database persistence

## 1. What this capability is

Website begins without database source or dependencies. The Project database
capability authorizes persistent shared server-side data, such as persisted form
submissions or content-backed records. Enablement alone does not edit source or create a
Live database. localStorage is one-browser convenience state, not shared,
authoritative or account persistence; the database holds shared server truth.

## 2. Before you edit source

1. Inspect the current Project with `projects.inspect` for `database_enabled`.
2. If false, call `projects.database.enable` with `project_id` first.
3. Inspect package.json, wrangler.jsonc, src/env.d.ts, src/pages/health.ts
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

Put the real feature schema in src/server/db/schema.ts. Extend the Worker binding
types in src/env.d.ts, preserving any existing bindings:

```ts
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
  }
}
```

Create the feature's server-only Astro endpoint, for example
src/pages/api/submissions.ts, using the existing Cloudflare adapter:

```ts
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

export const prerender = false;
// Inside the requested feature's validated APIRoute handler:
const db = drizzle(env.DB);
```

Initialize the query adapter at the server handler boundary, then implement the
real feature. `export const prerender = false` is required for an endpoint in this
static-first starter. Keep /health read-only. Never import DB bindings/ORM into
prerendered pages or client code. `Astro.locals.runtime.env` is obsolete in Astro 6;
use the direct cloudflare:workers environment import instead.

## 7. Design the real schema before generating a migration

Model the requested product feature first, including required ownership,
constraints and indexes. form_submissions is an example name, not a required table.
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

When extending Website tests, apply committed migrations to real local D1.
Do not fake D1 semantics.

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
site input → validated on-demand Astro endpoint → Drizzle/D1 → validated result
```

Validate the requested feature's input at src/pages/api/submissions.ts (or its
actual endpoint), adding Zod if needed. Use parameterized Drizzle queries, bound
reads at the database boundary and validate results. Keep SQL/provider errors
private. Never expose DB directly or add generic CRUD/repository abstractions.

Extend the existing Node test runner's build/local-workerd pattern in
tests/node/build.test.mjs. Configure actual local D1 on the disposable Miniflare
Worker and type it in src/env.d.ts. Apply each committed migration in numeric
order using that local D1 binding's exec before exercising the built endpoint.
Send valid and invalid HTTP requests; prove validation, write/read persistence and
feature-specific ownership/isolation through the endpoint. Dispose the runtime and
remove its temporary files in finally. No hosted credentials are needed. Test the
site UI at its API boundary; an in-memory ORM fake does not prove D1 or Live.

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
