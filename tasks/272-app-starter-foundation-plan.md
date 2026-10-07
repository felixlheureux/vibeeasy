# Task 272 — App Starter Foundation Plan

**Type:** Parent Plan / Architecture + Acceptance — assign children, not this file.

**Status:** Complete — 2026-10-06; Tasks 273–277 and real App Working/Live acceptance passed.

**Priority:** P0 — execute after Task 269 dogfood/dashboard acceptance and before the late Task-37/Sentry/final-beta gates.

## Outcome

Replace the current generic \`starter\` concept with a first-class **App starter** that is deliberately opinionated about engineering conventions but deliberately unopinionated about product visual identity.

The finished App starter must give arbitrary coding agents a predictable, production-capable path for interactive full-stack applications:

~~~text
React SPA
+ Cloudflare Vite plugin
+ Hono Worker API
+ D1 + Drizzle
+ Tailwind CSS v4
+ shadcn open-code components on Base UI
+ TanStack Router
+ TanStack Query
+ TanStack Form
+ Zod
+ focused tests
+ clear README
+ lightweight AGENTS.md
~~~

The starter must remain ordinary understandable application source. VibeEasy must not turn it into a proprietary UI schema, code generator runtime, generic CRUD framework, or mandatory VibeEasy SDK application framework.

## Why this is a parent plan

The requested starter work contains independently reviewable outcomes with different proof:

~~~text
visual/UI foundation
typed frontend/full-stack application conventions
standalone testing/quality loop
agent/developer documentation
immutable template-catalog promotion + real Project acceptance
~~~

Per \`docs/task-authoring.md\`, these must not be disguised as one oversized executable task.

Execute:

1. [x] [273 — App starter visual and UI foundation](273-app-starter-visual-ui-foundation.md)
2. [x] [274 — App starter typed full-stack reference flow](274-app-starter-full-stack-reference-flow.md)
3. [x] [275 — App starter standalone verification loop](275-app-starter-verification-loop.md)
4. [x] [276 — App starter README and lightweight agent guidance](276-app-starter-guidance.md)
5. [x] [277 — App template catalog promotion and real Project acceptance](277-app-template-catalog-cutover.md)

Authentication is intentionally separate:

- [278 — App authentication recipe and optional activation](278-app-authentication-recipe.md) is **deferred post-beta** unless explicitly promoted by human direction.
- Do not block Tasks 273–277 on Task 278.
- Do not add fake auth toggles, empty auth directories, placeholder login screens, unused Better Auth dependencies, or a generic feature-flag framework to the beta App starter.

## Locked product terminology

The catalog concept is **Starter**.

Starter types are stable product keys:

~~~text
app       ← default after Task 277
website   ← future, not designed here
cron      ← future, not designed here
~~~

Source layout after Task 277:

~~~text
templates/app/
~~~

Do not name the public selector \`app-starter\`; \`app\` is the starter type.

Do not design \`website\` or \`cron\` now.

Do not create a speculative shared \`templates/base\` abstraction. Let future starter types reveal what is genuinely common before extracting shared machinery.

## Locked App definition

An **App starter** is for interactive full-stack web applications:

~~~text
browser
→ React SPA
→ typed application routes
→ same-origin /api/*
→ Hono
→ validated application operation
→ D1 through Drizzle
~~~

It is not:

~~~text
a marketing/SEO website starter
a scheduled Worker starter
an SSR framework
a browser-only static template
a dashboard template
a generic admin panel
a no-code DSL
~~~

Future Website/Cron starters may use different frameworks and must not be forced through App-specific Router/Form/UI assumptions.

## Current repository state

At authoring, the active template model is:

~~~text
public default key = starter
templates/starter/
apps/platform/src/projects/templates/starter-v1.json
hard-coded immutable starter-v1 registry
Project stores immutable template_version_id
bootstrap resolves exact version ID + source_ref
~~~

The current App-like source contains React/Vite + Hono + D1/Drizzle but is intentionally skeletal:

~~~text
no shadcn
no Tailwind
no Router
no Query
no Form
no Zod app contracts
no README
no AGENTS.md
no app logo/favicon
no standalone frontend test loop
no complete browser → API → DB feature example
~~~

Existing immutable template-version semantics are correct and must be preserved.

## Immutable-template migration rule

Do not mutate historical \`starter-v1\` bytes or make an existing Project silently resolve a new template.

The migration must converge like this:

~~~text
retained historical Project
→ existing starter template_version_id
→ exact retained starter-v1.json bytes
→ unchanged historical initial SHA

new Project after Task 277
→ template key app (default)
→ exact immutable app v1 template_version_id
→ exact app-v1.json bytes
→ app v1 fixed initial SHA
~~~

The editable source under \`templates/app\` is the authoring source for future App versions. It is not a reason to resolve old Project versions from "current templates/app".

## Engineering philosophy — locked

The starter should be **opinionated about architecture, not appearance**.

Opinionated:

~~~text
React + TypeScript
Cloudflare Vite runtime
Hono API
D1 + Drizzle
file-based TanStack Router
TanStack Query for server state
TanStack Form + Zod for forms
shared app-owned Zod contracts
source-owned shadcn primitives
semantic theme tokens
one obvious test/check loop
predictable client/server/shared boundaries
~~~

Not opinionated:

~~~text
product layout
dashboard/sidebar/card-grid aesthetic
brand palette
font choice for the final user product
radius personality
animation style
marketing visual language
page composition
whether an app even needs navigation chrome
~~~

## shadcn design-freedom decision

Use shadcn because it distributes **open source code**, not because all VibeEasy applications should look like shadcn.

Current official shadcn guidance:

- shadcn describes itself as "Open Code", not an npm component library;
- \`components.json\` controls project-specific generation;
- Base UI is the current default foundation for new projects;
- current manual Vite setup documents \`base-nova\`, neutral base color, CSS variables and Lucide;
- current theming guidance recommends semantic CSS variables and supports replacing the visual system.

Official references to re-check at implementation:

- https://ui.shadcn.com/docs
- https://ui.shadcn.com/docs/installation/manual
- https://ui.shadcn.com/docs/components-json
- https://ui.shadcn.com/docs/theming
- https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- https://tailwindcss.com/docs/theme

The starter must explicitly teach agents:

> shadcn components are accessible interaction primitives and owned source; they are not the application's required visual style.

Do not copy VibeEasy dashboard Vega branding/theme into customer applications.

## Required dependency direction

The final App starter should make the normal path visually obvious in the filesystem:

~~~text
src/client/
  app/                  # Router/Query/top-level providers
  routes/               # URL composition
  features/<feature>/   # feature UI/query/mutation ownership
  components/ui/        # source-owned shadcn primitives
  components/           # reusable application composition
  lib/api/              # same-origin transport + safe response validation
  styles/               # global + semantic theme

src/server/
  index.ts              # Hono composition/health
  routes/               # HTTP adapters
  db/                   # Drizzle instance/schema

src/shared/
  contracts/            # app-owned Zod schemas shared client/server
~~~

Do not cargo-cult the exact control-panel directory tree beyond the parts that solve the same problem.

## Library policy

Expected baseline after children complete:

Runtime/application:

~~~text
react
react-dom
hono
drizzle-orm
@tanstack/react-router
@tanstack/react-query
@tanstack/react-form
zod
@base-ui/react
class-variance-authority
cn
lucide-react
sonner
~~~

Build/development:

~~~text
vite
@vitejs/plugin-react
@cloudflare/vite-plugin
@cloudflare/workers-types
@tanstack/router-plugin
tailwindcss
@tailwindcss/vite
drizzle-kit
typescript
vitest
@cloudflare/vitest-plugin
Testing Library packages for client tests
@biomejs/biome
wrangler
~~~

Re-check exact current packages and compatible versions when implementing. Align with already-pinned monorepo versions where practical, but generated application dependencies must be declared in the App starter itself; do not depend on private monorepo-only packages such as \`@vibeeasy/ui\`.

Do not include by default without a concrete starter use:

~~~text
zustand
TanStack Table
TanStack Virtual
date-fns
charts
drag-and-drop
markdown renderers
syntax highlighting
motion
maps
rich editors
analytics SDKs
Sentry SDK
generic state machines
Axios
Redux
React Router
React Hook Form/Formik
SWR
tRPC/GraphQL clients
~~~

These remain normal application choices when a real user feature needs them.

## Reference-feature rule

The final starter must include exactly one small complete feature demonstrating:

~~~text
user input
→ TanStack Form
→ shared Zod input contract
→ same-origin client API
→ Hono independent validation
→ Drizzle D1 write
→ Zod response contract
→ TanStack Query invalidation/refetch
→ visible success/empty/error/pending state
~~~

The example is an architectural reference, not the product identity.

Keep it trivial and removable. A small Notes example is acceptable because the current starter already owns a notes table.

Do not create:

~~~text
generic CRUD framework
repository/service abstraction ceremony
schema-driven form renderer
generic API SDK generator
full demo SaaS
fake authentication
sample billing/team/admin features
~~~

## Auth decision for beta

The long-term product direction is for App authentication to be a maintained first-class capability, probably Better Auth over D1/Drizzle/Hono.

For beta Tasks 273–277:

~~~text
NO active application authentication
NO Better Auth dependency
NO auth tables
NO app-auth secret
NO login/signup UI
NO protected-route stub
NO auth feature toggle
NO fake "enable auth" button
~~~

README/AGENTS may explain that application authentication is intentionally not part of App v1 and should use the maintained auth recipe once Task 278 is implemented.

Platform/dashboard/MCP authentication must never be reused as generated-application end-user authentication.

## Required sequence

~~~text
269
→ 273
→ 274
→ 275
→ 276
→ 277
→ late Task 37 audit
→ Sentry 111 → 112 → 113
→ final Task 35 when its remaining prerequisites are complete
~~~

Task 272 is a parent and is not executed directly.

Task 278 is not in the beta critical path.

## Final acceptance for the parent

Done means Task 277 has proven that a fresh Project created through the deployed public path with no explicit template selector receives the exact immutable App v1 source and can:

~~~text
hydrate
install/use committed dependencies
run pnpm check
start on canonical port 5173
serve /health
render the responsive App UI
exercise the reference form/API/D1 flow
survive local development D1 restart/migration behavior
checkpoint
build/release through the existing production path
serve the same feature on Live
~~~

No historical Project may silently change template bytes.

## Non-goals

~~~text
No Website starter
No Cron starter
No shared base-template framework
No user-created templates
No template marketplace
No template publication service
No VibeEasy-owned application framework
No runtime SDK requirement
No application auth in App v1
No feature-toggle framework
No SSR framework migration
No control-panel UI reuse/package dependency
No production platform architecture redesign
~~~

## Completion report

Close this parent only after Tasks 273–277 are complete.

Report:

~~~text
Children completed:
Final default template key:
App immutable version/source_ref:
Historical starter resolution:
Final App stack:
Reference feature:
Generated-app verification command:
README/AGENTS:
Fresh deployed Project proof:
Working proof:
Live proof:
Auth intentionally deferred:
Follow-up:
- Task 278 post-beta application authentication recipe
~~~


## Parent completion evidence — 2026-10-06

Tasks 273–277 are complete. The final default public key is `app`; immutable App
v1 is version `01995b6f-0000-7000-8000-000000000004`, source_ref
`app/1/sha256:fdbfd91b23f1fc8d019131310a4bf1b9414bcd6890f47d79bdf450170c8a4f76`.
Historical starter v1/v2 identities and bytes remain unchanged and resolvable.

The App provides React/Vite/Hono/D1/Drizzle, Tailwind v4, source-owned shadcn/Base UI,
TanStack Router/Query/Form and Zod, with a full-stack Notes reference feature,
standalone `pnpm check`, README and lightweight AGENTS.md. Application-user auth
remains deferred to Task 278; no fake activation UI is present.

Task 277's fresh public Project `prj_01m4a4zjt9edb9n3xqfxag0ky3` proved exact
initial source/Git, generated verification, Working iframe/assets/Notes/D1/HMR,
explicit checkpoint and active deployment `dep_01m4a550prf2pv1zq2wx1kpjh8` with
Live Notes persistence on separate production D1. Owned cleanup passed.
The 27-task/1,677-test deterministic gate passed. See
[Task 277 completion evidence](277-app-template-catalog-cutover.md#completion-evidence--2026-10-06)
for measured timing corrections and the retained historical starter v1 native timeout.
Next execute the late Task 37 API audit; Task 278 stays post-beta.
