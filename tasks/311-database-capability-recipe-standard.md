# Task 311 — Database Capability Recipe Standard for DB-Less Starters

**Status:** Complete — 2026-10-08; fresh full gate passed. Next executable: Task 287.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** completed optional-database foundation Tasks 280–285 and authenticated App baseline Tasks 303–310.
**Successor:** [319 — Optional Authentication Recipe Parent](319-optional-authentication-recipe-plan.md) and conditional Task 320/Task 321 before Basic Starter 287, if human-approved.

## Task-size gate
```text
[x] one dominant outcome:
    establish one precise generated-project database recipe contract and agent-discovery rule
[x] durable authoring standard + existing MCP guidance only
[x] no starter implementation in this task
[x] no automatic source mutation/scaffold tool
[x] <=3 milestones
```

Split if implementation starts adding Basic/Website/Game source itself, a generic recipe engine, database provider choice, or source-transform tooling.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative behavior

Task 283 intentionally established:
```text
projects.database.enable
→ PostgreSQL capability false → true
→ no Sandbox wake
→ no source edit
→ no migration creation
→ no provider D1
```

Task 285 proves that enabling alone remains source-only until customer source actually adds the canonical DB binding and migrations.

Preserve that architecture.

Do NOT change database enablement into an implicit source mutation.

## B. Problem this task solves

Without a maintained recipe, a coding agent enabling DB on a previously customized Basic/Website/Game Project would need to reinvent:
```text
dependency choice/version
wrangler DB binding
Drizzle config
server binding typing/access
schema location
migration generation
test pattern
VibeEasy Working/Live constraints
```

The product should remove that boilerplate ambiguity without silently editing customer source.

Target workflow:
```text
user asks for shared persistence
→ agent inspects Project.database_enabled
→ if false: projects.database.enable
→ agent reads docs/database.md in the current Project
→ agent inspects customized source
→ agent integrates the exact starter-specific recipe
→ agent designs the real feature schema
→ pnpm db:generate
→ review migration
→ pnpm check
→ workspace.ensure / Working verification
```

## C. Durable authoring standard

Create one repository-owned authoring document:
```text
docs/generated-app-database-recipe.md
```

This document is for VibeEasy starter authors, not generated-app end users.

It owns the mandatory content contract for:
```text
templates/basic/docs/database.md
templates/website/docs/database.md
templates/game/docs/database.md
```

Tasks 287/291/293 create the actual generated files.

Do not create a shared runtime/source file that those starters import.
Do not introduce templates/base.

## D. Exact generated-file contract — docs/database.md

Every DB-less starter MUST contain `docs/database.md` with the following sections in this order.

### 1. What this capability is

State plainly:
```text
This starter begins without database source.
VibeEasy's Project database capability authorizes the app to use persistent shared server-side data.
Enabling the capability alone does not edit this Project and does not create a Live database.
```

Give starter-relevant examples:
```text
Basic: saved records/shared application state
Website: persisted form submissions/content-backed records
Game: leaderboard/cloud saves/progression
```

Distinguish:
```text
localStorage = one-browser convenience state
DB = shared authoritative server-side state
```

### 2. Before you edit source

Require the agent to:
```text
1. inspect current Project database_enabled state
2. if false, call projects.database.enable
3. inspect package.json, wrangler config, server/env code and migrations before changing anything
4. if canonical DB support already exists, extend/reuse it instead of adding a second setup
5. if source is partially configured, reconcile the existing setup rather than reinitializing it
```

Explicitly forbid:
```text
duplicate DB bindings
second ORM/migration system
blind replacement of customized config
automatic conversion/import of localStorage/browser data
```

### 3. Canonical package additions

For Basic/Website/Game database recipes pin:
```text
dependencies:
  drizzle-orm = 0.45.3

devDependencies:
  drizzle-kit = 0.31.11
```

These are the exact compatible stable versions selected for the new starter recipes.
Task-311 research found npm ORM `latest` now at 0.45.4; retain the approved,
installable 0.45.3 recipe pin. Kit `latest` remains 0.31.11.

Do not use floating `latest`, RC, beta or Drizzle 1.0 prerelease packages.

Add package script:
```json
"db:generate": "drizzle-kit generate"
```

Do not add dotenv, remote D1 drivers or provider-management SDKs.

Current official references:
- https://orm.drizzle.team/docs/get-started/d1-new
- https://www.npmjs.com/package/drizzle-orm?activeTab=versions
- https://www.npmjs.com/package/drizzle-kit?activeTab=versions

### 4. Canonical Wrangler DB binding

The guide must show this exact application-source shape:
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

Explain:
```text
DB is the only supported application database binding name.
remote must remain false in generated source.
migrations_dir must be migrations.
database_id/name are local source placeholders; production identity is platform-owned.
```

Do not tell agents to put production D1 UUIDs in source.

Cloudflare currently supports `migrations_dir`; VibeEasy's localD1Fingerprint further requires exactly one local `DB` binding, no remote=true entry, and migrations_dir=migrations.

Official reference:
- https://developers.cloudflare.com/workers/wrangler/configuration/

### 5. Canonical Drizzle config

The guide must show exactly:
```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
});
```

Filename:
```text
drizzle.config.ts
```

Do not configure D1 HTTP credentials, Cloudflare account IDs, API tokens or remote database access.

### 6. Canonical schema and runtime access

Each starter-specific guide must name the exact file paths used by that starter.

#### Basic

Required recipe shape:
```text
src/server/db/schema.ts
src/server/env.ts → Bindings includes DB: D1Database
Hono route/server code → drizzle(c.env.DB)
```

Use:
```ts
import { drizzle } from "drizzle-orm/d1";
```

#### Game

Required recipe shape:
```text
src/server/db/schema.ts
server Env binding includes DB: D1Database
Hono server/feature endpoint → drizzle(c.env.DB)
```

Gameplay code/canvas must not access DB directly.
Shared authoritative persistence goes through the Worker API.

#### Website

Required recipe shape under Astro 6 + Cloudflare:
```text
src/server/db/schema.ts
server-only Astro endpoint/action code
Cloudflare runtime binding via import { env } from "cloudflare:workers"
drizzle(env.DB)
```

Use the current Astro 6 Cloudflare runtime mechanism, not the obsolete Astro.locals.runtime.env pattern.

Official reference:
- https://docs.astro.build/en/guides/integrations-guide/cloudflare/

Never import `cloudflare:workers` DB bindings into prerendered/client code.

### 7. Design the real schema before generating a migration

State explicitly:
```text
Do not create an empty migration merely because database capability was enabled.
Do not create a placeholder table.
First design the schema required by the actual feature.
```

Give examples only as examples:
```text
saved_projects
form_submissions
leaderboard_entries
```

The recipe must tell the agent to integrate schema into the existing product model rather than copying an example table blindly.

### 8. Generate and review migrations

Required sequence:
```text
edit src/server/db/schema.ts
→ corepack pnpm db:generate
→ inspect generated migrations/*.sql
→ inspect migrations/meta/
→ commit schema + SQL + metadata together
```

Rules:
```text
already-applied migration files are immutable
do not rename/reorder/remove applied migrations
do not hand-edit Drizzle metadata
no data-import migration from Working/browser state
```

Document VibeEasy production migration limits that apply at the time the starter is authored.

At minimum under the current beta contract:
```text
new ordinary tables are supported
indexes are supported only under the current production migration policy
alter/drop/rename/data migrations are not beta release primitives
```

Require the starter implementation agent to copy the current authoritative wording from `docs/app-standard.md` / deployment migration docs rather than stale prose.

### 9. Development behavior

Explain the VibeEasy path:
```text
after source gains canonical DB config + migration:
→ workspace.ensure detects the DB fingerprint
→ VibeEasy applies pending local migrations
→ DB is persisted outside source
→ DB-backed checkpoints capture a logical development snapshot
```

Do NOT instruct VibeEasy agents to manually run remote/provider D1 creation.

For standalone non-VibeEasy development, the guide may show:
```bash
corepack pnpm exec wrangler d1 migrations apply DB --local
```

and must label it standalone-only.

### 10. Production behavior

State exactly:
```text
Do not run wrangler deploy.
Do not run wrangler d1 create.
Do not use Cloudflare account/API credentials from the workspace.
```

VibeEasy owns:
```text
first production D1 lazy provisioning
exact migration application
DB binding injection
candidate publication
activation
```

Development rows are never implicitly copied to Live.

Enabling the Project DB capability without adding canonical DB source still creates no production D1.

### 11. Feature implementation pattern

The guide must tell the agent to implement the requested feature through normal server boundaries after adding DB:
```text
browser/game/site input
→ validated server endpoint
→ Drizzle/D1
→ validated result
```

Do not expose DB directly to browser code.

Do not add generic CRUD/repository abstractions solely because DB was enabled.

### 12. Verification checklist

Every starter guide ends with this checklist, adapted only for framework commands/paths:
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

## E. AGENTS.md effect — exact high-signal guidance

Basic, Website and Game `AGENTS.md` files remain lightweight.

Add exactly one short section named:
```text
## Database capability
```

It must communicate these four rules, in equivalent concise wording:
```text
- This starter begins without database source. If a feature needs shared server-side persistence, inspect the Project's `database_enabled` state and call `projects.database.enable` first when disabled.
- Enabling the capability changes Project permission only; it does not edit source or create a Live database.
- Before adding persistence, read `docs/database.md` and integrate that starter-specific recipe into the current source. Reuse any existing DB setup; do not add a second binding, ORM, or migration system.
- Never create remote D1 resources or deploy with Wrangler from the workspace. VibeEasy owns Working persistence/checkpoints and Live D1/migrations/publication.
```

Keep this section roughly 6–10 lines.

Do not copy the full recipe into AGENTS.md.
Do not expand AGENTS.md into a platform architecture manual.

## F. README effect

Each DB-less starter README gets only a concise cross-link under its persistence/data guidance:
```text
For shared server-side persistence, enable the Project database capability and follow `docs/database.md`.
```

README must not duplicate the recipe.

## G. MCP/database-enable discoverability

Update the existing `projects.database.enable` tool success/next-action wording so it says, in substance:
```text
Database capability enabled. No source files were changed.
If this Project contains docs/database.md, read it before adding the DB binding/schema/migrations.
```

The tool MUST still perform no source read/write and no Sandbox wake.

Do not make the tool inspect whether the file exists; the model can inspect source normally.

Update the `project.database_not_enabled` recovery guidance equivalently.

## H. Trust / source ownership

`docs/database.md` is ordinary generated customer source and may later be edited by the user/agent.

VibeEasy runtime correctness must never depend on the text being present.

The platform continues to enforce DB capability and canonical DB source through Project state + localD1Fingerprint, not by trusting recipe documentation.

## I. Research requirements

Before implementation re-check:
```text
drizzle-orm selected stable pin = 0.45.3 (registry latest now 0.45.4)
drizzle-kit selected stable pin = 0.31.11
current Drizzle D1 import/config guidance
current Cloudflare D1 Wrangler binding fields
current Astro 6 Cloudflare runtime binding access
```

If one selected package version is no longer installable/compatible in the repository's current pinned stack, stop and create a narrow dependency decision task rather than silently choosing an RC or different ORM.

## Goal

Establish one durable, precise recipe contract so agents can add DB to already-customized DB-less Projects without source injection and without re-deriving VibeEasy's D1/Drizzle conventions from memory.

## Required context

Read current:
```text
AGENTS.md
docs/task-authoring.md
tasks/TEMPLATE.md
docs/app-standard.md
docs/agent-interface.md
tasks/279-optional-application-database-plan.md
tasks/283-project-database-enable-api.md
tasks/285-optional-database-acceptance.md
tasks/286-starter-family-expansion-plan.md
tasks/287-basic-starter-source.md
tasks/291-website-starter-source.md
tasks/293-game-starter-source.md
apps/platform/src/sandbox/local-d1.ts
templates/app/drizzle.config.ts
templates/app/wrangler.jsonc
templates/app/src/server/db/schema.ts
```

## Implementation playbook

### Milestone 1 — durable recipe standard

Create `docs/generated-app-database-recipe.md` containing the exact generated-file contract above and current official-source research record.

### Milestone 2 — agent discoverability

Update canonical `projects.database.enable` success/recovery guidance to point to `docs/database.md` when present, without reading/editing source or waking compute.

### Milestone 3 — starter-task conformance proof

Verify Tasks 287/291/293 explicitly require:
```text
docs/database.md
AGENTS.md Database capability section
README cross-link
starter-specific exact runtime recipe
```

Do not implement the starter files in Task 311 itself.

## Verification ladder

Focused:
```text
docs:check
MCP/tool description/content tests affected by wording
project.database_not_enabled next-action tests
```

Repository:
```bash
corepack pnpm check
```

No cloud/provider deployment is required for Task 311.

## Acceptance criteria

- [x] durable authoring standard `docs/generated-app-database-recipe.md` exists;
- [x] it specifies all 12 mandatory `docs/database.md` sections above;
- [x] exact compatible Drizzle package pins and current registry discrepancy are recorded;
- [x] canonical DB binding + Drizzle config are explicit;
- [x] Basic/Game Hono and Website Astro runtime access patterns are explicit;
- [x] migration design/generate/review rules forbid placeholder migrations;
- [x] Working/Live ownership and no-manual-Wrangler rules are explicit;
- [x] exact lightweight AGENTS.md Database capability guidance is defined;
- [x] README cross-link rule is defined;
- [x] database-enable/recovery model-visible guidance points agents to the recipe without source side effects;
- [x] Tasks 287/291/293 are wired to require recipe conformance;
- [x] full deterministic gate passes.

## Stop condition

Stop when the recipe standard and discoverability path exist. Do not create Basic/Website/Game source or a source-scaffold MCP tool.

## Non-goals
```text
No automatic source injection
No projects.database.scaffold tool
No multi-file patch engine
No generic recipe framework
No DB provider choice
No empty/placeholder migration
No database disable/delete
No Basic/Website/Game implementation
```

## Completion report
```text
Durable recipe doc:
Drizzle pins/research:
Canonical binding/config:
Basic runtime recipe:
Website runtime recipe:
Game runtime recipe:
Migration rules:
AGENTS section:
README rule:
MCP/recovery guidance:
Starter-task wiring:
Tests:
Full gate:
Deviations:
```
## Related optional authentication recipe

[Task 319](319-optional-authentication-recipe-plan.md) coordinates an optional auth recipe after this DB standard. [Task 321](321-authentication-capability-recipe-standard.md) defines docs/auth.md for compatible Basic/Website/Game source. Authentication needs DB first and an explicit Accounts capability; Task 320's enable operation remains blocked until separately approved. This DB recipe does not imply auth is supported for non-App Projects.

## Implementation evidence — 2026-10-08

- Durable recipe doc: [generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)
  owns all twelve ordered sections, exact package/binding/config shapes, actual
  feature schema design, migration review/immutability, Working/Live ownership,
  server validation/local-D1 test pattern and the final checklist.
- Runtime recipes: Basic uses `src/server/env.ts` / `drizzle(c.env.DB)`;
  Game names its authored Env/endpoint and uses the same Hono boundary;
  Website uses server-only Astro 6 `cloudflare:workers` / `drizzle(env.DB)` and
  on-demand endpoints. Website pins and actual endpoint/type tests remain owned
  by its source task; no unimplemented Website support is claimed here.
- Drizzle pins/research: registry queries confirmed 0.45.3 / 0.31.11 installable;
  ORM latest is now 0.45.4, so the standard explicitly retains the selected
  compatible pin. Official Drizzle D1/generate, Wrangler configuration and Astro 6
  Cloudflare migration guidance are linked in the durable research record.
  Upstream RC/remote quickstart instructions do not override local stable source.
- Canonical binding/config: one `DB`, `remote=false`, local placeholders,
  `migrations_dir=migrations`; credential-free SQLite Drizzle config. Production
  migration policy mirrors current app-standard limits and same-migration indexes.
- AGENTS/README: short Database capability section and one recipe link defined;
  no recipe duplication or default database source. Tasks 287/291/293 already
  required these; each now links the durable standard directly. No starter source
  or immutable artifacts changed.
- MCP/recovery: description, canonical discovery manifest, model-visible success
  and canonical `project.database_not_enabled` detail point conditionally to
  `docs/database.md`. Existing ProjectResource schemas, scope, consequence,
  retry and machine next action remain unchanged. No file-existence inspection.
- Engineering evidence: authoritative ProjectsService/PostgreSQL conditional
  enablement path reused unchanged; modern/legacy real PostgreSQL tests verify
  authorization, concurrent convergence, unchanged source/runtime generation,
  zero Sandbox calls, provider fetches, DB/checkpoint/deployment effects.
  Customer recipe text remains untrusted source, never runtime authority.
  No new config, provider resources or cleanup paths.
- Focused tests: docs and architecture passed; 13 contract error tests and
  47 MCP/REST tests passed. Corrected discovery/enablement integration passed
  3 selected cases (14 unselected). Scoped Biome and diff whitespace checks passed.
- First failure: initial restricted integration attempt could not access Docker;
  the unchanged approved local-runtime run passed. Initial full gate then rejected
  the stale database-enable manifest description (450 integration cases passed,
  one failed); updated its authoritative manifest wording and focused discovery
  passed before the required fresh full rerun. No assertions, coverage, runtime
  bounds or retry policy were weakened. First failure retained in
  `/private/tmp/vibeeasy-311-check.log`; focused final evidence in
  `/private/tmp/vibeeasy-311-integration-final.log`.
- Full gate: fresh `corepack pnpm check` passed 27/27 tasks, zero cached,
  1,777 tests in 2m51.354s. Evidence: `/private/tmp/vibeeasy-311-check-final.log`.
  Existing repository Biome warnings remain non-fatal; changed TypeScript passed
  scoped Biome without diagnostics.
- Provider/cloud/AX: no hosted/provider mutation required or executed; existing
  real SDK modern/legacy discovery guard and enablement cases provide local AX
  contract proof. No optional-auth enablement or starter implementation included.
- Docs impact: new recipe owner; docs index, app-standard and agent-interface
  updated and linked; docs checker includes the new active document. Starter-task
  wiring updated in the same change.
- Debug residues: no temporary probes/bypasses/config changes or scratch files
  in the worktree. Private local validation logs intentionally retained as evidence;
  test-owned resources used existing teardown. Final tracked/untracked audit
  contains only the intended implementation, regression tests, docs and task edits;
  no owned resource cleanup remains unresolved. Final docs/diff checks passed
  after completion bookkeeping; no product/test changes followed the full gate.
