# Task 353 — One Editable Semantic Theme for Dashboard and Auth

**Status:** Complete — 2026-10-09. Next executable: Task 354.
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Successor:** [354](354-shared-ui-variant-and-state-coherence.md).

## Task-size gate / goal

One outcome: the platform's editable visual values have one CSS owner whose aliases compile correctly for the actual dashboard and native Auth consumers. Three tightly coupled CSS/build milestones, no component restyling or shell rewrite. A palette/configuration framework is not needed.

## Why now / required context

The human wants later color changes without touching React. Read `docs/design-system.md`, frontend theme/build ownership, `docs/debugging.md`, and the installed Tailwind/shadcn package versions. Preserve 299–302's completed source/behavior and re-read all inputs after those tasks land.

## Current implementation / starting map

```text
packages/ui/style.css                 # imports, :root/.dark values, @theme inline mappings
packages/ui/loading.css               # small loading document styling; inspect inheritance
packages/ui/package.json              # public CSS/component exports and dependency declarations
apps/control-panel/src/style.css      # source(none) consumer registrations
apps/control-panel/vite.config.ts     # actual CSS/alias build boundary
packages/ui/src/loading-style.gen.ts  # generated output; find its source script before touching
apps/auth/package.json               # identify actual ui generation/check command
```

Trace Auth's existing CSS/font/brand generation input from package scripts, not an invented build command. Inspect current `components.json` and generated source paths. Expected new file is `packages/ui/theme.css`; exporting it separately is needed only if a real build consumer imports it, not for symmetry. Do not deep-import package internals to avoid fixing an export.

## Engineering-quality gate

**A/B:** existing shared stylesheet is the source of truth. Extract values; keep imports/mapping at its current owner, with no duplicate palette in dashboard/Auth JS. Preserve supported generated-output validation.

**C:** no mutable product state changes. CSS cascade order and dark/portal resolution are the correctness boundary. Native compiled CSS cannot silently remain stale while the dashboard updates through Vite. Repeated build from clean inputs must produce the same relevant styles.

**D:** CSS values are trusted repository source, not arbitrary runtime user input. No secrets/env/provider settings/theme-fetch endpoint. Generated App iframe and customer source remain independent; no global stylesheet crossing document boundaries.

**E:** verify exact pinned Tailwind v4 behavior for regular `:root` variables, top-level `@theme inline`, import order and explicit `@source` scanning [theme](https://tailwindcss.com/docs/theme), [source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files). Current docs do not justify upgrading. Confirm native Auth's actual pipeline can resolve the new CSS import.

**F:** visual tokens belong to UI CSS, not `@vibeeasy/config`, Doppler or browser localStorage. Reuse existing names/units; no duplicate breakpoint or state-duration values in React. Preserve ordinary runtime/test timeouts and theme preference semantics.

**G:** human edit -> theme.css; aliases -> compiled actual CSS; both consumers -> native/SPA sample render; missing input -> existing build/static check. No new API/Form/state machine proof is relevant here.

## Locked decisions and scope

Move color/status/brand-gradient values and common existing radius values into clearly labelled light/dark groups in `theme.css`. Keep semantic utility aliases and necessary base rules in `style.css`. Do not create a primitive palette tier plus generated JSON plus token transforms. Retain VibeEasy neutral/brand values initially; contrast defects may receive narrowly justified accessible corrections, not a new palette selection.

Inventory every consumed token, including borders, popovers, status pairs, ring, chart/sidebar legacy names still used, loading surfaces and root background. A declaration absent in this file may be supplied by another import: inspect assembled output before calling it broken. Every required light/dark token must resolve intentionally. Remove only genuinely unused duplicates after searching actual build consumers.

Keep namespace/API stability so component consumers still compile. Do not use `--*: initial`, erase default Tailwind scale, rewrite loading code or change Button default yet: 354 owns the gradient-to-solid contract. This task proves extracted values/aliases, not full primary-button editability until 354 lands.

## Implementation decisions open

Comment grouping, a few justified state-role aliases and source registration placement are local choices. Keep the smallest alias set needed by existing consumers. A temporary fixture can override semantic pairs to demonstrate inheritance; it is not a production second palette or runtime editor.

## Milestone 1 — Inventory and extract without drift

Record variable -> declaration -> utility -> actual consumer map and current compiled light/dark results for representative surfaces/statuses. Extract the values into `theme.css`, import it once in the correct cascade location and retain top-level alias directives. Use complete static class names and narrow source paths. Validate missing/duplicate/circular aliases with existing parsing/build capabilities or a small focused fixture, not a new general token validator.

**Gate:** dashboard and Auth generation can both load the new file; initial rendered values agree with the intended baseline, with any contrast correction documented.

## Milestone 2 — Prove actual consumer compilation

Regenerate/check Auth assets through the existing authoritative script; never hand-edit generated CSS or font modules. Compile the dashboard and check at least background/foreground, card, input/ring, sidebar and every existing status pair in actual rendered light/dark documents. Include a portal/popover sample to verify inheritance. Preserve CSP and font loading; no unsafe-inline/remote-font relaxation.

Change a semantic pair in an isolated local fixture or reversible theme edit and prove both build consumers reflect it. Missing shared-class scanning must fail the evidence; do not fix it with a monorepo-wide safelist. Restore test-only palette values before completion.

**Gate:** no second values source or stale generated consumer; current shared component behavior unchanged.

## Milestone 3 — Editing guide and clean final proof

Update `docs/design-system.md` and `packages/ui/README.md` to mark the actual file/command as implemented and show background/foreground/state pairs to edit. Update frontend's current token-owner sentence, preserving planned rail status. Add a small objective regression only for the new CSS/export/build contract if existing checks do not cover it. Remove temporary overrides and unused extraction residue before focused regression/final checks.

## Failure / recovery and proof obligations

Wrong cascade/light background/portal resolution -> fail rendered value/contrast proof, do not hardcode a fix in components. Missing @source -> fix exact registration. Native generated CSS stale -> generation check fails. Dark preference storage/CSP change -> out of scope, preserve owner. Unrelated customer artifact hash change -> remove accidental change and report; no publication. CSS extraction errors are local; no cloud retry/deployment needed.

## Verification ladder

Inspect installed package scripts and run the actual Auth generation/check first. These are completion scopes, not an every-edit sequence:

```bash
corepack pnpm --filter @vibeeasy/ui typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Confirm the Auth package name/command before invocation and substitute the actual current equivalent if renamed. Local browser review uses the existing owned fixture; no new cloud or Chromium-in-every-unit-test dependency. Final full gate is fresh according to implemented cache policy. Preserve exact passed/failed/unexecuted evidence.

## Acceptance criteria

- [x] one editable CSS values owner with complete deliberate light/dark semantic pairs and no duplicate JS palette;
- [x] Tailwind aliases/source discovery compile for actual dashboard/native Auth consumers;
- [x] representative surface/status/portal values and color-edit propagation are proven in rendered CSS;
- [x] no component behavior, theme preference/CSP, runtime or customer-source changes;
- [x] editing/build docs reflect implemented truth and temporary overrides are gone;
- [x] focused, generated/build and required fresh complete validation pass.

## Stop condition / non-goals

Stop at correct token ownership and compilation. No rail, primitive redesign, customer palette sync, theme editor, framework, dependency upgrade or deployment.

## Completion report

```text
Implemented:
Engineering evidence (authoritative owner, cascade/state, configuration, applicable rule/proof):
Research (installed pins and supported directives):
Tests and actual consumer builds:
Failure/recovery evidence:
Color-edit and rendered light/dark proof:
Docs impact:
Deviations and intentionally deferred work:
Debug residues: removed / intentionally retained with owner / unresolved:
```

## Execution evidence — 2026-10-09

Authoritative path: editable UI CSS -> existing Tailwind aliases -> dashboard Vite /
Auth ui:build. No mutable business state, provider action or theme-preference change.
CSS cascade and inherited root appearance own resolution; no API retry/race change.
Trusted repository values stay out of customer documents. Generated loading CSS
now includes theme + loading rules through the existing generator.

Inventory: 49 semantic values. Light background formerly came from loading.css
(`oklch(0.9702 0 0)`); it moves unchanged. All color aliases have concrete light/dark
values; radius and brand gradients deliberately inherit light values in dark mode.
Surfaces/text -> body, Card and AuthLayout; input/ring -> shared Input and focus
rules; status fill/text/border -> shared StatusBadge -> both source registrations;
popover -> dashboard overlays; chart/sidebar aliases retained for compatibility
(no current sidebar/chart utility consumer). Loading background -> auth-transition.
No palette or contrast correction was needed.

Research: pinned Tailwind and Vite plugin 4.3.3, shadcn 4.21.0, tw-animate-css 1.4.0.
Current official theme/source-detection docs and 4.3.3 release checked: regular root
values, top-level inline aliases, relative narrow @source with source(none) remain
supported. No dependency change.

Focused proof: two new token/loading-contract regressions passed. Formatting after
generation first detected stale loading output (one extra blank line); regenerated
through ui:build, unchanged regression then passed. Auth ui:check/UI typecheck/Auth
typecheck and actual dashboard build passed. Sandboxed Chromium could not acquire
macOS Mach ports; permitted local unsandboxed launch succeeded. Initial browser
fixture compared percent/decimal OKLCH strings for portal values; corrected it to
compare computed colors, with no product patch. Chromium then proved exact native
Auth baseline equivalence in light/dark, all 49 nonempty values, dashboard/Auth
body/card/input/status agreement and body-level portal/sidebar/ring inheritance.

Next experiment: reversible background/foreground pair edit, real Auth generation
and dashboard build, Chromium readback, then exact restoration and regeneration.
Question: do both actual compilation paths follow only theme.css? Static/unit checks
cannot prove native generation and bundled rendered propagation. Target: local build
assets only, seconds of compute; no DB/cloud/deployment. Save exact CSS outside the
repo, restore in finally/trap; close browser, delete owned fixture and backup.

Final full gate question: does the clean candidate preserve all deterministic
owners? Focused proof cannot cover cross-package generated/static/build regressions.
Run one fresh uncached pnpm check after restoration and cleanup; preserve first
failure logs, diagnose focused if needed. Existing gate owns fixture/container cleanup.

Color-edit experiment passed: temporary light #ddeeff/#223344 and dark
#112233/#eeddcc body pairs reached both compiled consumers and Chromium readback.
The original values were restored byte-for-byte; ui:build, ui:check, focused tests
and dashboard build passed again. Restored Chromium baseline/value/portal proof
passed again. No source registrations, package exports, fonts, components, CSP,
preference logic or customer artifacts changed.

Completion: one editable values owner and both actual compiled consumers verified.
Generated Auth/loading outputs updated only through ui:build. Color syntax remains
human-editable (the regression checks concrete declarations, not an OKLCH-only
format); the new test is included in existing Biome/tooling TypeScript ownership.
Tooling typecheck caught an optional regex capture; guarded it, then focused
typecheck/regression and the complete gate passed.

Fresh full acceptance: `corepack pnpm check` passed 32/32 tasks, zero cached,
1,850 Vitest tests plus existing Node/D1/static checks, 3m7.844s. UI/Auth typechecks,
Auth generation/check, dashboard build, docs and architecture checks passed.
Chromium compiled light/dark and alternate-pair proof passed; generated script-free
loading backgrounds also matched the shared theme in both appearances.

Docs impact: design-system, frontend and UI editing/build guide now identify the
implemented theme owner; queue advances to 354. Ordinary primary styling, local
reference, navigation rail and page adoption intentionally remain later tasks.
No deployment/cloud test or customer artifact change was needed or performed.
Debug residues: removed temporary fixture, CSS backup, overrides and build logs;
browsers closed, no local listeners/provider resources created. Complete-gate log
summarized here and removed after acceptance. No unresolved owned residue.
