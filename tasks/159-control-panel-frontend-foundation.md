# Task 159 — Control Panel Frontend Foundation

**Priority:** P0 — foundation landed; scoped preset/form follow-through pending before Task 161

## Task-size and engineering gates

One outcome: turn the existing authenticated shell into the executable example of the approved frontend stack and structural/UI rules. Apply `TEMPLATE.md` and `docs/task-authoring.md`; this is not a Projects feature or auth rewrite. Boundaries are package/tooling, shell composition/design system, and their conformance proof. Maximum three milestones.

Task 99 remains completed auth work. Task 160 owns HTTP/error semantics and authenticated cache lifetime. Do not combine them into one oversized implementation. Split a newly discovered independent build/provider defect rather than expanding this task.

**Post-review status:** preserve the landed implementation and original checked acceptance below. The user's clarified preset-fidelity and real Form-adoption requirements are tracked in the pending follow-through section; do not repeat installation or rebuild the foundation. Task 161 still owns startup and Task 160 still owns data/cache policy. The current `b1VlIttI`/Luma selection supersedes b0/Nova and must be preserved.

## Context and starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/control-panel-frontend.md`, `docs/testing.md`, and `docs/configuration.md`.

Inspect current `apps/control-panel/{package.json,vite.config.ts,tsconfig.json,vitest.config.ts,src/main.tsx,src/style.css,src/worker.ts,public/_headers}`, root TS/Biome/workspace scripts, `scripts/check-architecture.ts`, and existing dashboard cloud smoke. These are starting points, not permission to overwrite newer correct work.

At review commit `8ae0743`, main.tsx combines identity fetch/UI, inline Query settings, manual URL parsing, Router, and bootstrap. The required shadcn/Tailwind/Form/router-plugin/error-boundary setup is absent. The frontend TS config does not extend root strictness, and the architecture scan excludes this app and TSX. Task 160 fixes the data-specific parts; establish their module seams without changing semantics here.

## Required decisions

- Preserve the real `dash.vibeeasy.dev` → same-origin Worker → Platform → Auth path, host-only HttpOnly cookies, anti-CSRF/origin checks, server-side authorization, and current deployment bindings. No separate dev dashboard, SSR, local token storage, or new auth system.
- Install/configure the core stack in the frontend guide. Optional catalog packages are not mandatory. Do not create empty stores/features merely to use a dependency.
- Use repository versions/peer compatibility, package manager, direct dependency ownership, root lockfile, and generated Worker types. No unrelated monorepo upgrade.
- Preserve native sign-in/out POST transport. Sign-in must use TanStack Form plus a shared Zod input schema before handing off to that transport; native POST is not a validation exemption. Fieldless sign-out remains a simple action. Use generated Field/Input/Error/Button components without visual overrides.
- Preset appearance is locked at generated source, theme/global CSS and each usage unless the user explicitly requests a scoped change. Use supported variants/sizes/states and layout-only composition; no agent-approved redesign or custom error/focus styling.
- `main.tsx` becomes bootstrap-only; app providers/router/QueryClient, typed file routes, feature auth presentation, and shared shell/UI have explicit owners. Query transport extraction is structural here; Task 160 finalizes it.
- Shared UI/lib modules do not import feature internals. No duplicate domain API files under both features and lib. No primitive wrappers, view-model/DI/framework ceremony, or speculative folders.

## Narrow upstream research

Inspect pinned package versions and current official compatibility before installing. Check the shadcn CLI's selected preset resolution, current Vite/Tailwind integration, TanStack Router plugin/file-route generation, React error-boundary/reset behaviour, and the selected primitives under the production CSP.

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

Compose CLI controls without restyling their appearance, retaining accessible email/password autocomplete, labels, error descriptions, native form names/actions, and keyboard submission. Use TanStack Form according to the follow-through below. Authenticated copy says signed in, not workspace ready. Keep initial load, unauthenticated, auth-service-unavailable, and success states distinct.

Provide a small outer render fallback and Router error UI that preserves usable shell navigation when possible. Do not wrap every primitive. Fallbacks work without the failing feature; retries reset the correct route boundary, do not create reload loops, and do not promise to replay mutations. Expose one small unexpected-error callback/reporting seam with allowlisted context; Task 160 wires normalized request errors, Tasks 111–112 add Sentry. No raw credential/form/query-string output, duplicate capture layers, or telemetry framework.

Require semantic landmarks/headings, visible focus, sensible dialog focus return when applicable, no hover-only controls, reduced-motion behaviour, and narrow-width/zoom reflow. Target WCAG 2.2 AA while preserving the chosen preset's input and button dimensions; use layout and spacing to meet applicable target-size criteria. Report an unresolved conflict rather than self-authorizing an override. Do not add a theme selector or unrelated navigation feature.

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

## Original foundation acceptance — retained completion record

- [x] Actual CLI-generated foundation, required core dependencies, aliases, and lockfile are present without changing auth topology.
- [x] Shared strict TS settings and browser/Worker/tooling boundaries are enforced.
- [x] Shell/router/providers follow the guide; no monolithic bootstrap or competing UI/API owner remains.
- [x] Accessible responsive shell and recoverable app/route fallbacks work under production headers with safe reporting hooks.
- [x] Automated structural rules have positive/negative coverage and run for TSX; DOM tests and production build are discoverable.
- [x] Existing real auth/browser evidence remains valid; focused/full validation is reported accurately.

These checks retain the original implementation's reported acceptance, not proof of the new clarification. Do not reset or reimplement the completed foundation.

## Pending post-review follow-through — preset fidelity and Form adoption

**Review point:** the foundation is present in `d3539e2`; subsequent commits through `6fe6070` changed the selected preset to `b1VlIttI`/Luma and aligned docs/config/checks. Preserve that newer work. `session-view.tsx` still has an uncontrolled sign-in form with native `required`/email validation, no `useForm` or Form fields. The installed Form dependency and form-attribute tests do not establish adoption. `style.css` also adds a global `:focus-visible` rule. Inspect the latest source before correcting anything.

Apply the frontend guide's hard appearance rule to source, theme, usages and global selectors against the currently recorded Luma CLI output, not the old Nova baseline. Review the global focus override against the preset; preserve accessible focus through supported behaviour rather than a competing blanket style. Restore accidental overrides only, keeping auth/handlers/semantics. Supported variants, layout-only width/placement and Skeleton geometry remain valid; blanket bans on className are not the rule. Any further appearance/preset change needs the user's explicit scoped request, never agent preference, generic polish or an unverified accessibility justification.

Use the existing sign-in form as the small working example:

1. Extract a form component as needed so `useForm` remains unconditional. Form owns editable values, touched/errors and submit lifecycle, with typed defaults and narrow field/subscription APIs. Remove mirrored React/store form state; do not create a form framework.
2. Reuse a shared sign-in Zod input schema, adding only the existing accepted request shape to `@vibeeasy/contracts` if missing and using it at the existing transport boundary. Auth remains authoritative. Do not impose signup password policy, normalize passwords, copy backend SDK code, or duplicate regex/limits in components.
3. Use the pinned supported Standard Schema validators directly. Wire Field values/change/blur/name/id/autocomplete and associated preset FieldError/aria-invalid/data-invalid output. Always validate submission; show correction/blur feedback without initial untouched errors. `canSubmit` alone is not evidence untouched data is valid. Prevent browser validation bypassing the agreed inline feedback; native constraints may supplement, not replace Form.
4. Click and Enter enter one `form.handleSubmit` path. Only its validated success callback hands data to the existing same-origin native POST. Preserve cookie/redirect/CSRF/encoding semantics. Prevent recursive events, pre-validation sends, duplicate sends while navigating, and disabling named inputs before serialization. Derive state from Form; allow at most a narrow native-navigation handoff guard where genuinely necessary, not a second form state machine or auth API stack.
5. Parse shared schema output at the submission/API boundary when transformations matter; Form validation alone does not provide transformed values. Keep passwords in transient form memory only, never Query data/mutation history, storage, URLs, logs or telemetry. Clear secrets on failed auth/teardown; retain useful non-secret input where native navigation permits without persistent credential storage. Safe supported field errors belong in Form metadata, general errors in the summary. Do not reset dirty forms on background refetch or invent field errors the server did not return.

Recheck the pinned Form APIs using https://tanstack.com/form/latest/docs/framework/react/guides/validation , https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling and https://ui.shadcn.com/docs/forms/tanstack-form . Upstream example styles/rules do not override this project's preset and shared-schema choices. Fieldless sign-out and Router-owned search/filter navigation do not require artificial Form state. Later product forms await existing feature mutation promises and reuse this pattern.

**Focused proof:** invalid input shows associated errors and sends no POST; correction produces one valid click or Enter submission; pending repetition cannot duplicate it; safe auth failure clears secrets; the existing real browser auth journey still passes. Include autofill-compatible event wiring and transformation behaviour only where relevant. Form method/action attributes and package/import presence are not substitutes. Keep HTTP-fixture evidence separate from actual backend proof and never record real passwords in artifacts.

Extend the current conformance checker only for explicit consumer/global appearance override patterns, with valid/invalid examples and review of the remaining diff. No new screenshot system, CSS-class snapshots, baseline rewrites as approval, or speculative form interpreter. Preserve narrow generated lint exceptions and functional accessibility fixes; re-run lint after regeneration rather than declaring raw CLI output exempt.

- [ ] Current Luma preset/config/provenance is preserved; any further visual change has an explicit scoped user request.
- [ ] Component appearance is preserved at source and usages; global focus/other overrides are reviewed without losing accessible behaviour.
- [ ] Real sign-in uses TanStack Form/shared schema/preset field errors, with invalid/no-request and valid/single-submit proof through unchanged auth transport.
- [ ] Pending/failed submission, secrets, field associations and native-navigation handoff are covered by focused tests and the existing real browser journey.
- [ ] Focused/full validation, remaining external blockers and conformance evidence are reported; earlier completion history remains intact.

## Stop/report

Stop after this scoped follow-through, before startup changes (Task 161), HTTP/cache redesign (Task 160), or Projects work (Task 100). Report actual preset/CLI provenance, any user-requested visual exceptions, restored overrides, real Form/schema/submit owners, tests and preserved backend/auth evidence. Keep active docs concise and status truthful. No D1/process changes, broad UI redesign or Sentry rollout.
