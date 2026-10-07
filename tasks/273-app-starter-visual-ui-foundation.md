# Task 273 — App Starter Visual and UI Foundation

**Status:** Complete — ready for Task 274; no catalog promotion or deployment.

**Priority:** P0

**Parent:** [272 — App Starter Foundation Plan](272-app-starter-foundation-plan.md)

**Depends on:** completed Task 269 dashboard dogfood acceptance and the current templates/starter runtime remaining green.

**Successor:** [274 — App Starter Typed Full-Stack Reference Flow](274-app-starter-full-stack-reference-flow.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant mergeable outcome:
    create templates/app as the new App authoring source with a polished,
    neutral UI/design foundation while preserving the proven runtime

[x] one application-source boundary
[x] one styling/component-system boundary
[x] <=3 milestones
[x] no catalog promotion
[x] no auth implementation
[x] one reviewable PR-sized diff
~~~

Split if work expands into the complete API/data reference flow, catalog/database migration, application authentication, Website/Cron starters, or platform deployment changes.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

At authoring, templates/starter is a React/Vite + Cloudflare Vite plugin + Hono + D1/Drizzle app with minimal handwritten CSS, no UI system, no README/AGENTS, and a historical src/App.tsx indirection retained for old tests.

Read current main before editing:

~~~text
AGENTS.md
docs/task-authoring.md
tasks/TEMPLATE.md
docs/external-dependency-research.md
docs/testing.md
docs/local-development.md
discussions/starter.md
tasks/272-app-starter-foundation-plan.md
templates/starter/**
pnpm-workspace.yaml
package.json
~~~

Do not modify the immutable starter-v1 bundled registry artifact in this task.

## B. Target visual foundation — locked

Create:

~~~text
templates/app/
~~~

The App source must keep the proven runtime:

~~~text
React 19
Vite
@cloudflare/vite-plugin
Hono
D1
Drizzle
TypeScript
pnpm
~~~

and add/configure:

~~~text
Tailwind CSS v4
@tailwindcss/vite
shadcn open-code components
Base UI
Lucide icons
semantic CSS-variable theme tokens
~~~

Re-check current official docs immediately before implementation:

- https://ui.shadcn.com/docs
- https://ui.shadcn.com/docs/installation/manual
- https://ui.shadcn.com/docs/components-json
- https://ui.shadcn.com/docs/theming
- https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- https://tailwindcss.com/docs/theme

Record exact package versions and implementation consequences.

## C. shadcn is not the application design

Mandatory invariant:

~~~text
shadcn = source-owned accessible primitives
not
shadcn = required VibeEasy-generated-app visual identity
~~~

Do not copy the control panel's Vega branding, dashboard-01 shell, gradient brand treatment, persistent sidebar, metric cards, or generic admin-table composition.

The starter must remain easy to turn into consumer, creative, finance, utility, mobile-like, game-adjacent, or internal-tool designs without fighting inherited dashboard chrome.

## D. Theme ownership

Use a small semantic token layer, preferably:

~~~text
src/client/styles/globals.css
src/client/styles/theme.css
~~~

or the smallest equivalent supported by current Tailwind/shadcn guidance.

Own at least:

~~~text
background
foreground
surface/card
muted
muted-foreground
primary
primary-foreground
secondary
secondary-foreground
accent
accent-foreground
destructive
border
input
ring
radius
~~~

Use CSS variables and current recommended color representation, expected to be OKLCH.

App-wide color/radius/typography changes must be possible by changing semantic theme ownership rather than hunting through component files.

Do not add a runtime theme editor.

## E. Typography

Do not copy VibeEasy's brand font merely because the dashboard uses it.

Choose either a neutral system/native sans stack or one deliberately neutral bundled font with no runtime external network dependency. It must work offline, be easy to replace, and not establish VibeEasy corporate identity.

## F. Initial component set

Install/configure only primitives used by the starter itself.

Expected minimum:

~~~text
Button
Input
Label/Field
Card or equivalent neutral surface
Separator only if used
Skeleton only if used
Sonner only if a real starter action uses it
~~~

Do not run shadcn add --all.

Do not install large tables, dialogs, sheets, charts, drag/drop, rich editors, command palettes, or other unused primitives.

## G. Base application UI

Replace the skeletal VibeEasy Sandbox Application page with a small intentional application shell that is:

~~~text
responsive
keyboard usable
accessible
neutral
not a dashboard clone
not a marketing page
not a tutorial wall
~~~

Include only a neutral placeholder app identity, a small logo mark, a concise surface, and space for Task 274's reference feature.

Do not add fake destinations, fake profile/account UI, fake metrics, fake billing, or fake settings.

## H. Logo and favicon

Add:

~~~text
public/favicon.svg
src/client/components/app-logo.tsx
~~~

The mark must be simple, geometric, usable at favicon size, work in light/dark contexts, have no external dependency, and be clearly replaceable by the eventual application identity.

Do not use VibeEasy corporate branding.

Do not add PWA/service-worker/manifest machinery.

## I. Source layout

Converge toward:

~~~text
src/client/
  app/
  routes/
  components/
    ui/
  styles/
  main.tsx

src/server/
  index.ts
  db/

src/shared/
~~~

Only create directories with actual owners/files. Do not create empty auth/state/services/repositories/hooks scaffolding.

Remove historical test-only source indirection if it has no legitimate App purpose, but update tests rather than keeping misleading architecture.

## J. Runtime invariants — preserve exactly

Do not break:

~~~text
pnpm dev --host 0.0.0.0 --port 5173
strict port 5173
Cloudflare Vite plugin
VIBEEASY_D1_PERSIST_PATH behavior
/health
DB binding
migrations_dir
SPA asset fallback
/api/* Worker-first behavior
Node 24 / pnpm ownership
~~~

No deployment/runtime redesign belongs here.

# Prohibited shortcuts

Do not:

~~~text
copy apps/control-panel wholesale
depend on @vibeeasy/ui
copy VibeEasy brand assets
use a stock dashboard block as the App home
install every shadcn component
add Zustand without a real starter use
add auth dependencies
add feature toggles
add analytics or Sentry
add runtime SDK plumbing
replace Hono/D1/Drizzle
introduce SSR
create Website/Cron abstractions
modify immutable starter-v1 registry bytes
~~~

# Goal

Create templates/app as a polished, neutral, source-owned UI foundation for generated interactive applications while preserving the existing Cloudflare full-stack runtime.

# External research questions

Before coding answer from current official docs and exact compatible versions:

~~~text
1. What is the current recommended Vite + Tailwind v4 integration?
2. What is the current shadcn manual Vite setup?
3. Is Base UI still the recommended/default foundation?
4. Which current shadcn style is the smallest neutral starting point?
5. What dependencies does the generated source actually require?
6. Which primitives are required by our actual composition?
7. Which generated dependencies can be omitted?
8. Which accessibility semantics come from Base UI vs our composition?
~~~

# Implementation playbook

## Milestone 1 — runtime-compatible App authoring source

Create templates/app from proven starter runtime pieces only where useful. Remove historical test-specific structure that should not be taught to future agents.

## Milestone 2 — Tailwind/shadcn/theme + neutral composition

Configure Tailwind v4 and shadcn/Base UI, add only used source-owned primitives, semantic theme tokens, neutral shell, app logo and favicon.

## Milestone 3 — deterministic build/render sanity

Prove fresh install from lockfile, typecheck, build, dev startup, /health, responsive rendering, focus visibility, and no required external font/image request.

Do not promote the catalog.

# Verification ladder

Use current exact package names after implementation. Minimum:

~~~bash
corepack pnpm install --frozen-lockfile
corepack pnpm --filter <app-template-package> typecheck
corepack pnpm --filter <app-template-package> build
corepack pnpm check:architecture
corepack pnpm docs:check
git diff --check
~~~

Use the repository's existing browser tooling for a small local render check; do not add another browser framework.

# Acceptance criteria

- [x] templates/app exists as the new App authoring source;
- [x] React/Vite/Hono/D1/Drizzle runtime behavior remains intact;
- [x] Tailwind v4 uses the current supported Vite integration;
- [x] shadcn uses source-owned components on the selected current Base UI foundation;
- [x] semantic tokens make global redesign straightforward;
- [x] the base UI does not copy VibeEasy dashboard branding/layout;
- [x] only starter-used UI primitives/dependencies are installed;
- [x] neutral logo and favicon exist with no external network dependency;
- [x] home UI is responsive, accessible, intentional and non-dashboard-specific;
- [x] no auth, feature-toggle framework, SDK, Website/Cron abstraction or catalog cutover is introduced;
- [x] focused install/typecheck/build/runtime proof passes.

# Stop condition

Stop when templates/app is a clean visual/UI foundation ready for Task 274.

Do not change the public default template key or immutable registry.

# Non-goals

~~~text
No catalog promotion
No full reference API/DB form flow
No application auth
No Website/Cron
No VibeEasy SDK
No control-panel redesign
No deployment changes
~~~

# Completion report

Append:

~~~text
Implemented:
Current shadcn/Tailwind research:
Selected shadcn style/base:
Dependencies added:
Dependencies deliberately omitted:
Theme/token ownership:
Logo/favicon:
Runtime invariants preserved:
Typecheck:
Build:
Browser/render proof:
Design-freedom review:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 274 full-stack reference flow
- Task 278 auth recipe
~~~

## Implementation evidence — 2026-10-06

Implemented: `templates/app` is a separate App authoring source, registered by
the existing `templates/*` workspace glob. React composition now lives under
`src/client/app`, with no historical test-marker or re-export indirection. The
original `templates/starter` and immutable registry artifacts are untouched.
Root Turbo includes App typechecking and Biome includes owned source/config only.

Current shadcn/Tailwind research:

- [Tailwind Vite installation](https://tailwindcss.com/docs/installation/using-vite)
  and [theme variables](https://tailwindcss.com/docs/theme) confirm the Vite
  plugin and `@theme inline` mapping to semantic variables. No PostCSS or
  legacy Tailwind config is needed.
- [shadcn manual setup](https://ui.shadcn.com/docs/installation/manual),
  [components configuration](https://ui.shadcn.com/docs/components-json),
  [theming](https://ui.shadcn.com/docs/theming), and the
  [Base UI default changelog](https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default)
  were checked immediately before implementation. The manual setup and live
  registry use `base-nova`; the components-json page still includes an older
  new-york example. The current manual/registry mechanism was selected.
- Official `base-nova` Button/Input/Label/Card registry JSON was downloaded,
  with source owned locally. Unused Card pieces, RSC directives and the
  `cn-font-heading` helper class were removed; typography is theme-owned.
  Button large size and Input are 44px for the actual touch composition.
- [Base UI Button](https://base-ui.com/react/components/button) and
  [Input](https://base-ui.com/react/components/input) document the underlying
  interaction primitives. Native labels/headings/landmarks, descriptive
  association, disabled state and focus return are application composition
  responsibilities, verified in Chromium.
- Cloudflare Vite API, asset routing, Workers best practices and Wrangler
  commands were checked against pinned types/config. The existing runtime
  settings and compatibility date were preserved, with no provider redesign.

Selected shadcn style/base: `base-nova`, neutral, Base UI, Lucide, CSS variables.
Source-owned primitives are interaction building blocks, not an application
visual identity. Button, Input, Label, Card/Header/Content are the only components.

Dependencies added: `@base-ui/react` 1.8.0, `class-variance-authority` 0.7.1,
`cn` 0.4.0, `lucide-react` 1.49.0; development `tailwindcss` and
`@tailwindcss/vite` 4.3.3, and explicit `@types/node` 24.13.6 for standalone
Vite configuration. All direct App dependencies are exact pins. Runtime pins:
React/React DOM 19.3.0, Vite 6.4.3, Cloudflare Vite plugin 1.57.0,
Hono 4.13.8, Drizzle ORM 0.44.7/Kit 0.31.11, TypeScript 5.9.3,
Wrangler 4.136.0, Workers types 5.20260921.1, React types 19.3.0,
React DOM types 19.3.0 and React Vite plugin 4.3.4.

Dependencies deliberately omitted: shadcn CLI/runtime CSS, tw-animate-css,
Sonner, Skeleton, Separator and all unused interaction primitives. No component
requires their helpers or animations. No fonts, theme/state manager, private
`@vibeeasy/ui`, auth, analytics, SDK, Router/Query/Form/Zod or reference-feature
dependencies were added. Later tasks own the latter application conventions.

Theme/token ownership: `src/client/styles/theme.css` owns OKLCH semantic
colors, radius and native system sans typography; globals map them to Tailwind.
Light/dark follows native appearance without an editor or network dependency.
Reduced-motion preferences override primitive transitions.

Logo/favicon: one replaceable geometric tile/corner mark, using inherited
foreground/background in the application and native light/dark SVG in the favicon.
No corporate assets.

Runtime invariants preserved: canonical dev command, strict port 5173,
Cloudflare Vite, `VIBEEASY_D1_PERSIST_PATH`, health JSON, local DB binding,
migrations_dir, SPA fallback, Worker-first `/api/*` and `/health`,
Node 24 / pnpm 12.5.1, and the development-only Working bridge.

State/trust: the small draft surface has only component-local React state;
clear is convergent, reload discards it, and no request or durable mutation
occurs. Input is rendered as a native controlled value, never raw HTML or
platform control data. The UI states its ephemeral behavior. API/D1 feature
implementation is intentionally not part of this task.

Focused validation:

- Root `corepack pnpm install --frozen-lockfile` passed.
- Fresh copy outside the monorepo: committed standalone frozen install,
  `pnpm typecheck` and `pnpm build` passed, without any private workspace imports.
- App workspace typecheck and client/Worker production build passed.
- Architecture and docs checks passed.
- Actual local Cloudflare Vite + migrations + Chromium passed at
  320/375/640/1280px in light/dark: landmarks, headings, associated textbox,
  disabled-empty clear, Tab/focus rings, Enter clear, focus return, reload
  discard, no horizontal overflow, 44px input, no browser errors and no
  external font/image requests. Desktop/mobile screenshots were inspected.
- `/health` returned exactly `{ "status": "ok" }`; `/api/database` read the
  migrated local D1 table, unknown API returned 404, SPA deep-link rendered.
  A row inserted into the owned temporary DB remained visible after restarting
  Vite with the same persistence path. Native appearance changes applied live.
  Measured text contrast was 6.39:1–17.93:1 across the sampled body/heading/label/help/footer.
- Browser proof used temporary scripts with the repository's existing
  Playwright Chromium. Permanent standalone verification belongs to Task 275.

Design-freedom review: no sidebar/navigation destinations, metrics, account,
billing or settings placeholders; only a neutral identity and one removable
draft surface. Global identity is token-owned, layout is ordinary editable
React source, and primitives carry no VibeEasy brand treatment.

First-attempt evidence: sandbox offline installation encountered an uncached
tarball; a later sandbox auto-install encountered denied DNS after manifest
edits and was stopped. Registry-access installation and both frozen checks
passed. The first build emitted a sandbox-denied Wrangler log write while
still building successfully; subsequent builds used an owned `/tmp` log path.
The first temporary D1 seed used a nonexistent `title` column; inspecting
the existing schema and using `text` corrected the fixture. No product/test
timeout, retry, concurrency or acceptance assertion was weakened.

Docs impact: updated `docs/app-standard.md`, `docs/local-development.md` and
`docs/testing.md` for authoring/catalog separation, semantic UI ownership,
standalone lockfile commands and local validation ownership.

Deviations: native system appearance replaces a runtime theme switcher;
no switcher was required. The App-owned draft is local only, not a partial
API/DB reference implementation. No deployment or remote provider resources.

Follow-ups intentionally not done:

- Task 274 full-stack reference flow.
- Task 275 standalone verification loop.
- Task 276 README/agent guidance.
- Task 277 catalog promotion and hosted Project/Working/Live acceptance.
- Task 278 auth recipe.

Final deterministic gate: `corepack pnpm check` passed all 27 tasks, including
1,659 tests, the existing actual starter live-D1 journey, App typechecking,
architecture, docs, Biome, configuration scan and Sandbox parity. No test
assertion or timeout was changed. Final `git diff --check` passed.
Both owned local App listeners were stopped; the temporary D1 database and
standalone verification copy were removed after inspection.
