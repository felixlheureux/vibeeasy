# Task 287 — Basic Starter Source

**Status:** Queued — execute after Task 311.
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
- [ ] templates/basic is a complete standalone package;
- [ ] no D1/Drizzle/migrations exist;
- [ ] no TanStack Router/Query/Form/Zustand exists without need;
- [ ] Hono health/stateless backend seam works;
- [ ] UI is responsive/accessibility-focused and visually editable;
- [ ] localStorage guidance is truthful;
- [ ] `docs/database.md` conforms to Task 311 exactly for the Basic/Hono runtime;
- [ ] AGENTS.md contains the short Task-311 Database capability section;
- [ ] README links to `docs/database.md` without duplicating the recipe;
- [ ] standalone pnpm check passes;
- [ ] existing App starter remains unchanged;
- [ ] root deterministic gate passes.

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
