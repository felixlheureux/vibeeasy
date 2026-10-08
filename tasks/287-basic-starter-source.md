# Task 287 — Basic Starter Source

**Status:** Complete — 2026-10-08. Standalone source and fresh root gate passed; catalog publication remains Task 288.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** optional database foundation Tasks 280–285, App authentication Tasks 303–310, and [311 — Database Capability Recipe Standard](311-database-capability-recipe-standard.md) complete.
**Successor:** [288 — Basic Template Catalog and Working/Live Acceptance](288-basic-template-catalog-acceptance.md)

## Task-size gate
```text
[x] one dominant outcome: create templates/basic as a lightweight DB-less React SPA starter
[x] existing Vite build/runtime profile reused
[x] no catalog mutation
[x] <=3 milestones
```

## Goal
Create a small, polished interactive web starter for products that do not need shared server persistence.

Typical use:
```text
calculator
converter
visualizer
interactive demo
quiz/trivia
small utility
API-backed client
local-only tool
timer
simple stateless dashboard
```

## Locked stack
Use current compatible versions of:
```text
React
React DOM
TypeScript
Vite
Cloudflare Vite plugin
Hono
Zod
Tailwind CSS v4
shadcn/Base UI primitives only where actually used
Lucide only where actually used
Vitest
Testing Library
```

Do NOT include by default:
```text
D1
Drizzle
drizzle-kit
migrations/
TanStack Router
TanStack Query
TanStack Form
Zustand
auth
charts/tables/drag-drop/motion/etc.
```

The point is meaningfully lower ceremony than App.

## Runtime contract
Preserve the generated-application standard where applicable:
```text
pnpm dev --host 0.0.0.0 --port 5173
strict port 5173
GET /health
SPA asset fallback
/api/* Worker-first
Cloudflare Vite plugin
Node 24
pnpm 12.5.1
build = vite build
```

There is no DB binding in wrangler configuration.

Do not create an empty migrations directory.

## Backend seam
Keep Hono as a small optional server seam for capabilities that genuinely need server execution, e.g.:
```text
fixed external API call requiring server secret
server-side calculation
small stateless endpoint
future VibeEasy runtime capability
```

Ship one tiny stateless example operation validated with Zod only if it helps agents understand the seam. Do not make the sample product depend on it if a simpler interactive UI demonstrates the starter better.

Never create a generic proxy endpoint or arbitrary URL fetcher.

## Browser persistence guidance
Browser state may use React/localStorage when appropriate.

README/AGENTS must distinguish:
```text
localStorage = one-browser convenience state
not shared
not authoritative
not account persistence
not VibeEasy database
```

When requested product needs shared/server persistence, guidance points to enabling the Project database capability first, then adding the canonical DB source through normal edits.

Do not ship dormant DB packages/config.

## UI/design
Use the same design-freedom principle as App:
```text
source-owned primitives
semantic theme tokens
neutral replaceable identity
no VibeEasy dashboard aesthetic mandate
```

But keep the component set even smaller than App.

Prefer a clean one-screen responsive example rather than routing/navigation scaffolding.

Do not add fake sidebar/settings/account pages.

## Suggested source shape
Keep it direct:
```text
templates/basic/
  README.md
  AGENTS.md
  docs/database.md
  components.json
  package.json
  pnpm-lock.yaml
  index.html
  vite.config.ts
  wrangler.jsonc
  public/favicon.svg
  src/client/
    App.tsx
    main.tsx
    components/ui/...
    styles/...
  src/server/
    index.ts
  src/shared/
    contracts.ts   # only if real stateless API example uses it
  tests/...
```

Do not create empty feature/repository/service architecture.

## Verification loop
Starter declares:
```text
pnpm typecheck
pnpm test
pnpm build
pnpm check
```

Tests should prove only starter-owned behavior:
```text
responsive interactive UI behavior
health endpoint
stateless API validation if included
no DB binding in generated Worker config
```

Do not install Playwright inside generated Basic solely for this task; use focused Vitest/Testing Library and existing platform browser acceptance later.

## README / AGENTS / database recipe

Task 311 is authoritative for the generated database-capability recipe.
Follow the durable [database recipe standard](../docs/generated-app-database-recipe.md)
for all twelve sections, exact pins, runtime access, AGENTS guidance and README link.

This starter MUST ship:
```text
docs/database.md
```

Its content must conform to every mandatory Task-311 section and use the Basic-specific Hono pattern:
```text
src/server/db/schema.ts
src/server/env.ts with DB: D1Database
drizzle(c.env.DB)
```

Do not add Drizzle/DB dependencies to the default Basic package merely because the recipe documents how to add them later.

AGENTS.md MUST contain the concise `## Database capability` section defined by Task 311 and link agents to `docs/database.md`; do not copy the whole recipe into AGENTS.md.

README explains:
```text
what Basic is
when to choose Basic vs App
stack and tiny structure
how to add UI/API
browser-local state
how to add shared persistence later through VibeEasy DB enablement + `docs/database.md`
pnpm check
runtime assumptions
```

AGENTS remains roughly 30–60 lines and tells agents not to add App-scale frameworks unless the user feature needs them.

## Prohibited shortcuts
Do not:
```text
copy templates/app and merely delete notes
leave unused App dependencies
leave DB binding with no calls
leave empty migrations for deployment compatibility
add a fake database toggle in source
create shared base-template abstraction
modify immutable template catalog
```

## Research
Re-check current shadcn/Tailwind/Cloudflare Vite package compatibility and exact versions before coding. Reuse current App versions where compatible; do not upgrade unrelated platform packages.

## Acceptance criteria
- [x] templates/basic is a complete standalone package;
- [x] no D1/Drizzle/migrations exist;
- [x] no TanStack Router/Query/Form/Zustand exists without need;
- [x] Hono health/stateless backend seam works;
- [x] UI is responsive/accessibility-focused and visually editable;
- [x] localStorage guidance is truthful;
- [x] `docs/database.md` conforms to Task 311 exactly for the Basic/Hono runtime;
- [x] AGENTS.md contains the short Task-311 Database capability section;
- [x] README links to `docs/database.md` without duplicating the recipe;
- [x] standalone pnpm check passes;
- [x] existing App starter remains unchanged;
- [x] root deterministic gate passes.

## Stop condition
Stop when templates/basic is production-buildable and independently green. Do not add it to the public catalog yet.

## Non-goals
```text
No catalog activation
No DB
No auth
No routing/data-form stack
No Website/Game work
No production cloud acceptance yet
```

## Completion report
```text
Stack/versions:
Dependencies deliberately omitted:
Source structure:
Stateless backend seam:
Browser-local state guidance:
Design system:
README/AGENTS:
Standalone check:
Root gate:
Deviations:
```

## Conditional optional authentication documentation (Task 321)

If and only if Task 320 was explicitly approved and implemented **before authoring this starter**, require the auth-less starter's `docs/auth.md` to conform to [Task 321](321-authentication-capability-recipe-standard.md), add its short `AGENTS.md` Authentication capability pointer and a single README link. The recipe is documentation for *opt-in integration by agents*, not Better Auth libraries/UI/DB/schema in default source. Source and Project accounts_enabled remain off. Existing `docs/database.md` remains mandatory. If Task 320 remains blocked or unsupported, do not claim Accounts can be enabled, and do not ship a misleading actionable auth guide. No extra starter implementation or standalone auth acceptance is added to this task; Task 322 owns integration proof.

## Execution notes — 2026-10-08

Docs impact: docs/app-standard.md + docs/testing.md + docs/README.md; standalone
Basic conventions and repository validation ownership added. No catalog change.

Research: current official Cloudflare Vite, SPA routing, Workers best practices,
Tailwind Vite and shadcn Vite guidance and workers-sdk release notes inspected.
Pinned package manifests confirm Cloudflare Vite 1.57.0 accepts Vite 6.4.3,
Tailwind Vite 4.3.3 accepts Vite 6 and Base UI 1.8.0 accepts React 19.3.0.
The existing App pins remain compatible; no unrelated dependency upgrade.
Mechanisms are documented; Basic compatibility will be observed in local
workerd/build tests, not claimed as hosted provider proof.

First focused failure: Zod string-to-coerced-number pipe has incompatible input
inference with pinned Zod 4.6.5. Hypothesis: explicit string transform(Number)
followed by the same finite numeric schema preserves validation and satisfies
typing. Smallest experiment: Basic typecheck, then existing invalid-input tests.
No deadline/retry/test weakening or provider side effects.

Before full acceptance: question is whether the complete new standalone package
and validation graph preserve repository behavior. New evidence: focused starter
proof and production build must pass first. Cheaper tests cannot prove all existing
architecture/type/integration/static owners. Target is local repository only;
required command is fresh corepack pnpm check, uncached. Costs: local workerd,
PostgreSQL containers and existing native fixtures; existing harnesses own cleanup.
No cloud deployment/reset/provider creation is authorized or needed by Task 287.

Focused outcome: explicit Number transform passed TypeScript and all 15 tests;
production build passed. The first sandboxed runtime attempt failed before Worker
tests at loopback/log-write EPERM, while Node/client tests passed. Unsandboxed
local rerun passed all Worker cases without changing runtime/test behavior.

Standalone experiment: a receipt-owned /private/tmp/basic-task287-* source copy,
frozen standalone install and pnpm check. This proves lockfile/package independence
which a workspace-filter pass cannot. No SaaS calls beyond package retrieval;
remove the exact temporary copy after validation.

Standalone outcome: frozen install + check passed outside the monorepo, with
15/15 tests and production build using its own Wrangler 4.136.0. Workspace and
standalone generated Worker configs both have zero D1 bindings, SPA fallback and
Worker-first API/health routing. Production Worker bytes contain no Working
bridge. Exact temporary source/install/build copy removed; no provider resources.

## Completion report

- Stack/versions: React/React DOM 19.3.0, Hono 4.13.8, Zod 4.6.5, Base UI 1.8.0,
  Lucide 1.49.0, Tailwind 4.3.3, Vite 6.4.3, Cloudflare Vite 1.57.0,
  Vitest 4.1.11 and Wrangler 4.136.0; exact package/standalone lockfile pins.
- Omitted: D1, Drizzle/Kit, migrations, auth, TanStack Router/Query/Form,
  Zustand, charts/tables/motion, Playwright and unused UI dependencies.
- Source: direct client/App, one Base UI button, semantic system light/dark theme,
  shared conversion contract, Hono/server bindings and focused tests. No shared
  base-template abstraction or private monorepo imports.
- Backend seam: read-only GET /api/convert validated by Zod; exact GET /health.
  UI computes locally; no generic fetch/proxy endpoint or source persistence.
- Browser state: transient React state; README/AGENTS distinguish any future
  localStorage from shared, authoritative, account or VibeEasy database storage.
- Guide: twelve Task-311 sections in docs/database.md, exact stable Drizzle pins,
  Basic env/Hono access, real local D1 test pattern and unchanged production policy.
  Short AGENTS capability pointer and one README guide link; no optional auth claim.
- Standalone: isolated frozen install + typecheck + 15 tests + production build passed.
  Workspace Basic check and post-cleanup focused test also passed (15/15).
- Root gate: fresh corepack pnpm check --summarize passed 29/29 tasks,
  zero cached, 1,792 tests, 3m11.37s. Architecture, docs, test conventions,
  lint, configuration, Sandbox reproducibility and existing native D1 proof passed.
- Docs impact: updated docs/app-standard.md, docs/testing.md and docs/README.md
  for unpublished Basic authoring and repository validation ownership.
- Provider tests: not run; publication/Working/Live acceptance belongs to Task 288.
  Existing App source and immutable catalog are unchanged.
- Debug residues: removed exact temporary standalone source/install/build copy;
  no probes, bypasses, temporary runtime overrides or unresolved owned resources.
  Normal ignored build/Turbo validation outputs remain as development artifacts.
- Deviations: none. Dependency network/offline failures were environment/setup
  failures; supply-chain settings, pins and test deadlines were not relaxed.

Research sources: [Cloudflare Vite](https://developers.cloudflare.com/workers/vite-plugin/),
[Workers SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/),
[Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/),
[Tailwind Vite](https://tailwindcss.com/docs/installation/using-vite),
[shadcn Vite](https://ui.shadcn.com/docs/installation/vite) and
[workers-sdk releases](https://github.com/cloudflare/workers-sdk/releases).
