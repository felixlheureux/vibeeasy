# Task 354 — Coherent Token-Driven Shared UI Variants and States

**Status:** Complete — 2026-10-09. Next executable: Task 355.
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** [353](353-editable-semantic-theme-foundation.md).
**Successor:** [355](355-local-design-system-reference.md).

## Task-size gate / goal

One outcome: the existing shared controls and surfaces consistently implement the semantic theme, including an ordinary solid primary action and accessible interaction states. Up to three milestones inside the existing UI owner and its actual consumer regressions. Do not restyle every route, move every dashboard primitive into a package, or create a new design-system library.

## Required context and starting map

Read `docs/design-system.md`, frontend customization/Form rules and debugging policy. Inspect:

```text
packages/ui/src/button.tsx             # Button, buttonVariants, default gradient + text-white
packages/ui/src/input.tsx; field.tsx; label.tsx
packages/ui/src/card.tsx; badge.tsx; status-badge.tsx; alert.tsx
packages/ui/src/auth-credentials.tsx; auth-layout.tsx
packages/ui/theme.css; style.css       # after 353
apps/control-panel/src/components/ui/  # existing re-exports/local Base UI primitives
apps/control-panel/src/features/auth/  # real Form consumers, not rewritten here
apps/auth/                            # actual native credential/consent consumers
```

The file list is an inspection map, not a requirement to edit every module. Identify repeated treatments and the actual callers before changing defaults. Existing `buttonVariants` may style Router links; preserve those uses without nested interactive elements. `StatusBadge` already centralizes five tones and does not itself announce every status as a live region.

## Engineering-quality gate

**A/B:** reuse Base UI primitives, CVA, `cn`, Field and shared auth presentation. Do not add parallel AppButton/FormField wrappers or replace the provider stack. Shared code remains presentation only, with explicit public exports.

**C:** native/SPA submit and disabled/pending behavior is unchanged. No new local copies of Form state, identity or query results. Changing a variant/class cannot create duplicate submissions, erase unknown-outcome feedback, reset a form or change link navigation semantics.

**D:** preserve labels/descriptions/IDs, current autocomplete/password privacy, focus visibility and disabled/invalid states. Native Auth must still work through its existing supported no-client-script transport; do not make styling depend on a new theme script or JS-only submit. No CSP relaxation, credential logging or App-user administration.

**E:** verify installed Base UI render/props/ref composition against [composition](https://base-ui.com/react/handbook/composition), and actual CVA/React types. Forward supported DOM and ARIA props without clobbering handlers/ref; no invented generic polymorphic API. Use the existing CLI only for a genuinely missing primitive, not to regenerate customized working files.

**F:** use 353 semantic values and existing spacing/radius/type scales. Meaningful motion/shape values have the shared CSS/variant owner, not per-feature literals or RuntimeConfig. Keep upstream business/query timeouts and retries unchanged.

**G:** changed variant -> actual computed theme/state; changed input affordance -> real click/Enter/error flow; shared auth -> both native and SPA consumers; unchanged domain state -> existing tests, not synthetic new booleans. No DB/provider redesign applies.

## Locked decisions / scope

The default primary Button becomes solid semantic `primary` background with `primary-foreground`; remove the unconditional image and literal white override from that variant. Preserve existing variant names/caller compatibility. Use an explicit `brand` treatment only if an actual current action has a justified brand-gradient need; do not scatter per-page gradient classes or force all primary actions to use it. Existing V assets are not recolored.

Preserve outline/secondary/ghost/destructive/link roles. Keep destructive meaning separate from brand; ensure its foreground/background/focus pairs are accessible. Existing `size` API can remain, with a small utility/touch option only when genuinely needed by the later rail. Do not shrink all interactive controls to the 12px metadata scale. Native button `type`, link semantics and pending event suppression remain consumer-owned as today.

Harmonize only actual inconsistency in shared Input/Field/Card/Badge/Alert recipes: semantic surfaces, border/ring, typography, radius and minimal tactile treatment. Use state data/ARIA variants from the installed primitive, not duplicated React hover/focus state. Limit transitions to intended properties and honor reduced motion. Slight pressed relief must not move surrounding layout or obscure focus; forced-colors keeps visible controls.

No blanket `className` prohibition, exact preset snapshot, per-page `!important`, broad ancestor selector or wrapper merely hiding a margin. Do not extract a generic Box/Text API. Keep consumers responsible for field validation, selected state, messages and live announcements.

## Implementation decisions still open

Which already-existing variant needs a small correction, exact token aliases and a minimal style test owner may be chosen from actual consumers. Prefer fewer changes where the existing primitive already satisfies the contract. Not every control must receive a new custom shadow or additional prop.

## Milestone 1 — Audit and correct action variants

Map current default/variant usages in dashboard/Auth, including links using `buttonVariants`. Record active/hover/focus/disabled/invalid states and intentional existing brand usages. Implement solid default and any explicitly warranted brand variant at the original owner. Remove only duplicate consumer recipes rendered obsolete by this change, not unrelated route layout.

**Validate:** a semantic primary pair edit changes actual button background/text; every existing caller still gets the correct underlying element and click/Enter behavior. Check contrast across any retained gradient's least-contrasting area rather than its average.

## Milestone 2 — Apply shared surface/input coherence

Correct the relevant shared control recipes and state tokens without changing structure or Form ownership. Preserve Field association, errors, destructive feedback, status wrapping and contrast. Native Auth CSS compilation must include all new literal variant classes. Verify hover/open/selected semantics for shared usage where applicable; don't add unused interaction variants to static cards.

**Validate:** real SPA and native credential presentations keep labels, browser autocomplete, focus and invalid/no-request plus valid/single-submit behavior. Verify a menu/link consumer still composes correctly. Product mutations use existing fixtures; tests are not a new fake auth implementation.

## Milestone 3 — Regression, review and cleanup

Run focused changed-consumer tests and inspect actual compiled light/dark renders at desktop/mobile. Preserve relevant input-error/password teardown and SignOutButton tests. Add only regressions for the changed contract, not a test of every unchanged Base UI behavior. Update the component-role table and actual current button/token paragraphs in frontend docs; record removed overrides and intentional retained usages. Remove temporary palette CSS/screenshots with private data before final checks.

## Failure / recovery cases

Literal color/image still wins over theme -> fix shared variant, not another override. Ref/handler/ARIA lost through composition -> restore supported primitive contract. Long text/disabled/forced-colors hides action meaning -> fix appropriate owner. Native compiled Auth missing new class -> correct exact source scanning/generation. Mutation behavior changes -> stop presentation work and restore its owner; no broader backend fixes hidden here.

## Verification ladder

Use actual current test project/file names for sign-in/shared presentation and existing native browser proof. Completion commands include:

```bash
corepack pnpm --filter @vibeeasy/ui typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Verify package/script names first; this list describes final evidence, not every-patch execution. Actual native Auth and SPA compiled browser review is required, but no hosted account creation/recovery suite or deployment is needed for pure variant changes. Record any unavailable local-browser prerequisite honestly.

## Acceptance criteria

- [x] primary action and states follow editable semantic pairs, with no implicit gradient/literal foreground override;
- [x] existing useful variant/element/props/ref behavior is preserved without a parallel component layer;
- [x] shared surfaces/fields/statuses are coherent in light/dark and accessible focus/disabled/error states;
- [x] native Auth and SPA Form/credential/privacy semantics remain, with actual compiled consumer proof;
- [x] only meaningful changed behavior gets focused tests; removed duplicate recipes and docs are reconciled;
- [x] fresh final validation and clean debug-residue evidence are recorded.

## Stop / non-goals

Stop at shared primitive coherence. No rail, whole-page redesign, extra form/state framework, dependency update, new provider call or generated customer theme change.

## Completion report

```text
Implemented:
Engineering evidence (reuse, state/props/refs, token owner, applicable proof):
Research and exact pins:
Tests / native and SPA builds:
Rendered states and contrast evidence:
Failure/recovery and cleanup:
Docs impact:
Deviations / intentionally unchanged primitives:
Debug residues removed / retained with owner / unresolved:
```

## Execution notes — 2026-10-09

Authoritative path: shared CVA/semantic CSS -> dashboard Vite and native Auth
ui:build. Presentation only; consumer Form/Router and application services keep
state, submit, race, retry and unknown-outcome semantics. Trusted CSS stays in
platform documents; no customer artifact or provider mutation. Cleanup owns only
local review fixtures, screenshots, browsers and test-created PostgreSQL resources.
Docs impact: design-system, frontend and shared UI editing guide (plus documentation
index reflecting the now-solid default).

Audit: primary/default is used by native Login/Create Account/Continue/Approve,
SPA credential/security/creation actions, and Router handoff/creation links.
Outline social/native Deny, secondary/ghost/link navigation and utility actions
retain their roles. No current action justifies a brand-gradient variant; removed
unused gradient values, with V assets untouched. StatusBadge already wraps long
labels and leaves announcements with features; Field/Label association and auth
presentation structure need no rewrite. Card now uses the semantic border role.
Opaque rings and stronger input borders correct previously translucent/low-contrast
control boundaries; destructive shared recipes reuse existing danger trios.

Research: Base UI 1.8.0 Button types/source and current official composition docs
(require DOM props/ref forwarding through render), CVA 0.7.1 variant types/docs,
React 19.3.0 DOM props, Tailwind 4.3.3. Existing spread/render/ref composition is
retained; no dependency or polymorphism change. Sources:
https://base-ui.com/react/handbook/composition,
https://cva.style/getting-started/variants/,
https://react.dev/reference/react-dom/components/common.

Focused evidence: 34 dashboard tests (credential invalid/no-request, valid click/
Enter/single-submit, pending suppression, SignOutButton, security password teardown,
status wrapping) and two root theme tests passed. UI typecheck and actual Auth
ui:build/dashboard build passed. Sandboxed dashboard build reported a denied
Wrangler log path despite successful compilation; normal permitted build passed.

Native style regression first selected a social submit control; corrected to the
accessible Login action. The next read caught an in-progress theme transition;
condition-based polling now waits for the actual primary pair, without sleeps,
longer timeouts or product patches. Existing real PostgreSQL/workerd Chromium
native CIMD/public/confidential login/signup/consent/callback proof then passed
(1 selected, 1 unselected). Native CSP/script-free transport remains tested.
Temporary review harness compilation/static-server corrections affect no product
code. Its color probes disable their own transitions for stable measurement.

Final gate question: do the clean shared recipes/generated assets preserve all
repository owners? Focused style/form proof cannot establish every compilation,
DB/runtime and architecture invariant. Run one fresh uncached pnpm check after
local review cleanup; existing harness owns exact resource teardown. No cloud,
deployment, image build or physical Project reset is needed for this CSS change.

Compiled Chromium review: actual dashboard SPA bundle and native Auth presentation,
light/dark at 1280px, 375px and 320px, passed primary pair/hover readback, no image,
keyboard focus, reflow, reduced motion and forced colors. Primary text contrast
17.18:1 light / 14.23:1 dark; input border/effective fill 3.95:1 / 3.01:1; opaque
ring/card 7.81:1 / 6.94:1. Screens reviewed with synthetic credentials only.
SPA invalid/no-request, one Enter failure and password clearing also passed in
Chromium (controlled transport fixture, not backend authentication proof).

Forced-color review found outline width alone retained outline-style:none; added
explicit solid outlines to Button/Input/Badge. Native browser regression covers
that exact failure. Invalid-state translucent shadows could override the opaque
focus color; removed those overrides while retaining destructive field borders,
Field error text and caller-owned ARIA/errors. Actual compiled Input fixtures
prove valid and invalid focus ring equality; native regression restores its
style-only ARIA fixture before all real submissions.

Reversible color edit: changed only theme.css primary/foreground/hover values to
alternate high-contrast pairs, rebuilt both actual consumers and passed Chromium
readback. Exact original theme restored in finally; regenerated Auth/dashboard
and restored browser matrix passed. No palette override is retained.

After scratch-harness removal: dashboard full owner 201/201 tests, root theme 2/2,
UI and Auth typechecks (including ui:check/generated Worker types), and final real
native browser selected regression passed. Native proof uses isolated PostgreSQL,
workerd and ordinary signup/login/consent; owned listener/browser/database cleanup
completed through the existing fixture. All shared roles keep original exports,
variant/size APIs and props/ref/event composition. Label, auth layout/credentials
and StatusBadge intentionally need no structure/state changes.

First full gate stopped at tooling TypeScript after 22 successful/30 admitted tasks
(zero cached), 1m24.088s: browser probe `document.body.append(HTMLSpanElement)`
resolved to Cloudflare's HTMLRewriter Element overload in the mixed DOM/Worker
ambient environment. This is the first failing boundary; consumer tests/builds
had passed. Hypothesis: standard DOM appendChild avoids that overload collision
without a cast or compiler weakening. Focused OAuth-browser tsc and unchanged
native regression are the smallest sufficient verification. Replace append only;
then rerun the required fresh complete gate, with no timeout/coverage change.

Hypothesis confirmed: focused OAuth-browser TypeScript passed with appendChild;
unchanged native browser regression passed again on the clean final assets.
Repeat full gate justified by this concrete type correction and focused proof.


Final acceptance: fresh `corepack pnpm check` passed 32/32 tasks, zero cached,
3m1.741s, 1,850 Vitest tests plus existing Node/D1/static proofs, including all
type/build/test owners, architecture/docs/formatting,
configuration and generated-asset checks. Existing native browser selected proof
passed separately; no hosted/deployment/cloud journey was needed or run.

Docs impact: updated design-system, frontend component-role/button guidance,
documentation index and shared UI editing guide; queue/parent advance to 355.
No Form/Query/Router, native transport, CSP, runtime, provider or customer-source
contract changed. No new component, dependency or optional brand/size API.
Debug residues: removed temporary review source/bundle, palette edits, screenshots,
color-edit driver and validation logs after summarizing redacted evidence here.
Owned browser/loopback and PostgreSQL fixtures closed through finally/teardown;
no unresolved owned residue. The durable browser assertions are retained with
the existing native Auth proof, not as temporary diagnostic probes.
