# App

A full-stack web starter with a React browser UI, a Hono Worker API, and a D1 database. The removable Notes example shows a validated form, a typed API operation, a user-owned database write, and an authoritative query refresh. Better Auth owns application accounts and sessions. Replace it with your product.

## Quick start

Use Node.js 24 and the package's pinned pnpm through Corepack. Run commands from this directory:

```sh
corepack pnpm install --frozen-lockfile
VIBEEASY_APP_ORIGIN=http://127.0.0.1:5173 BETTER_AUTH_SECRET='replace-with-a-local-high-entropy-secret-of-at-least-32-characters' corepack pnpm dev
```

Open port **5173** locally, or the Project's Working preview in VibeEasy. VibeEasy prepares dependencies and applies committed local database migrations when starting the workspace. For a standalone checkout, apply migrations before starting development:

```sh
corepack pnpm exec wrangler d1 migrations apply DB --local
```

## Stack

| Concern | Owner |
| --- | --- |
| UI and styling | React, Tailwind CSS v4, source-owned shadcn components with Base UI primitives |
| Routing | TanStack Router, file-based routes |
| Server state | TanStack Query |
| Forms and validation | TanStack Form and Zod |
| API | Hono on Cloudflare Workers, same-origin browser client |
| Database | D1 (SQLite), Drizzle ORM and generated SQL migrations |
| Development and build | Vite with the Cloudflare plugin |
| Tests | Vitest, local Worker/D1 tests, Testing Library with jsdom |

## Project structure

| Path | Change here for… |
| --- | --- |
| [src/client/main.tsx](src/client/main.tsx) | Browser entry |
| [src/client/app/app.tsx](src/client/app/app.tsx) | Router and Query providers |
| [src/client/routes/](src/client/routes/) | Pages and the root layout |
| [src/client/features/notes/](src/client/features/notes/) | Example form, API calls and query options |
| [src/client/lib/api/client.ts](src/client/lib/api/client.ts) | Same-origin transport, response validation and safe errors |
| [src/client/components/](src/client/components/) | Editable UI primitives and placeholder logo |
| [src/client/styles/](src/client/styles/) | Semantic theme tokens and global CSS |
| [src/server/index.ts](src/server/index.ts) | Worker composition and health endpoint |
| [src/server/routes/](src/server/routes/) | Feature API handlers |
| [src/server/db/schema.ts](src/server/db/schema.ts) | Drizzle database schema |
| [src/server/env.ts](src/server/env.ts) | Worker binding types |
| [src/shared/contracts/](src/shared/contracts/) | App-owned request, response and error schemas |
| [migrations/](migrations/) | Committed generated SQL and Drizzle metadata |
| [tests/](tests/) | Client and Worker tests |
| [vite.config.ts](vite.config.ts), [wrangler.jsonc](wrangler.jsonc) | Development, Worker and asset configuration |

Keep browser code in `src/client`, Worker code in `src/server`, and browser-safe contracts in `src/shared`. Never import Worker secrets or database access into browser code.

## Common development paths

### Add or change a page

Edit `src/client/routes/index.tsx` for the home page and `__root.tsx` for the shared layout. Add file-based routes under `src/client/routes/`; put feature UI under `src/client/features/`. Vite generates `src/client/routeTree.gen.ts` during development/build. Do not edit that generated file. Use TanStack Router navigation for app routes.

### Add an API operation

Follow the Notes flow: define Zod request/response schemas in `src/shared/contracts/`, implement a handler under `src/server/routes/`, and mount it in `src/server/index.ts` under `/api/`. Validate input on the server independently of the form; return validated responses and safe app-owned error codes.

Call the existing `apiRequest` transport from a client feature API module. Keep Query keys/options with that feature, pass the Query AbortSignal to reads, and invalidate relevant queries after writes. Use TanStack Form with the shared Zod schema. Writes do not automatically retry; if acknowledgement is uncertain, inspect refreshed state before submitting again.

### Change the database

Edit `src/server/db/schema.ts`, then generate migrations:

```sh
corepack pnpm db:generate
```

Review and commit generated SQL and `migrations/meta/` alongside schema changes. Keep already-applied migrations unchanged. Access D1 through Drizzle using `c.env.DB` in Worker handlers. VibeEasy applies pending committed migrations during workspace preparation; a standalone checkout uses the local migration command above while the dev server is stopped.

Production currently accepts new ordinary tables and indexes on tables created in the same migration. Alter/drop/rename and data migrations are unsupported for releases; local D1 accepting SQL does not establish release compatibility. Design changes to remain compatible with the currently running application.

### Add a shadcn component

The existing [components.json](components.json) configures client aliases, global CSS and the Base UI style. For example:

```sh
corepack pnpm dlx shadcn@latest add textarea
```

Review generated source and dependency/lockfile changes, then adapt the component to your design. Avoid overwriting customized primitives. The [shadcn CLI guide](https://ui.shadcn.com/docs/cli) describes the command; no new initialization is needed.

### Change the design or theme

shadcn components are source-owned. They are a starting point for accessible behavior, not a required visual style. Freely change colors, typography, radius, spacing, shadows, composition, page structure and component variants to suit the requested product. Dashboards, cards and sidebars are optional; the Notes layout is replaceable.

Prefer semantic theme tokens in `src/client/styles/theme.css` for app-wide visual changes; `globals.css` maps them to Tailwind utilities. Light/dark colors currently follow system appearance. Edit variants under `src/client/components/ui/`, layout under `src/client/routes/`, the logo in `src/client/components/app-logo.tsx`, and `public/favicon.svg`. Preserve keyboard access, visible focus and readable contrast as you redesign.

## Testing and pnpm check

Run **pnpm check** before considering work complete:

```sh
corepack pnpm check
```

This runs TypeScript checking, tests and a production Vite build. `corepack pnpm typecheck`, `corepack pnpm test` and `corepack pnpm build` run each step separately.

Worker tests in `tests/worker/` apply committed migrations to real local D1 and exercise the Hono API. Client tests in `tests/client/` exercise forms, Query refresh and transport failures with controlled HTTP responses. These tests need no hosted credentials. Add focused tests for changed behavior and inspect the running application for visual or interaction changes.

## VibeEasy runtime assumptions

- `pnpm dev` serves on **0.0.0.0:5173**, with a strict port. Keep Cloudflare/Vite integration and asset routing intact; Vite owns HMR.
- Keep read-only `GET /health` available, returning HTTP 200 JSON `{ "status": "ok" }`.
- `/api/*` is served by the Worker, while assets serve the browser SPA.
- **DB** is the D1 binding. Development uses local D1, persisted outside source at the path supplied by VibeEasy. Standalone development uses the plugin's default local persistence; if you supply `VIBEEASY_D1_PERSIST_PATH`, pass the same path to the local migration command with `--persist-to`.
- Development data is separate from production data. VibeEasy checkpoints source and development database state for recovery; changes since the last checkpoint can be lost. Development rows are not copied into production.
- VibeEasy owns checkpoint and release operations. Use its Project workflow to save and release tested changes; do not manually publish from the workspace.

## Application accounts

Better Auth email/password authentication is owned by `src/server/auth.ts`, with
D1/Drizzle schema in `src/server/db/schema.ts`. The React client/session owner is
`src/client/features/auth/`. VibeEasy platform login remains separate.

`/login` signs in existing accounts; `/` renders Notes only after session resolution.
Notes reads and writes use the server session's user, never browser-supplied ownership.
Logout clears private caches. Auth failures use fixed wording; never log passwords,
cookies or raw provider errors.

Public signup is enabled by `PUBLIC_SIGNUP_ENABLED=true` in
`src/shared/auth-policy.ts`. Anyone who reaches `/signup` can register an ordinary
user with private Notes. The first registrant receives no administrator role,
Project ownership or verified-email claim. Set that source constant to `false`
and release to close registration; both the form and direct API enforce it, and
existing users can still sign in. There is no setup or account-administration flow.

This authoring baseline is for new databases. It does not update existing Projects,
retained template versions, applied migrations, users, data or secrets. Upgrading an
existing application requires a separately reviewed data-preserving migration.
Email addresses are not verified by this baseline. Better Auth supports optional
email verification and password recovery when you configure a delivery integration;
neither delivery nor a recovery UI is configured here. Add application authorization
for your product rather than treating an unverified email as elevated authority.

VibeEasy supplies `BETTER_AUTH_SECRET` and the exact `VIBEEASY_APP_ORIGIN` only to
the managed development runtime and independently to Live publication. Standalone
serve requires your exact browser origin and a high-entropy secret of at least 32
characters. Wrangler loads the declared required secret; Vite explicitly projects
only the public origin. Do not enable broad environment imports or commit secret
files. Build/check require no auth secret or origin; runtime bindings come from
publication. Working and Live sessions/data are separate.

See the [application authentication responsibilities](https://github.com/vibeeasy/platform/blob/main/docs/app-standard.md#authentication-responsibilities) for platform versus application ownership.

### Local browser verification

During Vite serve only, the fixed `VIBEEASY_APP_LOCAL_ORIGIN` capability admits
`http://127.0.0.1:5173` alongside the injected Working preview origin. Use that exact
URL for container Playwright scripts. Both clients use the same running application,
Working D1 and secret; each browser signs in independently. Never copy dashboard
or preview credentials. No restart or global origin replacement is needed.

The server validates exact request/proxy origins before Better Auth and session
lookup. Each factory trusts only that request's admitted origin for auth and
callbacks. Local HTTP cookies are host-only HttpOnly SameSite=Lax; HTTPS preview
and Live retain Secure cookies and the `__Secure-` prefix. Production receives no
local capability and admits only its configured HTTPS origin. Forwarded headers
cannot add trusted hosts. Do not enable broad proxy trust or disable CSRF.

Existing Projects keep their selected source. Image tooling does not upgrade old
auth source. During authorized development, inspect the actual auth factory and
Vite binding path before adapting the same origin admission, request-aware
`createAuth`/session calls and fixed development binding. Preserve applied migrations,
secret, accounts and data. Merely adding localhost to `trustedOrigins` is insufficient;
run signup/login/session/protected-data and origin/callback regressions. A fenced
or incompatible Project remains blocked rather than receiving an automatic repair.
