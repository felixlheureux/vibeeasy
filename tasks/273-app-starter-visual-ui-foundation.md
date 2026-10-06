# Task 273 — App Starter Visual and UI Foundation

**Status:** Queued — execute after Task 269 and before Task 274.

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

- [ ] templates/app exists as the new App authoring source;
- [ ] React/Vite/Hono/D1/Drizzle runtime behavior remains intact;
- [ ] Tailwind v4 uses the current supported Vite integration;
- [ ] shadcn uses source-owned components on the selected current Base UI foundation;
- [ ] semantic tokens make global redesign straightforward;
- [ ] the base UI does not copy VibeEasy dashboard branding/layout;
- [ ] only starter-used UI primitives/dependencies are installed;
- [ ] neutral logo and favicon exist with no external network dependency;
- [ ] home UI is responsive, accessible, intentional and non-dashboard-specific;
- [ ] no auth, feature-toggle framework, SDK, Website/Cron abstraction or catalog cutover is introduced;
- [ ] focused install/typecheck/build/runtime proof passes.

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
