# Task 364 — A Polished, Coherent Three-Step Project Creation Experience

**Status:** Queued
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** 361's actual rendered review, 363's first-entry behavior, and completed 359 components.
**Successor:** [365](365-project-destination-creation-handoff.md).

## Task-size gate / goal

One visual/interaction outcome: the existing creation flow feels deliberately designed and easy to understand while retaining its single Form and atomic creation semantics. Three milestones within the creation feature and actual shared primitive seams. No generic wizard framework, new backend, starter feature or design-system replacement. If post-359 code already satisfies an item, preserve it rather than repainting for task count.

## Required context / starting map

Read experience sections 4–5, design-system, frontend Form/Query/state rules, debugging and 361 findings. Inspect:

```text
apps/control-panel/src/features/project-creation/new-project-page.tsx
apps/control-panel/src/features/project-creation/new-project-page.test.tsx
apps/control-panel/src/features/project-creation/api.ts; queries.ts
apps/control-panel/src/features/project-creation/catalog-fixture.ts (test data only)
apps/control-panel/src/routes/_dashboard.projects.new.tsx
apps/control-panel/src/components/ui/ and packages/ui/src/  # current Field, Input, Button, radio/textarea primitives
apps/platform/src/projects/creation-catalog.ts              # read-only copy/policy source
packages/contracts/                                       # actual creation/catalog schemas
```

Baseline NewProjectPage owns values via TanStack Form and step via React; one submit function advances first/second stages and invokes creation only at review. Current imperative refs manage in-flight/inspect-only behavior; do not rewrite their semantics as a cosmetic refactor. Split presentational step source only where it improves clarity without duplicating Form state.

361 rendered evidence: the form has a 624px inner desktop decision column and no contextual summary; name lacks selected-starter context, idea is single-line, review lacks direct Edit actions. Preserve existing radio/field-error focus and unknown-result controls. For visual proof, compose synthetic eligibility with the current `PROJECT_CREATION_PRESENTATION` copy in the Node harness; `catalog-fixture.ts` uses placeholder descriptions and must not be treated as actual product copy. Keep backend imports out of the browser/reference graph. Coordinate the content h1 with `app/dashboard-layout.tsx`, which currently owns the small New Project shell h1.

## Engineering-quality gate

**A/B:** current form/schema/API and post-359 primitive variants remain authority. Catalog descriptions/availability/capability policy come from server data. Static key-to-icon/illustration lookup is presentation only; no second hardcoded starter catalog.

**C:** one live Form survives step navigation, sidebar/theme/viewport changes and same-scope catalog refresh. Back/Edit preserves values. Catalog changes cannot silently reset a dirty selection or allow an invalid final choice. Creation remains one awaited mutation, retries off and inspect-first when outcome is unknown.

**D:** optional idea remains private transient form data, never request/cache/URL/telemetry. Untrusted catalog/project text is ordinary escaped content. No permission or capability inferred from selected CSS. Credentials/model subscription/account questions are out of scope.

**E:** verify pinned Form subscriptions/field composition and native radio/textarea keyboard behavior. Follow existing shadcn/Base UI acquisition only for a missing primitive; no incidental stack upgrade. GOV.UK question/progress references inform clarity, not a requirement to adopt their styling or split into more stages.

**F:** theme, spacing, type, radius and motion reuse 353–359. Preserve existing 2,000-character idea limit and name/capability bounds. New repeated layout dimensions have one local owner, not app configuration or scattered magic classes. No query/test/runtime clock changes.

**G:** deliberate presentation -> actual before/after review; input lifecycle -> invalid/no request, back preserved, one click/Enter create; unknown -> actual existing failure controls. Tests target behavior, not long CSS snapshots or unchanged primitive internals.

## Locked screen composition

One content-level h1 says Create your first Project for verified first entry, otherwise Create a Project. Coordinate with shell heading/breadcrumb so the same title is not repeated three times. Add one short line: Choose a starting point. Your agent builds it with you. Keep the content region centered and bounded, roughly 68–72rem when available; main decision column plus a quiet 18–20rem contextual summary on wider screens, stacked on mobile. This is not a permanent secondary sidebar. Favor purpose, alignment and readable density over oversized blank space or nested Cards.

The compact progress indicator shows the existing three stages and current step with text/shape, not color alone. It is informational; Back/Continue and review Edit links own navigation. No auto-advance on radio selection, arbitrary percentage, timed animation or fourth welcome screen. Errors are inline, associated and reachable above the action row.

### Starter

Render actual available options as clear 2x2 selectable cards on desktop, one column on narrow screens. Use a recognizable existing icon, title, one concise purpose and useful capability summary. A small local static schematic is allowed only if it materially distinguishes App/Basic/Website/Game and is explicitly illustrative, not a simulated running customer app. No external images/fonts, fake preview, new illustration package or generated asset dependency.

Use real radio/fieldset semantics, visible selection/check and keyboard focus. Make the intended selection target generous without nesting a disclosure/link inside an interactive label that changes selection unexpectedly. Keep Technical details accessible but secondary. Disabled/unavailable choices come from the actual catalog; do not invent recommendations, premium status or unsupported toggles.

### Name and idea

Use associated shared Field/Input for name and an accessible **multiline textarea** for optional idea; adapt an existing primitive or acquire the missing one through current conventions. A useful example may be placeholder text, never a submitted default. Hint in one sentence that the idea stays in this browser flow and is copied for the agent. Enter inside textarea inserts a line break; it must not advance the wizard or create unexpectedly. Preserve name normalization/validation at its canonical owner and show correct field errors.

### Capabilities and review

Show readable Project/starter/database/account summary with Edit actions back to existing stages. Required capabilities are explained as included rather than styled like actionable switches. Optional DB remains the same actual input. Account registration policy remains the implemented source/catalog copy; no App-user creation here. Coming later is informational, not a disabled fake feature form.

One dominant Create Project action, one understated Back action, no competing Open/Connect action before creation. Pending says Creating Project; it must not imply building or deploying. Conflict/quota/server/unknown states preserve useful input and actionable inline recovery. A success destination is changed by 365, not partially implemented here.

## Scope / open decisions

Expected: NewProjectPage and a few feature-local pure step/summary components plus focused tests. Use `children`, explicit narrow props or supported Form field composition; no object schema describing an arbitrary wizard. Keep local Form types derived from canonical Zod and the current idea extension. Promote a visual pattern to shared UI only for actual matching consumers, not just because the local reference uses it.

No new routes/state persistence, backend mutation, source generation, capability policy, catalog ordering or success-routing changes. Exact responsive breakpoint, measured spacing and illustration need are selected from 361's rendered evidence within the approved direction.

## Milestone 1 — Build the intentional page frame and starter choice

Record source/Form/step ownership and the old state tests. Compose the shared frame, compact progress and responsive decision/summary layout. Upgrade only the starter presentation using real catalog data and supported radio semantics. Keep stable keys and actual disabled state. Reuse rather than duplicate post-359 heading/panel/button recipes.

**Validate:** no form reset or auto-advance; keyboard selection and active focus work; unavailable/catalog error states stay honest; first-entry and ordinary copy both fit.

## Milestone 2 — Improve fields, review and action hierarchy

Adopt multiline idea, associated description/error and stable form subscription. Compose capabilities/summary with correct Edit navigation and one submit action. Ensure Back/Continue buttons have explicit types, textarea Enter remains native and pending/inspect-only guards cannot be bypassed by another control. Keep the final payload explicit so UI-only fields cannot leak.

**Validate:** invalid name/idea sends nothing; back/edit retains values; four real catalog options retain policy; valid click/Enter sends once; idea is excluded; unknown response retains inspection-only behavior. Reuse the existing meaningful cases instead of a duplicated complete matrix.

## Milestone 3 — Rendered proof and cleanup

Review the same real/synthetic-safe screens captured in 361 at desktop/mobile and light/dark, including long text, radio focus, textarea editing, initial/catalog error, pending and unknown outcomes. Test 320px and zoom/short height: action/error content must not be hidden behind sticky controls or forced page overflow. Document concrete visual improvements, not simply a list of classes changed.

Extend the existing offline reference only with real presentational components. Remove replaced duplicate recipes, scratch mockups and temporary palette overrides; keep screenshot evidence private/synthetic. Update actual creation presentation documentation while leaving 365's future destination clearly pending.

## Failure/recovery / verification

Catalog refetch invalidates choice -> visible correction and preserved input, no automatic create. Whole-card click triggers disclosure/duplicate handler -> separate semantic targets. Responsive render loses values -> restore stable Form ownership. Summary differs from payload -> derive from same Form/catalog, no independent mirrors. Style hides unknown error -> restore inline recovery rather than toast-only feedback.

Selected `new-project-page.test.tsx` and the actual local browser fixture are the inner loop. Completion scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

No provider provisioning, full hosted auth/recovery or deployment. Existing data/back-end tests remain; local visual fixtures do not certify server behavior. Final proof uses cleaned intended source.

## Acceptance criteria

- [ ] page/progress/starter/summary hierarchy meets the actual reviewed composition, not a default stacked form with cosmetic borders;
- [ ] accessible differentiated catalog choices and optional multiline idea work on desktop/mobile;
- [ ] one Form and existing three-stage validation/back/submission/unknown semantics remain;
- [ ] policy summary and actual payload share authoritative data; no fake capability/build state or private-field leak;
- [ ] before/after light/dark/long-content/keyboard/reflow evidence was actually inspected;
- [ ] meaningful tests, current docs, final validation and debug-residue cleanup are complete.

## Stop / completion report

Stop at polished creation stages; canonical success routing is 365.

```text
Actual patterns/consumers reused:
State/schema/payload preservation:
Starter/field/review composition and accessibility:
Before/after screens inspected and visual corrections:
Focused tests / real local browser / final gates:
Failures and deliberately unchanged behavior:
Docs and debug residues removed / retained / unresolved:
```
