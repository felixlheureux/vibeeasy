# Generated application database recipe standard

This is the authoring contract for VibeEasy's DB-less Basic, Website and Game
starters. Their source tasks create `templates/basic/docs/database.md`,
`templates/website/docs/database.md` and `templates/game/docs/database.md`.
Each guide must contain the twelve sections below in order, with concrete paths
and examples matching its starter. The guide teaches integration into customized
source; it is not an automatic scaffold or a shared runtime dependency.

The guides are ordinary customer source and may be edited or removed. Runtime
correctness never depends on their text. PostgreSQL Project capability state and
the canonical source inspection enforce permission and DB configuration.
Enablement must not read/edit source, wake compute or provision D1.

## Mandatory docs/database.md sections

### 1. What this capability is

State plainly that this starter begins without database source. VibeEasy's
Project database capability authorizes the application to use persistent shared
server-side data. Enabling alone does not edit the Project or create a Live
database. Contrast `localStorage` (one-browser convenience state) with a database
(shared authoritative server-side state).

Use relevant examples: saved records/shared application state for Basic,
persisted form submissions/content-backed records for Website, and
leaderboards/cloud saves/progression for Game.

### 2. Before you edit source

Require this sequence:

1. Inspect the current Project's `database_enabled` state with `projects.inspect`.
2. If false, call `projects.database.enable` with `project_id` first.
3. Inspect `package.json`, Wrangler configuration, server/environment code and
   migrations before editing.
4. Extend/reuse existing canonical DB support rather than adding a second setup.
5. Reconcile partially configured source rather than reinitializing it.

Enablement rechecks current server-owned rights. If access is excluded or
unconfirmed, stop Database integration and direct the human to the VibeEasy
dashboard; agents never purchase or upgrade access. Catalog reads cannot grant
permission. Existing enabled Database capability and data remain preserved.

Forbid duplicate DB bindings, a second ORM/migration system, blind replacement
of customized configuration, and automatic conversion/import of browser or
`localStorage` data.

### 3. Canonical package additions

Use exact pins, updating the Project lockfile through its package manager:

```json
{
  "dependencies": { "drizzle-orm": "0.45.3" },
  "devDependencies": { "drizzle-kit": "0.31.11" },
  "scripts": { "db:generate": "drizzle-kit generate" }
}
```

Merge these additions into existing configuration. Do not use floating `latest`,
RC/beta or Drizzle 1.0 prereleases, dotenv, remote D1 drivers or provider-management
SDKs. Do not install DB packages into a DB-less starter's baseline just to make
the recipe executable.

### 4. Canonical Wrangler DB binding

Show this exact addition to `wrangler.jsonc`:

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

`DB` is the only supported application database binding. Exactly one local DB
entry is allowed, `remote` remains false and `migrations_dir` is `migrations`.
The name/ID are local source placeholders; production identity is platform-owned.
Never put production D1 UUIDs or remote credentials in source. Preserve unrelated
Wrangler settings. Do not introduce nested migration discovery overrides.

### 5. Canonical Drizzle config

Show `drizzle.config.ts` exactly:

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
});
```

No D1 HTTP credentials, Cloudflare account IDs, API tokens or remote access.

### 6. Canonical schema and runtime access

Every guide names the exact environment and endpoint files of its authored
starter, rather than leaving generic path placeholders. All use
`src/server/db/schema.ts` and `import { drizzle } from "drizzle-orm/d1"`.

**Basic:** extend `src/server/env.ts` so `Bindings` includes `DB: D1Database`.
Type the Hono server with those bindings and initialize `drizzle(c.env.DB)` at
the server route/feature boundary. Preserve existing bindings and routes.

**Game:** name the actual server Env declaration and Hono endpoint file. Extend
that Env with `DB: D1Database` and use `drizzle(c.env.DB)` in the server endpoint.
Gameplay/canvas code never accesses DB directly; shared authoritative persistence
goes through the Worker API.

**Website:** use a server-only Astro endpoint/action, the Cloudflare adapter and
`import { env } from "cloudflare:workers"`, then `drizzle(env.DB)`. Explain how
the starter's Worker binding types include `DB: D1Database`. In static output,
a DB endpoint must opt into on-demand rendering with `export const prerender =
false`. Never import the DB binding into prerendered pages or client code.
`Astro.locals.runtime.env` is obsolete in Astro 6 and must not be taught.

### 7. Design the real schema before generating a migration

Design the schema required by the requested feature first. Do not create an
empty migration because capability was enabled, or a placeholder table.
`saved_projects`, `form_submissions` and `leaderboard_entries` are examples only;
integrate the real schema into the existing product model instead of blindly
copying an example table.

### 8. Generate and review migrations

Require:

```text
edit src/server/db/schema.ts
→ corepack pnpm db:generate
→ inspect generated migrations/*.sql
→ inspect migrations/meta/
→ commit schema + SQL + metadata together
```

Already-applied files are immutable: never rename, reorder, remove or change
them, and never hand-edit Drizzle metadata. No import migration from Working or
browser data. A generated migration is not automatically a supported release.

Copy the current authoritative production policy from
[the application standard](app-standard.md#production-migration-contract) when
authoring each guide. Current beta policy permits new ordinary tables and indexes
only on tables created in the **same migration**. Alter/drop/rename, indexes on
older tables, triggers/views/virtual tables, inserts/updates/deletes, PRAGMA,
ATTACH and arbitrary expressions/functions are unsupported release primitives.
Review generated SQL against this policy before checkpoint/release.

Production reads top-level regular `NNNN_lowercase_name.sql` files in numeric
order, with unique sequence numbers. Inert `migrations/meta/` is allowed; nested
SQL, symlinks, hard links and uncommitted bytes are rejected. Current bounds are
256 files, 256 KiB per file and 1 MiB total in UTF-8 bytes. These describe the
existing production contract, not new configurable recipe limits. Partial
migration failure does not roll back previously applied files; unknown outcomes
require platform inspection rather than manual replay or repair.

### 9. Development behavior

After source has canonical DB configuration and a real migration,
`workspace.ensure` detects the DB fingerprint and applies pending local
migrations. Working DB state lives outside source; DB-backed checkpoints capture
a logical development snapshot paired with source. Do not instruct agents to
create remote/provider D1 resources manually.

The guide may include this command **only labeled standalone non-VibeEasy local
development**:

```bash
corepack pnpm exec wrangler d1 migrations apply DB --local
```

Within VibeEasy, use `workspace.ensure` and the platform-owned persistence path.

### 10. Production behavior

State these rules explicitly:

- Do not run `wrangler deploy`.
- Do not run `wrangler d1 create`.
- Do not use Cloudflare account/API credentials from the workspace.

VibeEasy owns first production D1 lazy provisioning, exact migration application,
DB binding injection, candidate publication and activation. Development rows are
never implicitly copied to Live. Enablement without canonical DB source still
creates no production D1. Live verification is separate from Working proof.

### 11. Feature implementation pattern

Implement the requested feature through normal server boundaries:

```text
browser/game/site input
→ validated server endpoint
→ Drizzle/D1
→ validated result
```

Never expose DB directly to browser code. Do not add generic CRUD/repository
abstractions merely because DB was enabled. Include a starter-specific test
pattern using its existing runner: apply committed migrations to real local D1,
exercise the actual server endpoint with valid and invalid requests, and prove
write/read persistence. Test browser/game behavior at its API boundary; do not
claim an in-memory ORM fake proves D1 or Live behavior.

### 12. Verification checklist

End each guide with this checklist, adapting only framework commands/paths:

```text
[ ] Project database_enabled is true
[ ] exactly one DB binding exists
[ ] remote is false
[ ] migrations_dir is migrations
[ ] drizzle-orm/drizzle-kit use the pinned recipe versions
[ ] db:generate exists
[ ] real feature schema exists; no placeholder migration
[ ] migration SQL + metadata reviewed
[ ] server accesses DB only at server boundary
[ ] pnpm check passes
[ ] workspace.ensure succeeds
[ ] Working feature reads/writes real local D1
[ ] checkpoint after DB use contains DB snapshot
```

Do not claim Live proof from local/Working checks.

## Lightweight AGENTS.md and README discovery

Each DB-less starter adds exactly one short `## Database capability` section,
roughly 6–10 lines. Equivalent concise wording is allowed:

```markdown
## Database capability

- This starter begins without database source. For shared server-side persistence,
  inspect Project `database_enabled`; call `projects.database.enable` first if disabled.
- Enablement changes permission only; it does not edit source or create a Live database.
- Read `docs/database.md` before integrating persistence into current source.
  Reuse existing DB setup; never add a second binding, ORM or migration system.
- Never create remote D1 or deploy with Wrangler from the workspace. VibeEasy owns
  Working persistence/checkpoints and Live D1/migrations/publication.
```

Do not copy the recipe into AGENTS.md or turn it into a platform manual.
Under README persistence/data guidance, include one concise cross-link:

```markdown
For shared server-side persistence, enable the Project database capability and follow `docs/database.md`.
```

Link that path to the guide in the generated README. README must not duplicate
the recipe. Recipe conformance belongs to starter source
Tasks [287](../tasks/287-basic-starter-source.md),
[291](../tasks/291-website-starter-source.md) and
[293](../tasks/293-game-starter-source.md); their later acceptance owns real
Working/Live integration. This standard does not enable optional authentication.

## Official research and repository compatibility

Research checked for Task 311 on 2026-10-08:

- npm registry queries confirmed installable `drizzle-orm@0.45.3` and
  `drizzle-kit@0.31.11`. These stable pins already match `templates/app/package.json`
  and its lockfile; no dependency change is required. Registry `latest` is now
  ORM 0.45.4 and Kit 0.31.11; the recipe intentionally retains Task 311's exact
  compatible ORM 0.45.3 pin rather than following a moving tag. Future incompatibility needs
  a narrow dependency decision, not a silent switch to RC or another ORM.
- [Drizzle D1 guidance](https://orm.drizzle.team/docs/get-started/d1-new) documents
  the `drizzle-orm/d1` binding adapter.
  [Drizzle generate guidance](https://orm.drizzle.team/docs/drizzle-kit-generate)
  documents schema-to-SQL generation. The upstream D1 quickstart currently teaches
  RC packages/remote HTTP setup; retain VibeEasy's stable pins and credential-free
  SQLite generation, already used by `templates/app/drizzle.config.ts`.
- [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)
  documents D1 binding and migration-directory fields. Pinned App Wrangler
  4.136.0 configuration and `localD1Fingerprint` enforce VibeEasy's narrower local
  `DB` contract; general provider support does not authorize other source shapes.
- [Astro 6 Cloudflare integration and migration notes](https://v6.docs.astro.build/en/guides/integrations-guide/cloudflare/)
  document direct Workers environment imports and removal of `Astro.locals.runtime`.
  Website is future source: its task must pin compatible Astro 6/adapter versions
  and test its exact endpoint/type setup before publication.

These are documented mechanisms plus inspected repository behavior. Task 311
performs no provider mutation or hosted acceptance; installability alone is not
new proof of framework or Live compatibility.
