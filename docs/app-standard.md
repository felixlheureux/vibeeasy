# VibeEasy Application Standard (v1)

This document describes the customer application shape **actually supported today**.
New Projects default to immutable App v1, authored from [`../templates/app`](../templates/app)
and retained independently in the Platform registry. Supported template families are App, Basic, Website and Game.
Task 350 replaced the unused App v1 descriptor after authorized development Project cleanup; future authoring changes never alter an existing Project's selected source.

## Goals

The v1 standard favors explicit, stable primitives that coding agents can inspect, modify, debug, test, and recover without framework magic.

The current starter is one full-stack Cloudflare application:

```text
React SPA
   │
   ├── static assets via Cloudflare Workers Assets
   │
   └── /api/*
        ↓
      Hono Worker
        ↓
      D1 + Drizzle
```

There is no separate frontend/backend deployment unit in the v1 starter.

## Supported stack

| Concern | Current v1 choice |
| --- | --- |
| Language | TypeScript |
| Frontend | React 19 |
| Dev/build | Vite |
| Cloudflare integration | `@cloudflare/vite-plugin` |
| Server | Hono on Cloudflare Workers |
| Database | Cloudflare D1 (SQLite) |
| Database query/schema layer | Drizzle ORM / Drizzle Kit |
| Package manager | pnpm 12.5.1 via Corepack; Node.js 24.x for development and builds |

App authoring includes TanStack Router/Query/Form, Zod, Tailwind v4, source-owned
shadcn/Base UI primitives and Better Auth email/password authentication. Hono RPC,
`@vibeeasy/sdk`, SSR, React Server Components and a platform DSL are not included.
Published App v1 includes Better Auth email/password signup, login, sessions and user-owned Notes. Registration policy is application-owned; the baseline enables ordinary signup.
Working and Live keep separate users, databases, sessions and keys. Application cookies use the `vibeeasy-app` prefix so the preview boundary can preserve them while stripping platform Better Auth credentials. Cookies remain host-only.

## App authoring foundation

`templates/app` preserves the same React/Vite/Cloudflare/Hono/D1/Drizzle runtime,
strict development port, local D1 persistence, migrations, health, asset routing
and development-only Working bridge. Its browser entry is `src/client/main.tsx`,
with composition in `src/client/app/app.tsx`, reusable components under
`src/client/components/`, and Hono composition/feature routes under `src/server/`.
There is no historical test-only `src/App.tsx` indirection in this source.

Tailwind v4 is integrated through `@tailwindcss/vite`. Source-owned shadcn
`base-nova` Button/Input primitives use Base UI; Label and the neutral Card surface
use native HTML. Only the used primitives are retained. `components.json` points
future component generation at the client aliases and global CSS.

`src/client/styles/theme.css` owns the semantic OKLCH colors, radius and offline
system font stack; `globals.css` maps those variables to Tailwind utilities.
Native system appearance selects light/dark tokens, without a runtime theme
editor. The replaceable geometric mark lives in `components/app-logo.tsx` and
`public/favicon.svg`. No VibeEasy brand assets or external fonts/images are used.
These primitives are owned source, not a required visual identity: applications
can replace tokens, variants and composition without retaining dashboard chrome.

The App authoring source has one removable Notes reference feature. File-based
TanStack Router routes own URL composition under `src/client/routes/`; the Vite
plugin generates `src/client/routeTree.gen.ts`, which must never be hand-edited.
The app provider owns one QueryClient and Router. TanStack Query owns server
state, retaining default three read retries, zero staleTime, five-minute inactive
gcTime and stale-read refetch on focus/reconnect. Mutations never automatically
retry. Feature query options/keys have one owner; same-origin reads consume the
Query AbortSignal.

TanStack Form owns note input and uses the shared app-owned Zod contract. The
server independently parses JSON and validates that contract before a parameterized
Drizzle D1 insert. Shared response schemas validate both server output and client
JSON. Successful writes invalidate/refetch the Notes query; the rendered list
comes from that authoritative read, without optimistic updates or another cache.
The authoring Notes schema has a required indexed foreign key to Better Auth's
user. Both list and create resolve the server session; unauthenticated requests
return 401, reads filter by user and writes assign ownership on the server.
Ownership is absent from browser inputs and response DTOs. Query keys include
user identity and login/logout cancel private reads and clear caches.

Note text is trimmed and limited to 500 characters. List reads select the newest
100 rows at the database boundary; the UI names this limit without pagination.
Request bodies are limited to 4 KiB. The common browser API transport drains
success bodies under 256 KiB and error bodies under 4 KiB, then parses schemas.
Errors carry only fixed app-local codes; the browser maps validated codes to
owned wording, never provider bodies, SQL or exception details. An uncertain
write acknowledgement retains the input and asks the user to inspect refreshed
notes before another submission.

The App package owns `pnpm check`: typecheck, focused tests, then the production
Vite build. `pnpm test` runs separate Vitest Worker and jsdom client projects.
Worker tests use `@cloudflare/vitest-plugin`, committed migrations and an actual
local D1 binding; client tests use Testing Library and controlled HTTP responses.
No hosted provider credentials or monorepo scripts are required. `pnpm db:generate`
continues to generate committed Drizzle migrations. The App README documents
development paths, design freedom, runtime assumptions and application-user
authentication; its lightweight AGENTS.md maps agents to the same source owners.
The immutable catalog retains exact App v1 files, digest and initial Git revision.
The App package declares its own dependencies and standalone frozen lockfile;
it never imports private monorepo UI or platform packages.


## Application-user authentication

App source pins Better Auth 1.7.7 and its Drizzle adapter 1.7.6. One server
`createAuth(env, request)` factory uses Drizzle SQLite over DB with native relations, the
exact admitted request origin as base URL and sole trusted origin, and database-backed
rate limiting. Better Auth owns passwords and host-only HttpOnly sessions;
Working and Live have separate users, databases and keys. Provider logging and
telemetry are disabled; native joins avoid the pinned fallback exception logger.
Exceptions propagate to one safe Hono error owner; auth errors use fixed codes
and UI wording without credential/provider details. Auth ingress has a 4 KiB cap.

`/login` supplies email/password login; `/` waits for session truth before private
Notes or navigation to `/login`. The shell exposes logout. Auth mutations do not
retry. The [source/version distinction](#application-authentication-source-and-retained-versions)
records ordinary signup and the authorized development source replacement. The [retired protocol](archive/app-internal-accounts-v1.md) is historical reference only.

Wrangler declares only `BETTER_AUTH_SECRET` in `secrets.required`. During Vite
serve, `VIBEEASY_APP_ORIGIN` is required and projected explicitly through
Cloudflare `config.vars`. No broad process environment import or managed secret
files are used. Build requires neither auth input and never embeds a Working
origin; the Live publisher supplies exact runtime bindings. The initial authoring
migration includes auth/plugin/rate-limit tables and user-owned Notes. Its
pre-use regeneration exception never authorizes rewriting applied migration history.

### Exact local development authentication

Vite serve projects the fixed `VIBEEASY_APP_LOCAL_ORIGIN` capability for
`http://127.0.0.1:5173`. Managed startup supplies that same fixed canonical origin
without requiring preview coordinates.
`packages/config/src/development-app.ts` owns the port/origin; immutable packaging
copies that module into standalone App source with parity proof. The auth/session
factory first validates the direct origin/Host and corroborating forwarded
headers. Unknown hosts,
ports, origins, forwarded values and callbacks fail closed. Each request trusts
only its effective origin; Better Auth's static string baseURL determines Secure
cookies for HTTPS and ordinary host-only HttpOnly SameSite=Lax cookies for local
HTTP. CSRF remains enabled. No wildcard or broad trustedProxyHeaders inference.

Local Chromium uses the running Working application, D1 and Working key. Managed
role input identity advances to `working-v4`; a prior preview-origin role retires
before local readiness. The current immutable artifact retains the old preview-proxy
branch until Task 510 removes it and republishes matching authoring/bundled bytes.
Live receives no local capability, requires its exact configured HTTPS origin and
refuses loopback. Task 513 owns the coherent hosted removal rollout.

App remains v1 by human direction. The additive catalog replacement locks Project
writes, requires zero active or archived App references and checks the exact prior
descriptor before replacing it. The previous exact artifact remains resolvable.
Existing Project source, migrations, sessions and data are never silently upgraded.
For an authorized old-Project adaptation, inspect its serving auth/Vite source and
apply only the request-aware factory/session calls and fixed serve-only projection,
then prove both origins and negative cases. Image rollout, ensure and recovery
never make that edit; incompatible or fenced source remains blocked.

## Current project structure

```text
app/
├── src/client/           # app providers, routes, features, components, API, styles
├── src/server/           # Hono composition, routes and Drizzle/D1
├── src/shared/contracts/ # app-owned Zod inputs/responses
├── tests/                # Worker/D1 and client verification
├── migrations/
├── public/
├── vite.config.ts
├── working-app-bridge.ts
├── wrangler.jsonc
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── README.md
└── AGENTS.md
```

`src/client/main.tsx` owns browser startup; `src/client/app/app.tsx` composes
Router/Query.

## Development runtime contract

The Sandbox runs the starter with:

```text
cwd  = /workspace/project
argv = pnpm dev --host 0.0.0.0 --port 5173
port = 5173
```

The starter's Vite config uses React plus Cloudflare's Vite plugin, binds to `0.0.0.0:5173`, and requires that exact port. Vite owns HMR. VibeEasy edits files and proxies the development server; it does not implement its own HMR protocol.

App, Basic and Game's `working-app-bridge.ts` Vite plugin injects one virtual client module
only when serving development with the platform-supplied
`VIBEEASY_DASHBOARD_ORIGIN`. This non-secret origin derives from `DASHBOARD_URL`;
it is never inferred from browser input. The guarded `import.meta.hot` listeners
report only fixed connection/update/reconnect/error states through exact-origin
postMessage, with no customer/error content or extra dependency. The plugin does
not participate in production builds. Existing Project source is not automatically modified.

## Worker and asset contract

The current Worker entry point is:

```text
src/server/index.ts
```

The starter exposes `/health` and `/api/*` through Hono. Cloudflare Workers Assets serves the SPA and uses `single-page-application` fallback semantics. Worker-first routing includes `/api/*` and `/health`.

Production health is a read-only `GET /health` returning HTTP 200, JSON content type and exactly `{ "status": "ok" }`, within a fixed 1 KiB protocol bound. It must not redirect or mutate data. Platform calls the exact published candidate through its internal dispatch binding, with no caller headers, cookies, credentials or routing props. Health is readiness evidence, not ownership; the publication receipt proves candidate provenance.

The standard D1 binding name is:

```text
DB
```

Drizzle initializes against `c.env.DB`. D1 migrations live under `migrations/`.

Development uses Cloudflare's local D1 simulation. VibeEasy passes
`VIBEEASY_D1_PERSIST_PATH=/workspace/.vibeeasy/d1` to the dev server, and the
Vite plugin uses that path for local state. The path is outside the Git source
checkout. Workspace ensure applies committed SQL migrations through
`wrangler d1 migrations apply DB --local --persist-to=/workspace/.vibeeasy/d1`
before reporting ready. A config or migration change causes ensure to check
and apply pending migrations again without clearing existing rows. Before
changing dependencies or local D1 state, ensure stops the canonical dev server
and waits for it to exit. Explicit `start_development_process: true` starts a fresh
server after successful preparation; ordinary ensure leaves it stopped;
an unchanged fingerprint keeps the healthy server running. Failed preparation
leaves the workspace unavailable until a later ensure converges it. Ordinary
development does not provision or contact a remote D1 database. A checkpoint
persists the exact source revision with a verified logical D1 snapshot. After
physical Sandbox replacement, cold preparation restores that pair before
migrations and the dev server start. Local source and DB changes made after
the checkpoint are disposable. An expected snapshot that is missing or corrupt
blocks readiness; it never becomes an empty database silently.

### Checkpoint-portable development D1 subset

Development DB checkpoints store a Wrangler logical SQL export. The beta
recovery contract covers ordinary D1 tables, indexes, and triggers with values
that round-trip through Wrangler export and local SQL import. INTEGER values
within JavaScript's safe integer range (−9,007,199,254,740,991 through
9,007,199,254,740,991) are supported. Store larger exact identifiers as TEXT.

Virtual tables, including FTS5, are not checkpoint-portable. A checkpoint
rejects a local DB containing one before publishing a recoverable snapshot;
ordinary local application use of the feature is unaffected. Cloudflare also
warns that export can lose precision for large numeric values. The beta
checkpoint path does not scan customer rows for unsafe integers, so exact
recovery of numbers outside the safe integer range is not guaranteed. The
snapshot SHA-256 verifies the exported SQL bytes, not semantic equivalence to
an arbitrary original SQLite database. See [Cloudflare's D1 import/export
limitations](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

## Source and deployment expectations

New Projects materialize a retained immutable starter artifact into local Git on `vibeeasy/dev`, without a required remote. Later edits do not change that template artifact; checkpoints persist Project source through DirectoryBackup/R2 and PostgreSQL. GitHub has no Project source role. Production builds restore the release checkpoint's exact DirectoryBackup source into fresh deployment-owned compute and never depend on mutable state from the interactive Sandbox.

The starter lockfile and pnpm workspace settings are product artifacts. Dependency installation should use the committed lockfile with frozen installs. The workspace settings approve only the build scripts needed by the starter and use a 60-minute release age so the current Cloudflare dependencies remain installable.


## Production build contract

Production uses Node.js 24 and pinned pnpm 12.5.1. The committed package must declare
that package manager and Node `24.x`, with `build` equal to `vite build`. The platform
runs a frozen-lockfile install and `pnpm exec vite build`; callers cannot choose a
command. The image prefetches the starter's package store and registry policy
metadata. Native acceptance installs offline; deployed builds permit registry
access for other committed dependencies. Frozen install never updates the lockfile.

The supported output is `dist/client/` (including `index.html`) plus one Worker
output directory containing `index.js` and Vite's generated `wrangler.json`.
Regular module/asset bytes and compatibility date/flags enter the internal artifact;
customer binding/provider coordinates and absolute config paths do not. Symlinks,
hardlinks, unsafe paths, missing output and oversized artifacts fail closed. The
publisher must supply platform-owned production bindings; generated config cannot
select them. Build code runs as an unprivileged user without control-plane secrets,
source Git metadata or writable platform tooling. Logs are drained under byte bounds
and do not enter generic telemetry. One absolute deadline covers restore, install,
build, collection/storage and owned cleanup.

## Production migration contract

DB-less starter authors follow the
[database recipe standard](generated-app-database-recipe.md) for opt-in source
integration and concise agent discovery. It does not provision resources or
change existing immutable templates.

Source-only release checkpoints require no `migrations/` directory and carry an empty migration manifest. Database and migrate remain visible as skipped steps. DB-backed checkpoints require the canonical migration directory even for an empty manifest.

Production schema migrations use only the release's exact ready checkpoint and
verified DirectoryBackup source. The platform reads top-level regular files named
`NNNN_lowercase_name.sql` in `migrations/`, in numeric order. Sequence numbers must
be unique. Drizzle's inert `migrations/meta/` directory is allowed; nested SQL,
symlinks, hard links and uncommitted migration bytes are rejected. The fixed limits
are 256 files, 256 KiB per file and 1 MiB total, measured in UTF-8 bytes.

Beta migrations may create new ordinary tables and indexes on tables created in
the **same migration**. SQLite's authorizer enforces this subset before provider
access. Alter/drop/rename, indexes on older tables, triggers/views/virtual tables,
data inserts/updates/deletes, PRAGMA, ATTACH and arbitrary expressions/functions
are unsupported. This deliberately conservative expand-first policy preserves
the still-active application's existing schema during a failed or superseded
release. Application authors remain responsible for query/API compatibility and
resource costs; schema permission alone does not prove application compatibility.

The trusted runner uses pinned official `cf` migrations against the exact
Project-owned D1 UUID, with the default `d1_migrations` ledger. Customer config,
package scripts and development DB snapshots are never execution inputs. Applied
migrations are immutable: changing/removing/reordering an applied file is drift,
not an instruction to repair or roll back production. PostgreSQL retains ordered
checksums and checkpoint/backup provenance, without SQL bodies. Partial failure
does not roll back earlier migrations. A lost result requires ledger inspection;
an unresolved or partial apply retains a durable fence and needs explicit
reconciliation rather than automatic replay. Development rows are never imported.

## Production binding contract

DB-backed production publication uses the Project's persistent production database through
exactly one platform-owned `DB` binding. The internal capability requires completed
migration readiness for the deployment's exact checkpoint and expected manifest.
Customer Wrangler configuration cannot select a production database, override
`DB`, or preserve a prior candidate's database binding. Upload metadata explicitly
replaces bindings and the provider settings must verify the intended identity.
Development `DB` remains local and its rows are never imported into production.
Publication and activation reuse this exact binding capability. Source-only candidates include only ASSETS and must verify DB absence; retained production D1 data/ownership is preserved for later DB-backed releases.

## Database growth path

Standard v1 is explicitly D1/SQLite. A future move to managed PostgreSQL is a real database-engine migration involving schema/query/data compatibility and cutover. It is not a transparent provider toggle.

Do not add a generic database abstraction solely to pretend D1 and PostgreSQL are interchangeable.

## Keeping this standard current

Any change to these starter properties requires reviewing and, when affected, updating this document in the same change:

```text
package dependencies
file/directory conventions
dev command or port
Worker entry point
Cloudflare bindings/assets behavior
D1/Drizzle conventions
build/deployment assumptions
```

Future design ideas belong in `dicussions/` or a task until the executable starter supports them.

## Application authentication source and retained versions

The current `templates/app` authoring source enables ordinary Better Auth
email/password signup through the source-owned `PUBLIC_SIGNUP_ENABLED` policy.
The first registrant has no administrator role, Project ownership or verified-email
claim. Session-protected Notes are owned by each user; logout clears private client
caches. Setting the policy to false closes both the signup form and direct API while
retaining existing sign-in. The App cookie namespace, exact runtime origin/secret,
CSRF protections, database rate limiting and safe error boundaries remain required.
Email verification and password recovery are optional Better Auth extensions that
require an application delivery integration; the baseline configures neither.

This source has a fresh database baseline without custom first-user/recovery tables,
internal provisioning endpoints or the admin plugin. It must not be applied as an
upgrade to an existing database. By explicit human direction, Task 350 keeps App at v1, removes old development Projects and their owned resources, and replaces the obsolete App artifact through a zero-reference guarded additive catalog migration. Applied migration history and the auth root remain unchanged. Tasks 348–349 retired dashboard/Platform administration; Task 350 also removes unused legacy candidate-verifier inspection after cleanup. Revised Task 310 owns hosted signup/login and persistence acceptance.

### Authentication responsibilities

VibeEasy owns the shipped authentication foundation, runtime isolation, stable
per-environment secret/origin projection, source/database persistence and exact
releases. Application owners and their agents own source modifications, business
authorization, registration policy, dependency maintenance and optional verification
or recovery delivery. Keep the tested safeguards when customizing the application.

## Basic authoring source

[`templates/basic`](../templates/basic) is a standalone lightweight React/Vite/Hono
source package, retained as immutable Basic v1 in the Platform registry. Explicit
`basic` selection starts with database and Accounts capabilities disabled. App
remains the default; retained artifacts and existing Projects are unchanged.

Basic has a one-screen temperature converter using transient React state, one
source-owned Base UI Button, used Lucide icons and Tailwind v4 semantic theme
colors. Its shared Zod contract also validates a read-only `/api/convert` example;
the UI computes locally. It has no D1/Drizzle/migrations, authentication,
TanStack or Zustand baseline. Browser storage, if added, is one-browser
convenience rather than authoritative/shared persistence.

Basic retains strict port 5173, Cloudflare Vite, exact `/health`, Worker-first
`/api/*` and SPA assets, and the development-only Working HMR bridge. The server
entry is `src/server/index.ts`, client entry `src/client/main.tsx`, and binding
owner `src/server/env.ts`. Its standalone lockfile and `pnpm check` cover
typecheck, real local Worker and Testing Library tests, then `vite build`.
The [database integration guide](../templates/basic/docs/database.md) follows
the canonical capability-first recipe without dormant database dependencies.
Source-only checkpoints and releases reuse the standard Vite production path;
database and migrate steps are skipped and candidates have no DB binding.
Hosted Working/HMR, physical recovery and Live proof lives in
[`basic-template.cloud.test.ts`](../tests/cloud/basic-template.cloud.test.ts).

## Supported Astro production source

The production builder additionally supports `astro-cloudflare-v1`, used by
Website v1. App remains the default and Basic retains the Vite profile.
Source must commit a frozen lockfile, `packageManager: pnpm@12.5.1`, Node
`24.x`, exact `build: astro build`, Astro 6.4.8, `@astrojs/cloudflare` 13.7.0
and Wrangler 4.147.0. The adapter's Cloudflare Vite dependency is pinned to
1.57.0 through the source-owned pnpm override, matching supported Wrangler.
`astro.config.mjs` exports a Cloudflare adapter configuration with static
output and default output directories; individual endpoints can use
`prerender = false`. Node, Netlify and Vercel adapters and server output mode
are unsupported. The required output includes `index.html` and a Worker.
The fixture selects the adapter's supported `prerenderEnvironment: node` for
static-page generation inside build compute; on-demand routes still compile to
Cloudflare workerd. No Node server adapter or separate runtime is introduced.

The profile allows only the `nodejs_compat` flag and the standard ASSETS
configuration. Extra generated bindings, vars and provider settings fail closed;
configuration cannot select production resources. Disable Cloudflare's default
Images/KV provisioning in source (the retained fixture uses passthrough images
and an unused memory session driver). This is no durable session capability.
Builds execute the trusted framework binary with an immutable config validator,
never arbitrary package scripts, and frozen installation disables hooks.
The [retained fixture](../tests/fixtures/astro-cloudflare/package.json) proves
static assets and an on-demand health endpoint through the same artifact shape.

## Website authoring source

[`templates/website`](../templates/website) is a standalone static-first Astro 6
source package, retained as immutable Website v1. Explicit `website` creation
selects it with database and Accounts capabilities disabled. Astro 6.4.8 and
Cloudflare adapter 13.7.0 match the supported exact-source deployment build profile.
Ordinary pages prerender; `/health` is the sole on-demand JSON endpoint. No React,
Hono, authentication, D1 or Drizzle source is bundled. Tailwind v4 semantic tokens,
script-free navigation and local compile-time Astro Image output form a replaceable
public website foundation. Images and unused sessions require no production
Images/KV binding.

SiteLayout owns the document language/shell and Seo owns explicit per-page title,
description, canonical and social metadata. Only the platform's build-time
`VIBEEASY_PUBLIC_URL` supplies Astro.site. The official sitemap and prerendered
robots endpoint use that same origin. Without it, canonical/absolute social URLs
and sitemap are omitted, pages use noindex/nofollow and robots disallows crawling.
These hints do not replace private Working authorization. There is no invented
structured data or pretend contact form. Future persisted forms follow the
[twelve-section database recipe](../templates/website/docs/database.md), using
server-only on-demand Astro endpoints and direct `cloudflare:workers` environment
imports. Database enablement does not modify source or provision Live D1.

The package owns an independent frozen lockfile and `pnpm check`: Astro/type
validation, Node tests of actual isolated static builds/local workerd health,
and production build. Development uses strict port 5173 and Astro HMR. The retained artifact includes exact text and binary image bytes and a standalone
ignore policy for generated output. Hosted Working/HMR, source-only physical
recovery, canonical Live SEO and no-D1 proof live in
[`website-template.cloud.test.ts`](../tests/cloud/website-template.cloud.test.ts).

## Game authoring source

[`templates/game`](../templates/game) is standalone Phaser 4.2.1/TypeScript
source using the existing Vite/Cloudflare profile and a DB-less Hono Worker.
Explicit `game` creation selects immutable Game v1 with database and Accounts disabled. The
four-scene collect/dodge sample uses local generated textures and scene-local
Arcade Physics. Pure rules/input remain testable outside scene glue. Keyboard
arrows/WASD and simultaneous pointer buttons share normalized actions;
pause/restart clears held sources. Blur/hidden visibility pauses the gameplay
scene, timer and physics until explicit Resume. Phaser ScaleManager fits a fixed
world inside the responsive shell. The bootstrap waits for asynchronous HMR
teardown before creating its replacement and aborts outside DOM listeners.

Only a local best score persists per browser; no audio asset/fake mute, React,
authentication, D1/Drizzle, multiplayer or editor is bundled. The Worker exposes
read-only JSON `/health`; future specific APIs remain server-owned. Shared
leaderboard/cloud-save persistence follows the
[twelve-section Game database recipe](../templates/game/docs/database.md),
with DB access through validated Worker endpoints rather than canvas code.
The package owns a standalone frozen lockfile and `pnpm check` (types, pure
rules/input, real local workerd tests and production build). Hosted Working/Live gameplay, HMR, source-only recovery and no-D1 proof use
[`game-template.cloud.test.ts`](../tests/cloud/game-template.cloud.test.ts).
