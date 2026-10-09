# Task 353 — One Editable Semantic Theme for Dashboard and Auth

**Status:** Queued — first design-system executable only after Task 302 completes.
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

- [ ] one editable CSS values owner with complete deliberate light/dark semantic pairs and no duplicate JS palette;
- [ ] Tailwind aliases/source discovery compile for actual dashboard/native Auth consumers;
- [ ] representative surface/status/portal values and color-edit propagation are proven in rendered CSS;
- [ ] no component behavior, theme preference/CSP, runtime or customer-source changes;
- [ ] editing/build docs reflect implemented truth and temporary overrides are gone;
- [ ] focused, generated/build and required fresh complete validation pass.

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
