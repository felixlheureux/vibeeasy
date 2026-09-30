# Task 159 — Control Panel Frontend Foundation

**Priority:** P0 — prerequisite to Task 160 and Task 100

## Task-size and engineering gates

One outcome: turn the existing authenticated shell into the executable example of the approved frontend stack and structural/UI rules. Apply `TEMPLATE.md` and `docs/task-authoring.md`; this is not a Projects feature or auth rewrite. Boundaries are package/tooling, shell composition/design system, and their conformance proof. Maximum three milestones.

Task 99 remains completed auth work. Task 160 owns HTTP/error semantics and authenticated cache lifetime. Do not combine them into one oversized implementation. Split a newly discovered independent build/provider defect rather than expanding this task.

## Context and starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/control-panel-frontend.md`, `docs/testing.md`, and `docs/configuration.md`.

Inspect current `apps/control-panel/{package.json,vite.config.ts,tsconfig.json,vitest.config.ts,src/main.tsx,src/style.css,src/worker.ts,public/_headers}`, root TS/Biome/workspace scripts, `scripts/check-architecture.ts`, and existing dashboard cloud smoke. These are starting points, not permission to overwrite newer correct work.

At review commit `8ae0743`, main.tsx combines identity fetch/UI, inline Query settings, manual URL parsing, Router, and bootstrap. The required shadcn/Tailwind/Form/router-plugin/error-boundary setup is absent. The frontend TS config does not extend root strictness, and the architecture scan excludes this app and TSX. Task 160 fixes the data-specific parts; establish their module seams without changing semantics here.

## Required decisions

- Preserve the real `dash.vibeeasy.dev` → same-origin Worker → Platform → Auth path, host-only HttpOnly cookies, anti-CSRF/origin checks, server-side authorization, and current deployment bindings. No separate dev dashboard, SSR, local token storage, or new auth system.
- Install/configure the core stack in the frontend guide. Optional catalog packages are not mandatory. Do not create empty stores/features merely to use a dependency.
- Use repository versions/peer compatibility, package manager, direct dependency ownership, root lockfile, and generated Worker types. No unrelated monorepo upgrade.
- Preserve existing native sign-in/out form POST semantics as the documented auth exception. Style fields/buttons using generated primitives; interactive product forms later use TanStack Form plus shadcn Field and shared schemas.
- `main.tsx` becomes bootstrap-only; app providers/router/QueryClient, typed file routes, feature auth presentation, and shared shell/UI have explicit owners. Query transport extraction is structural here; Task 160 finalizes it.
- Shared UI/lib modules do not import feature internals. No duplicate domain API files under both features and lib. No primitive wrappers, view-model/DI/framework ceremony, or speculative folders.

## Narrow upstream research

Inspect pinned package versions and current official compatibility before installing. Check the shadcn CLI's `b1VlIttI` resolution, current Vite/Tailwind integration, TanStack Router plugin/file-route generation, React error-boundary/reset behaviour, and the selected primitives under the production CSP.

Sources: https://ui.shadcn.com/docs/cli ; https://ui.shadcn.com/docs/forms/tanstack-form ; https://tanstack.com/router/latest/docs/framework/react/installation/with-vite ; https://react.dev/reference/react/Component ; https://playwright.dev/docs/best-practices . Use the current official route when docs move. Record package/CLI versions, resolved preset, guarantees versus observations, and any necessary exception. Do not silently select another preset/library when a command fails.

## Milestone 1 — Canonical tooling and generated UI baseline

In the existing application directory run:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest init --preset b1VlIttI --template vite
pnpm dlx shadcn@latest add button input field card alert skeleton sonner
```

Inspect/resolve the preset through the CLI and commit `components.json`, generated primitives, one canonical cn utility/alias, CSS tokens, dependencies, and lockfile. Record CLI version. Do not create another project, replace the Cloudflare config, run `add --all`, or overwrite unrelated files. Resolve base/icon/font choices explicitly from CLI output; no guessed palette or mixed primitive/icon systems. Add only primitives actually used by the shell and its fallback.

Install the remaining mandatory stack from the guide, including Router plugin, Form, Zustand, date-fns, react-error-boundary, and the focused UI testing tools. Do not add Sentry, charts, virtualization, analytics, Storybook, or a second form library. Keep optional devtools out of production.

Extend root TS settings without weakening strictness; separate browser/Worker/tooling include/types so browser code cannot compile against Worker globals. Align Vite, TypeScript, and CLI aliases. Enable file-route generation and document generated-file ownership rather than hand-editing route trees.

**Gate:** focused typecheck/build and configured tests pass; generated setup must not break the existing Worker/auth smoke.

## Milestone 2 — Reference shell and recovery UI

Extract app providers/router/QueryClient, routes and auth UI from main.tsx into the guide's owners. Replace manual location parsing with validated Router search state; render children through the route outlet. Preserve safe deep links, not-found handling, and bounded internal return navigation; do not add open redirects. No Projects implementation yet.

Use semantic theme tokens and the CLI components, retaining accessible email/password autocomplete, labels, error descriptions, native form names/actions, and keyboard submission. Authenticated copy says signed in, not workspace ready. Keep initial load, unauthenticated, auth-service-unavailable, and success states distinct.

Provide a small outer render fallback and Router error UI that preserves usable shell navigation when possible. Do not wrap every primitive. Fallbacks work without the failing feature; retries reset the correct route boundary, do not create reload loops, and do not promise to replay mutations. Expose one small unexpected-error callback/reporting seam with allowlisted context; Task 160 wires normalized request errors, Tasks 111–112 add Sentry. No raw credential/form/query-string output, duplicate capture layers, or telemetry framework.

Require semantic landmarks/headings, visible focus, sensible dialog focus return when applicable, no hover-only controls, reduced-motion behaviour, and narrow-width/zoom reflow. Target WCAG 2.2 AA while preserving the chosen preset's input and button dimensions; use layout and spacing to meet applicable target-size criteria. Do not add a theme selector or unrelated navigation feature.

Validate built assets under actual Worker CSP/headers, not only Vite dev. Exercise the chosen styling/portals/fonts; eliminate duplicate header policy ownership where needed without broad security relaxation. Supply safe user-driven recovery for stale deployment/chunk-load failures, retaining useful state and avoiding repeated automatic reloads. Substantial future routes should lazy-load; no speculative performance framework.

**Gate:** user-visible shell states and failure/recovery are covered without testing unchanged shadcn internals.

## Milestone 3 — Make structural drift fail

Extend existing architecture/Biome/test-convention tooling rather than adding a second lint stack:

- Include control-panel TS/TSX and relevant tests; verify shared TS inheritance/strictness and isolated runtime types.
- Reject browser imports of backend/DB/provider/Node/Worker implementation and cross-package source deep imports; use public exports and explicit aliases.
- Check required package/CLI configuration, aliases, and Router/build integration. Missing core dependencies or `components.json` must fail with actionable diagnostics.
- Enable existing hooks/accessibility checks; any generated-code exception is narrow and justified. No blanket frontend/test/generated directory suppression.
- Configure DOM `.test.tsx` discovery separately from Node/Worker tiers and ensure root test/check commands execute it. Production build must be covered by an explicit validation command.

Give new architecture checks valid/invalid fixtures, including TSX and aliased/deep imports. Prefer semantic/import-aware checks over tests coupled to source spelling. Task 160 extends this same checker for data-boundary rules; do not create competing checker packages.

## Proof, test budget, and verification

Follow `docs/testing.md#control-panel-tests`. Add only meaningful shell behaviours/failure recovery; do not test pristine generated primitives, hook implementation details, huge DOM snapshots, CSS class strings, or coverage percentages for their own sake. Each test states its boundary.

A small Testing Library/MSW fixture may prove loading/error/render recovery. A browser test must prove built UI and real auth/BFF integration; reuse the existing fixture. Do not replace the live smoke with mocked `/api/*` and call it backend proof. Keep test users/contexts isolated; no arbitrary sleeps or blanket retries. Treat trace/screenshots as private.

Run actual existing/added commands in order:

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm check
# separately: existing focused deployed dashboard auth/browser smoke
```

Read current scripts before running. Ordinary checks remain SaaS-independent; record browser prerequisites and exact skipped/blocked external evidence. Verify the real CI trigger configuration; manual-only CI is not push/PR enforcement. Keep broader CI repair in Task 01 rather than silently claiming it fixed.

## Acceptance

- [x] Actual CLI-generated foundation (now `b1VlIttI`/Luma), required core dependencies, aliases, and lockfile are present without changing auth topology.
- [x] Shared strict TS settings and browser/Worker/tooling boundaries are enforced.
- [x] Shell/router/providers follow the guide; no monolithic bootstrap or competing UI/API owner remains.
- [x] Accessible responsive shell and recoverable app/route fallbacks work under production headers with safe reporting hooks.
- [x] Automated structural rules have positive/negative coverage and run for TSX; DOM tests and production build are discoverable.
- [x] Existing real auth/browser evidence remains valid; focused/full validation is reported accurately.

## Stop/report

Stop before HTTP policy/cache redesign (Task 160) or Projects work (Task 100). Report paths, CLI/preset/version evidence, dependency exceptions, TS/bundle boundaries, accessibility/CSP/fallback proof, exact checks and CI trigger status. Update active docs only to reconcile implemented ownership; keep adoption status truthful. No D1/process changes or Sentry rollout.
