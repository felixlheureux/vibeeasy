# Task 364 — A Polished, Coherent Three-Step Project Creation Experience

**Status:** Complete 2026-10-09 — local implementation and rendered acceptance.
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

- [x] page/progress/starter/summary hierarchy meets the actual reviewed composition, not a default stacked form with cosmetic borders;
- [x] accessible differentiated catalog choices and optional multiline idea work on desktop/mobile;
- [x] one Form and existing three-stage validation/back/submission/unknown semantics remain;
- [x] policy summary and actual payload share authoritative data; no fake capability/build state or private-field leak;
- [x] before/after light/dark/long-content/keyboard/reflow evidence was actually inspected;
- [x] meaningful tests, current docs, final validation and debug-residue cleanup are complete.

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


## Implementation and rendered evidence — 2026-10-09

Starting revision: `69557a6417b6c09d42d8a3d4b8a1017bd0d842b0`, initially clean.
Authoritative path remains NewProjectPage's single TanStack Form, canonical Zod
creation schema, scoped catalog Query, explicit three-field mutation and existing
inspection-only controller. PostgreSQL creation admission and success routing are
unchanged. Pure StarterChoices/ProjectContext receive live values; the static icon
lookup determines no policy, availability or ordering. SectionHeader/panel,
Field/Input/Button, semantic tokens and compact shell are reused.

Composition: one content h1 with the small shell breadcrumb; bounded 72rem frame,
19rem wide-screen context column, compact numbered/text/current-step indicator;
catalog radio cards show recognizable icons, purpose and real capability summary.
Whole label selects; its technical disclosure stays outside. Required Database
is explanatory included text, optional Database keeps the actual checkbox.
Name has starter context; the optional 2,000-character native Textarea shares the
existing Input style recipe and preserves native Enter. Review Edit returns to
existing stages, and pending/unknown locks include both new Edit actions. Removed
catalog selection/newly required Database shows correction without resetting input
or admitting an invalid create. The explicit request continues to exclude idea.
The existing handoff h1 now owns the heading after the shell changes to breadcrumb;
its destination and transient state remain Task 365's starting point.

Research checked current official [TanStack Form concepts/subscriptions](https://tanstack.com/form/latest/docs/framework/react/guides/basic-concepts)
and [native textarea behavior](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/textarea)
against installed Form 1.33.5 source and existing Field/Subscribe composition.
No dependencies or provider behavior changed. Native arrow-radio, disclosure and
multiline behavior were observed in Chromium, not inferred from JSDOM.

Question before local builds/browser: does actual compiled layout support the
approved hierarchy and native controls under asset CSP? Source/JSDOM cannot prove
layout/focus/scroll; provider compute adds no relevant evidence. Target: owned
loopback Vite preview of normal dist/client, installed Chromium, current server
presentation copy composed with synthetic catalog eligibility in Node only.
Cleanup: close browser/listeners in finally and remove owned scratch/captures.
The full gate asks whether this cleaned candidate preserves all deterministic
repository owners; focused creation and browser results cannot answer that.
No deploy, provider provisioning, remote bindings or customer data were used.

Before captures at 1440/320 light/dark show the narrow 624px column, single-line
idea and absent context/Edit. After proof covers 1440/375/320/720 light/dark, long
Unicode names, native keyboard/focus and 360px short-height actions. 720x450 is
zoom-equivalent reflow, not native browser-menu zoom. Representative original
images were opened for starter/name/review, required policy, first-entry,
validation, catalog error and unknown states. Capturing every combination is not
claimed as individual manual inspection. The reviewed result gives the decision
more usable width, distinguishes starters, makes context visible and keeps the
main action/recovery readable in normal document scroll.

Visual correction: the first mobile review gave Edit labels too much column width,
squeezing the name; review rows now stack below sm and long values wrap. Initial
loopback EPERM was rerun with authorized local execution. A refresh test's online
event did not refetch a still-fresh Query; the test now explicitly invalidates the
real scoped Query without changing freshness or clocks. Required-checkbox tests
now assert included text/no fake toggle. The added breadcrumb received a distinct
accessible name to retain unambiguous global navigation. First-entry proof now
awaits catalog radios independently of the heading, which intentionally appears
while catalog loading. Shared-source compilation made Auth CSS stale; regenerated
its canonical asset and passed ui:check. No test/security/clock bypass was added.

Focused UI: 37/37 across creation (21) and first-entry (16), including invalid name,
oversized idea/no write, multiline Enter, Back/Edit, four policy choices, changed
catalog policy, safe error, response-loss inspection, duplicate prevention and
explicit idea-free payload. Focused compiled creation matrix passed, including
pending/unknown/conflict, error/loading recovery and verified first-entry wording.
The persistent browser owner is integrated with test:design-system; server copy
is imported only by Node browser harnesses, never product/reference browser code.

First fresh full gate passed 32/32 tasks, zero cached. Final keyboard review then
reproduced the new Edit starter focus loss in one selected unchanged test:
the removed Edit button left body focused because the old effect excluded step 1.
The focus owner now observes actual step transitions (including return to Starter)
without focusing initial entry. The same regression is asserted in UI and compiled
Chromium. This new failure evidence justifies focused regression/build/browser
and one fresh final gate; the first gate is not final acceptance for that correction.
The required-policy recovery follow-up also reproduced a checked-native-radio
trap: selecting it again cannot emit onChange, so the old false Database value
kept create blocked. Explicit Continue from Starter now accepts the displayed
required policy, with no refetch effect or dirty name/idea reset. The focused
changed-policy test proves this recovery. No provider or clock change is involved.
Final acceptance: cleaned-source `corepack pnpm --filter @vibeeasy/control-panel
test` passed 221/221, typecheck and build passed; final `test:design-system`
Chromium passed (including restored Starter focus). Fresh final `corepack pnpm
check --summarize` passed 32/32 tasks, zero cached, 1,881 tests in 3m14.898s.
This includes final architecture, docs/static, generated Auth parity and all
required deterministic owners. Separate focused docs/architecture/Biome and
`git diff --check` also passed. No provider/cloud suite or deployment was required
or run by this presentation task. Existing bundler/binding/controlled-runtime
warnings were unchanged; no final failure or waived gate remains.
Docs impact: updated first-project-experience, control-panel-frontend,
design-system and testing for the implemented composition and explicit browser
proof. Provider/cloud tests are excluded by this presentation task, not waived
server acceptance. Success destination/setup work remains in 365–368.
Debug residues: scratch runner and 95 owned private synthetic captures removed;
first failures are preserved above as bounded redacted observations. All 18 owned
intermediate logs are removed after preserving their findings here. Normal ignored build outputs, Turbo summaries and default Wrangler logs are
intentionally retained as workflow-owned outputs; no custom probes, bypasses,
configuration overrides or unresolved owned resources remain. No provider
resource was created.

Next executable: **365**.
