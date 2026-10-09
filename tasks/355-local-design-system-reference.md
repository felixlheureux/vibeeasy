# Task 355 — Local-Only Actual-Component Design Reference

**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** [353](353-editable-semantic-theme-foundation.md), [354](354-shared-ui-variant-and-state-coherence.md).
**Successor:** [356](356-compact-navigation-rail-and-mobile-shell.md).

## Task-size gate / goal

One bounded tooling outcome: a human or agent can inspect the real UI and edit its colors locally without starting Auth, PostgreSQL, a Project or cloud resources. Three milestones maximum. Reuse installed Vite/React/Tailwind; no Storybook service, token editor, component framework or production debug route.

## Required context and starting map

Read design-system, local-development, frontend/build and debugging docs. Inspect existing fixtures before adding a parallel one:

```text
apps/control-panel/package.json; vite.config.ts; src/style.css
apps/control-panel/src/main.tsx; app/providers.tsx (actual path if moved)
apps/control-panel/src/components/ui/; components/shell/
packages/ui/package.json; theme.css; style.css; src/
apps/auth/package.json                   # independent generated CSS remains its current owner
vitest.root.config.ts; control-panel Vitest config; tsconfig.tooling.json
```

The planned implementation is a small explicit entry under a clearly nonproduction directory such as `apps/control-panel/design-reference/`, with its own minimal Vite config/entry and script. Pick the actual path once and document it. Reuse aliases and narrow CSS source registrations; do not import the application's session/bootstrap graph or automatically load the Cloudflare Worker plugin and its remote bindings just to render primitives.

## Engineering-quality gate

**A/B:** import real component exports and shared theme. The reference must not contain copied implementations or a second palette. Keep production-to-reference dependency forbidden; the reference may consume presentation-only product components through their legitimate local/package boundary.

**C:** only synthetic local interaction state exists. Reset fixtures deterministically; callbacks must not call real APIs. Theme preview follows the same `.dark` CSS contract, without replacing the production theme preference owner. Close owned listener/browser and restore temporary color overrides on exit.

**D:** no auth bypass, customer data, tokens, environment dump or live screenshot reference. Bind the dev server to loopback with documented conflict handling, no automatic alternate cloud profile. The existence of a hidden route/link is not production exclusion: code, HTML entry and fixture assets must not be emitted by the normal product build.

**E:** verify installed Vite separate-entry/config/build-root behavior and Tailwind `source(none)` paths. Reuse supported React/Base UI portal behavior; no package upgrade. A development flag in a production route is not assumed to exclude the module or data without checking built output.

**F:** use existing tool versions. Select a documented local-only available port without colliding with canonical 5173/8788 services; if a fixed new fixture port is chosen, keep it in that command/config owner and fail visibly on conflict. No provider RuntimeConfig or shared credentials. Do not add this browser server to ordinary unit tests implicitly.

**G:** actual component import -> visual/state parity; no network -> deterministic request interception/log assertion; production exclusion -> normal emitted files/import graph plus real path check; theme edit -> observed CSS behavior. These prove presentation, not backend integration.

## Scope / reference contents

Show only current maintained primitives and actual variants: primary/secondary/outline/ghost/destructive actions, input/Field labels/descriptions/invalid/pending examples, badges/statuses/alerts, Card/panel and a real menu/dialog where used. Include synthetic short/long labels, empty/error/loading/background-refresh samples and a representative table/settings composition from real presentation owners. Later children extend it only for actual new shell/patterns; don't prebuild speculative components here.

Use a small controlled Form demonstration only when actual TanStack Form behavior is relevant; no second form renderer. Demonstration callbacks remain local/no-op with explicit feedback. Do not use real signup/login endpoints or capture private information to demonstrate an error.

The document should provide one proposed script, for example `corepack pnpm --filter @vibeeasy/control-panel dev:design-system`, **only when that exact script is implemented and verified**. State it is an offline presentation reference, not an authorized dashboard or feature simulator. Theme values still live in `packages/ui/theme.css`; do not implement controls that write arbitrary colors into production storage/source.

## Milestone 1 — Isolated entry and asset graph

Create or adapt the smallest existing offline entry and one package script. Register exactly shared/demonstration class sources for this entry without expanding the normal product scanner to every fixture. Reuse package exports/aliases, installed font and actual theme import. Exclude the directory from normal public assets, Router generation and production entry graph; retain typechecking through a correct explicit local config or existing tooling owner.

**Validate:** starts on loopback with no DB/Auth/provider preflight and no network to application APIs; normal dashboard build remains unchanged except intentional common styles from 353/354.

## Milestone 2 — Useful actual-state catalogue

Compose the bounded state samples from real primitives. Add light/dark preview and viewport-friendly layout without copied tokens or real server state. Include portal positioning/focus samples and an accessible local navigation to sections. A human can edit the canonical primary or sidebar pair and immediately see the corresponding sample, including text/hover/focus, without changing TSX.

**Validate:** sample buttons/forms don't accidentally submit to the current origin/API; all controls have labels and keyboard behavior. Show unknown/error states as explicitly synthetic examples, never as real product truth.

## Milestone 3 — Production exclusion and editing workflow

Run the ordinary production dashboard and Auth builds. Inspect output for the reference entry/modules/fixture strings and verify an attempted reference URL does not load the gallery (SPA fallback may return product HTML, so HTTP status alone is insufficient). Confirm no registration in generated route tree or public directory. Add a small focused build/entry regression only where existing checks do not establish this; avoid a new bundler-analysis framework.

Document startup/shutdown, exact theme path, how to check paired colors, and what this reference does not prove. Update `docs/design-system.md`, `docs/local-development.md`, `packages/ui/README.md` and relevant testing discovery guidance. Delete scratch data/traces and leave only the intentional reference tooling.

## Failure / recovery cases

Occupied port -> actionable fail, no killing another process or auto cloud fallback. Missing styles -> fix narrow class scanning/exports, not copied CSS. Gallery imports API/session bootstrap -> remove dependency and prove zero API requests. Production bundle contains demo code/data -> block task completion, not hide navigation. Theme change persists after a diagnostic run -> restore intended source and report. Unsupported actual component cannot be rendered without feature state -> extract only a justified presentation seam or omit until the owning page task, not mock the entire product.

## Verification ladder

Use installed scripts and actual new path:

```bash
corepack pnpm --filter @vibeeasy/control-panel dev:design-system
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

The dev command is implemented. Browser checks run explicitly with `corepack pnpm --filter @vibeeasy/control-panel test:design-system` via existing Playwright ownership against the local fixture, not a new test runner. No cloud credentials, API calls, provider tests or deployment required. Use focused iteration and final fresh validation on cleaned source.

## Acceptance criteria

- [x] one documented loopback reference launches without Auth/DB/cloud resources;
- [x] actual shared components/theme, bounded synthetic states and accessible interactions are used without copies;
- [x] canonical color edits propagate without React edits or persistent arbitrary theme state;
- [x] no product API/network/data access and normal production routes/assets exclude the reference;
- [x] test/type/build ownership and human editing docs are clear and verified;
- [x] no leftover private artifacts/processes and required focused/fresh gates pass.

## Stop / non-goals

Stop at a useful local reference. No theme editor, public route, demo-product backend, source-token generator, external hosted catalogue, real-account fixture or incidental dependency upgrade.

## Completion report

```text
Implemented entry/script and exact local prerequisites:
Engineering evidence (real imports, local state, no-network, production exclusion):
Research/pins:
Tests and actual emitted-output review:
Human color-edit demonstration:
Failure/cleanup evidence:
Docs impact:
Deviations / deferred unavailable compositions:
Debug residues removed / retained with owner / unresolved:
```

## Execution evidence — 2026-10-09

- Entry: `apps/control-panel/design-reference/`; implemented loopback-only
  `dev:design-system` on strict port 5174. No Cloudflare/Router/session bootstrap,
  public assets or environment-file loading. Actual shared exports and existing
  Table/Menu/Sheet/Skeleton presenters; synthetic local state and TanStack Form.
- Research: installed Vite 6.4.3, Tailwind 4.3.3, Base UI 1.8.0 and TanStack Form
  1.33.5; reviewed [Vite 6 root/publicDir](https://v6.vite.dev/config/shared-options),
  [server/strictPort](https://v6.vite.dev/config/server-options),
  [pinned changelog](https://github.com/vitejs/vite/blob/v6.4.3/packages/vite/CHANGELOG.md),
  [Tailwind explicit source registration](https://tailwindcss.com/docs/detecting-classes-in-source-files)
  and [Base UI dialog](https://base-ui.com/react/components/dialog). No upgrade;
  separate entry uses supported installed configuration and retained portal APIs.
- Browser proof: actual Chromium at 1440/375/320/640px, light/dark; invalid/Enter/
  reset Form, actions, keyboard Menu/Sheet Escape focus return, no horizontal
  overflow, no external/API requests, page errors, cookies or persisted storage.
  Ordinary unit tests do not launch the new explicit `test:design-system` proof.
- Actual canonical primary/text/hover edit propagated via CSS HMR in both themes;
  original values restored and verified. Desktop light/mobile dark inspected.
  Sidebar composition remains Task 356; no speculative shell was added.
- Production proof: normal dashboard build rejects reference module imports;
  emitted dashboard/Worker files, Auth generated assets, public assets and route
  tree exclude reference markers. Actual compiled SPA asset fallback requests to
  reference directory/HTML/module paths do not render the gallery (not a hosted
  Worker/auth integration claim). Auth `ui:build`/typecheck and dashboard
  typecheck/build passed; docs/architecture checks passed.
- Failure evidence: initial sandbox blocked loopback listen (EPERM); same command
  passed with reviewed local-process escalation. Second launcher failed clearly
  with occupied-port error and left the owned first listener intact. Review found
  the synthetic long-label button's `shrink-0` exceeded mobile available width;
  added local `max-w-full` and reflow passed. Initial diagnostic restoration check
  measured a color mid-transition; stable token measurement fixed that harness,
  and unchanged theme/edit/restore behavior passed. No timeout increased.
- Final-gate question: does the cleaned candidate preserve every deterministic
  repository owner? New evidence: focused Chromium, normal builds/types and
  docs/architecture passed. Cheaper checks cannot cover all required Task-355
  acceptance owners. Scope: fresh `corepack pnpm check`, local test/build/DB
  resources only; no provider/cloud suite/deployment. Existing suite cleanup owns
  its fixtures; reference listeners/browsers already closed. Temporary review
  scripts/screenshots and diagnostic context removed; theme diff is empty.

Docs impact: updated design-system, local-development, testing and shared UI
README for actual command, ownership, editing and production-exclusion proof.

### Final acceptance

Fresh `corepack pnpm check` passed: **32/32 tasks, zero cached, 1,850 tests**
(3m18s). Final dashboard typecheck and explicit Chromium proof passed again
against fresh gate outputs. Browser origin derives from Vite's resolved address,
so the port has one config owner. Final docs/static link and diff checks passed.
No cloud/provider test or deployment was required or performed.

Debug residues: removed temporary review script, screenshots, diagnostic context
and gate log after preserving bounded evidence here; reference Vite dependency
cache removed. Theme/generated Auth/loading diffs are empty. Owned browser
contexts, manual reference and proof listeners closed; port 5174 is free.
No intentionally retained debug residue or unresolved owned resource.

Next executable: [356](356-compact-navigation-rail-and-mobile-shell.md).
