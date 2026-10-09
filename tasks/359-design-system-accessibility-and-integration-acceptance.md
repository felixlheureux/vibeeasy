# Task 359 — Design-System Accessibility and Integration Acceptance

**Type:** Integrated acceptance/audit; do not implement an additional redesign here.
**Status:** Complete — 2026-10-09
**Priority:** P0
**Parent:** [352](352-vibeeasy-design-system-plan.md).
**Depends on:** Tasks353–358 and the preserved completed302 behavior.
**Successor:** [361 — First-Project flow and rendered review](361-first-project-flow-and-rendered-design-review.md) under [parent 360](360-first-project-experience-plan.md), then 362–368 before late Task37. The later empty-account/create/destination/agent-setup changes are not acceptance requirements of this task; preserve its current scope. API findings, Sentry111–113 and test-performance323–345 follow in their existing relative order.

## Task-size gate / goal

One final validation outcome: the new theme, shared controls, compact navigation and actual pages form a coherent accessible platform without changing their functional/security contracts. Three acceptance milestones are permitted; defects route to the smallest owning child/follow-up, not a broad rewrite inside acceptance.

## Required context and evidence owners

Read parent352, `docs/design-system.md`, final child diffs/evidence, current frontend/testing/debugging guidance and actual package scripts. Inspect final theme/CSS import graph, compiled Auth assets, dashboard routes/shell, local reference exclusion and account/preview lifecycle tests. Record harness/source versions and actual generated output state. A screenshot or a gallery pass alone does not establish real application behavior.

## Engineering-quality gate

**A/B:** real current components/rendered pages and their established tests are authority. Reuse existing Playwright/Testing Library/accessibility and local service fixtures. No new visual-regression SaaS/framework or pixel-snapshot matrix of every primitive prop.

**C:** preserve route/Form/Query/appearance ownership, overlay lifetime, iframe identity and unknown outcomes. Test combined layout changes after final cleanup, not with temporary CSS overrides or mock product success. A background refresh/theme change cannot reset useful state or trigger extra resource calls.

**D:** use synthetic identities/content for captures and private handling of any native Auth test credentials. Do not upload the human's screenshot/recovery codes or real account values. Keep CSP, same-origin boundaries, account replacement and customer iframe isolation.

**E:** use pinned browser/tool APIs, objective WCAG criteria and actual manual review. Axe/lint is useful but not a complete accessibility certificate. Missing local/hosted prerequisites are unverified, never passing.

**F:** no reduced thresholds/test discovery, new timeouts/retries, UI-only cloud resource changes or altered product policies. A deliberately changed layout assertion may be updated with equivalent functional/accessibility proof; no blanket deleting tests that mention the old shell.

**G:** theme editing -> two real compiled consumers; navigation -> actual routes/keyboard; retained workflows ->302/current owner evidence; visual -> reviewed coherent screens; no gallery leak -> actual production outputs; privacy/resource -> clean owned artifacts/processes.

## Required review matrix, not a Cartesian test explosion

Review representative screens and risky intersections. Reuse same-revision evidence for unchanged boundaries and record each case's scope rather than testing every combination mechanically.

| Surface | Required states/interactions |
| --- | --- |
| Shared controls / native and SPA auth | Primary/secondary/destructive; hover/focus/disabled/invalid; real labels, Enter submit and safe error/pending behavior; compiled CSS/portals |
| Global rail/mobile Sheet/account menu | Main labels below icons, 80px target geometry, small utility visual with >=44px hit target, active/non-color cue, deep links, Escape/navigation focus, short height and account replacement |
| Projects / post302 creation | True empty/no-match/error/refresh with retained rows; current catalog/steps/capabilities, invalid/no request, single submit and unknown outcome |
| Project overview/full-size/deployments | Long identity, Working/Live URL selection, same-frame refresh/theme/resize, correct current/pending release/link gating, no new provider/preview call |
| Account/Security/Appearance/Guide | Reading widths, long email/help URL, current content/actions, sensitive-state teardown, copy feedback, theme selection |
| Local reference | Actual primitives, zero product API dependence, no fixture code/data in ordinary production entries/assets |

Cover shipped light/dark and System behavior, 320/375px mobile, a normal and wide desktop, 200% zoom and relevant reflow/forced colors/reduced motion. Test 400%-equivalent narrow reflow on representative pages where required by WCAG, not by simply cropping a screenshot. Check actual text/essential UI contrast, focus not obscured by sticky rail/header, label readability, semantic heading/main/nav order, long-content overflow and touch/keyboard access.

The approved 44px shell targets are product comfort policy; the WCAG AA minimum has its own24px/spacing exceptions. Don't falsely label 44px a universal AA requirement or accept all controls because one screenshot passes contrast. Any retained gradient needs weakest-point text contrast. Disabled states have specific standard exceptions but must remain understandable.

## Milestone 1 — Reconcile implementation and token editability

Inspect combined diff for copied colors, dynamic Tailwind class interpolation, duplicated substantial variant recipes, unused components or parallel theme/state owners. Review the actual source scanner/generated Auth inputs and confirm the reference directory is not part of production routes/assets. Verify no customer template/artifact/theme change.

Perform one controlled reversible change to a primary foreground/background pair and a sidebar pair in the **canonical theme file**. Demonstrate the actual dashboard and compiled native Auth reflect applicable values without TSX changes, including hover/focus and portal content. Do not count a dev-only inline override as proof of canonical editability. Restore the intended palette before final acceptance and rerun affected build/render checks. Record same-value versus derived-state behavior and exact human editing instructions.

**Gate:** all required variables resolve and no hidden fixed color/image defeats the advertised editing contract. Missing objective coverage routes to353/354, not a new global CSS framework.

## Milestone 2 — Combined real-screen, accessibility and behavior proof

Run the selected representative matrix against actual compiled pages and existing local backend-backed journeys. Use synthetic local HTTP failures only for their proper error-state proof, not as evidence that server authorization works. Preserve302's real creation/API guarantees and human Auth/session behavior. Verify native form and SPA share visuals without changing transports; requests and unknown outcomes still use the same service owners.

Test shell route changes, mobile/desktop transitions, appearance changes and background reads while a form is dirty and a Working iframe is loaded. Confirm no unintentional remount, scope leak, focus theft or extra readiness/capability/ensure. Inspect compiled CSP/font/portal behavior under actual Worker headers where the existing local fixture supports it.

A design-only change does not require another complete cloud/reset/release suite. If one remaining question genuinely depends on deployed headers/asset delivery and cannot be answered locally, record the exact narrow hosted smoke and target/preflight; run only under existing authorization or leave that boundary explicitly pending. Do not deploy or activate CI merely because this task exists.

**Gate:** unresolved behavior/security/accessibility failures block completion, not waived by attractive screenshots. Fix at owner then rerun focused evidence before final gates.

## Milestone 3 — Clean final candidate, documentation and complete check

Remove temporary palettes, logs, screenshots with private data, demo-only routes accidentally introduced, unused class recipes and owned listeners. Keep the intentional offline reference with proven exclusion. Verify docs currently describe the actual new shell/theme and include a tested editing/startup/shutdown workflow; remove only stale active statements, not historical evidence. Confirm tasks/README order and completed statuses truthfully.

Run required fresh deterministic gate after all corrective diffs settle and review the final builds. Record representative screenshots/state evidence privately or with synthetic safe data; visual quality requires actual review, not only linter output. Record any measured bundle change without an arbitrary performance target or unsupported claim.

## Failure / recovery and evidence boundaries

Wrong token/portal value -> narrow theme fix and affected rerun. Broken ref/native submit ->354. Focus/iframe lifetime ->356. Page behavior accidentally changed ->357/358. Gallery emitted ->355. No-tests selection -> fix selector, no pass. Missing backend/browser/cloud access -> explicit limitation. Avoid repeated broad gates while diagnosing; use `docs/debugging.md` checkpoints. Never use `git clean -fdx`, global Docker cleanup, deployment reset or modified auth flags to clean a design task.

## Verification ladder

Use actual final scripts/test files rather than hypothetical names. Required scopes:

```bash
git diff --check
corepack pnpm --filter @vibeeasy/ui typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Actual native/SPA/local-browser/a11y runs are recorded separately with versions and scenarios. Use the implemented fresh-cache-bypass mechanism if caching has since landed; don't assume outer flags cover nested commands. Do not run every aggregate repeatedly after each small correction or install another browser runner. A full cloud run is not a default obligation for this presentation acceptance.

## Acceptance criteria

- [x] approved compact rail and clean surface/hierarchy direction match actual desktop/mobile review without Sentry palette/features;
- [x] one-file semantic color editing works in real compiled consumers and intended palette is restored;
- [x] React/Tailwind reuse and class scanning remain coherent without duplicate primitives/state or customer-theme coupling;
- [x] representative WCAG/keyboard/focus/reflow/motion/contrast checks pass with honest manual versus automated scope;
- [x] all retained302/auth/Project/preview/Account behaviors and privacy remain at their real owners;
- [x] offline reference is useful and absent from production, with no debug/private/resource residue;
- [x] final fresh validation, implemented docs and successor queue are accurate; external gaps are explicitly resolved or pending.

## Stop / non-goals

Stop at integrated acceptance. No new redesign, product controls, theme editor, runtime changes, global test framework, deploy/reset or observability adoption.

## Completion report

```text
Final source/build identities:
Theme-edit demonstration and restored palette:
Component/token/route ownership review:
Actual screen/state/viewport matrix:
Accessibility manual/automated evidence and limitations:
Retained functional/security/iframe behavior:
Reference no-network and production-exclusion evidence:
Focused / fresh full / hosted-not-run commands and outcomes:
Documentation/queue reconciliation:
Debug residues removed / retained with owner / unresolved:
Narrow remaining follow-ups:
```

## Execution notes — 2026-10-09

Baseline: clean worktree at `1d5b2c8521dfbf8e079765ae69a05f4f18c3c1e6`.
Authoritative presentation path: theme.css → shared style.css/static primitives
→ actual dashboard build and generated native Auth/loading assets. Existing
Router/Query/Form/next-themes and application services remain state authorities.
No new business mutation, race, retry, provider effect or unknown-outcome policy.
Synthetic browser HTTP data is untrusted presentation evidence only; Task 302
backend/cloud ownership evidence remains separate and unchanged.
Docs impact: design-system.md + testing.md + task/queue completion records.

Research: current W3C WCAG 2.2 criteria (text 4.5:1, essential non-text 3:1,
reflow at 320 CSS px, focus visibility/not obscured and target-size exceptions)
and Playwright emulateMedia API reviewed against installed Playwright 1.63.0.
Existing native Chromium proof and compiled browser fixtures are reused.

Acceptance experiment: compiled semantic-pair/actual-control readback, keyboard,
forced-colors/reduced-motion, 320/375/640/1440/wide desktop review plus existing
retained-workflow fixtures. Cheaper jsdom cannot prove emitted CSS/contrast/CSP
or browser focus/layout. Target: owned loopback listeners and synthetic DTOs;
no deployment/cloud effects. Temporary captures use synthetic values and are
removed after inspection; browser/server teardown remains in finally. Native
proof uses existing isolated PostgreSQL/workerd fixture and exact teardown.

First evidence: Chromium contrast measured light muted/background 4.3492:1 and
sidebar focus/sidebar 2.4753:1. Narrow Task-353 owner correction changes only light
muted foreground 0.556→0.54 and sidebar ring 0.708→0.6 OKLCH lightness; regenerated
both consumers. Dark and customer themes are unchanged. Native Auth failed because
it captured a transparent in-transition focus ring before invalid-state comparison;
wait for the actual opaque 3px ring before capturing, preserving all assertions,
timeouts and real native submission. Initial new probe needed browser-safe object
methods (tsx keepNames helpers are unavailable inside page.evaluate) and strict
index typing; these harness-only defects were corrected before product changes.
Local browser launch requires sandbox escalation for loopback/Chromium; approved.

Integration question: does the complete existing real-local browser→BFF→Auth/
Platform/PostgreSQL journey retain all behavior after the combined presentation
changes? Previous Task 358 ran only Account/Guide; use the unchanged full smoke
and its exact fixture teardown. Cheaper HTTP fixtures cannot prove real auth/DB
behavior. Existing local database is preserved, no resets/provider/cloud calls
are admitted; only synthetic owned identities/metadata are removed.

Real-local shell diagnosis: the old box-shadow assertion is obsolete; the rail
uses a visible 2px outline, now asserted equivalently. Exact Projects heading
selection avoids the retained Your Projects heading. Focused shell sequence
reproduced missing Account focus after Escape twice, then passed with bounded
focus/animation observations. Hypothesis: close during opening/retained popup
lifecycle intermittently omits return focus. Next: bounded three-sample focused
same-route Escape sequence (new variable: popup close timing); stop at first
failure and inspect settled popup state. No full/cloud repeats or timeout edits.

Focused evidence: popup was closed with no active animations, focus on BODY and
no trigger restoration. Base UI 1.8.0 installed FloatingFocusManager/MenuPopup
lifecycle and current official Menu finalFocus/onOpenChangeComplete contracts
were inspected. Narrow Task-356 owner fix records Escape reason and restores
the existing trigger on completed same-route close only when focus remains on
BODY/inside the old popup; route changes retain their established content-focus
path and another focused control is respected. Three-sample real-local shell
sequence passed after removing all temporary focus/animation probes. Added the
same reopen-after-appearance/back Escape case to the compiled shell harness.
Reduced-motion uses existing shared 0.01ms lifecycle-preserving rule (not zero);
probe now checks that actual documented owning value, with no CSS/timeouts changed.

Next real-local boundary: full journey advanced through shell focus and Database
enablement, then the old Task-269 canvas centering assertion expected viewport
center instead of the content center beside the 80px rail (40px difference).
Preserve the geometry assertion at its actual Task-356 owner: center canvas and
Account settings relative to the real main bounding box, retaining 1px tolerance
and max width. Focused --dashboard-ux reuses the actual eight-route browser/BFF/
PostgreSQL matrix with one exact owned read-only Project fixture and cleanup;
no provider call or invented success. Default full journey retains every scope.

Composition audit found retained Base UI warnings where Button renders an anchor/
Router Link while nativeButton defaulted true. Narrow Task-354 owner correction
styles the five existing semantic anchor/Router Link compositions directly with
the shared buttonVariants recipe, preserving link props and native button callers. Existing focused Overview/release/
shell tests and compiled keyboard links own proof. Full smoke's old Project
sections count also omitted the already-shipped Settings destination; current
three-link count and Settings presence are asserted, no destination removed.

The initial nativeButton=false attempt exposed role=button on anchors (15 focused
failures and the local Working link lookup). That patch was replaced immediately.
Current official Base UI Button docs explicitly require styling links directly;
installed 1.8.0 useButton also enforces button role for non-native elements. Actual
Links/anchors now reuse buttonVariants, without new wrappers or duplicate recipes.
The meaningful link assertions remain unchanged and prove semantic navigation.

Reversible experiment passed: only canonical theme.css primary/foreground/hover
and sidebar surface/foreground/accent pairs changed in both themes. Actual
compiled dashboard/reference token and primary-hover/rail/portal readback passed;
real generated native Auth primary pair and native form/OAuth journey passed
(1 selected, 1 deliberately unselected). Exact corrected intended palette restored
in finally and both consumers regenerated/rebuilt. No TSX or inline CSS override.
Same-value roles match canonical values; hover uses its independently editable
primary-hover; secondary hover remains the existing 5% foreground color mix.
Native Auth contains sidebar variables but has no rail; applicable primary and
surface values inherit there, not a fabricated native navigation consumer.

Clean final question: do the restored palette, scoped Escape/link fixes and
retained workflows pass compiled review and all deterministic owners? Focused
80/80 UI tests and complete real-local journey passed. Only final gate can prove
all repository type/test/build/static owners. Target: required fresh
`corepack pnpm check --force` (Turbo force reaches nested tasks); no live local
launcher or cloud/provider effects. Owned local listeners have stopped. Temporary
palette script/captures/logs are removed after bounded evidence is retained here;
normal generated/build outputs and existing local PostgreSQL remain owned by repo/
user. Final native and compiled-browser assertions run on the restored source.

Manual native capture: standalone scratch rendering was abandoned after ESM/
JSX loader mismatches (Auth versus shared package tsx resolution), without any
product/compiler override. Reuse the existing actual native workerd fixture to
capture empty credential fields at 1280/320 light/dark, inspect then remove capture
statements and artifacts. Its real auth assertions remain intact; rerun the
selected native proof after removing probes. No password/token/OAuth URL capture
is published or retained.

Rendered review: desktop light empty Projects/onboarding, dark Guide, desktop
Working resting/status/navigation, mobile dark Account with synthetic long email,
mobile light empty Security form, and mobile navigation Sheet inspected. Clear
compact rail/visible labels, bounded reading/forms, flat hierarchy, selected
underlines/borders and reachable controls retained. Actual full local eight-route
matrix passed in light/dark desktop/mobile; compiled owner additionally covers
320px (400%-equivalent) and 640px (200%-equivalent) reflow, System appearance,
long Unicode identity/email and short-height overlays. Earlier captures caught
closing menu animation; UX captures now await menu hidden for clean review.
No axe dependency/whole-site accessibility certificate or physical-device/screen-
reader claim. Synthetic HTTP fixtures prove presentation only; actual local
Auth/BFF/Platform/PostgreSQL and preserved Task-302 hosted scope are separate.
No hosted smoke/deployment needed: actual CSP/header owner is applied locally;
this task changes no delivery/routing/security policy.

Final pre-gate evidence: full real-local smoke passed including eight-route UX,
Database enablement and unknown outcomes, real auth/session/cookie isolation,
Working fixture convergence (4877ms, five reads, one capability), same-frame
embedding, pagination/release/Live refresh and status contrast/wrapping. Focused
link/shell/release UI: 80/80 passed; full dashboard owner previously 201/201 passed.
Compiled restored-palette matrix and selected actual native proof passed. No-tests
selection never counted; the other native hosted-fixture test is explicitly
unselected, not a pass. Local aggregate cleanup reports zero Projects and zero
synthetic local fixture users, one preexisting user preserved. Loopback 5173/
5174/8787/8788 have no listeners after owned teardown.

Native captures originally caught in-flight theme transitions; capture now follows
the existing actual primary-pair readiness assertion, without sleeps or product
CSS overrides. Empty native form screenshots remain private temporary artifacts.

## Final completion report

- Final source: baseline `1d5b2c8521dfbf8e079765ae69a05f4f18c3c1e6` plus this
  scoped acceptance diff; unrelated human `tasks/_notes.md` edit preserved.
  Playwright 1.63.0 / Chromium 153.0.8010.12 (revision 1243), React 19.3.0,
  Tailwind 4.3.3 and Base UI 1.8.0. Actual compiled outputs inspected.
- Theme-edit demonstration: alternate canonical primary/foreground/hover and
  sidebar/accent pairs passed actual dashboard and native Auth proof. Exact
  intended palette restored and both consumers rebuilt. Human editing/start/
  shutdown/build workflow remains in design-system.md and local-development.md.
- Narrow corrections at existing owners: stronger light muted text and rail
  focus; same-route Escape restoration after retained-popup close; five semantic
  links styled directly with existing shared buttonVariants. Native ring comparison
  now awaits its actual opaque state. No second primitive/theme/state owner.
- Ownership audit: one values file and narrow CSS source graph; static CVA recipes;
  no unused new wrapper, dynamic class interpolation, gradient override or customer
  source/theme/artifact change. Native and SPA retain their separate transports.
- Actual matrix: 1280/1440 desktop, 375/320 mobile and 640/320 zoom-equivalent
  reflow, long identity/email, short-height shell, Light/Dark/System, keyboard
  focus/Enter/Escape, portals and immediate close/reopen. Native empty forms
  reviewed at 1280/320 in both themes after token readiness.
- Accessibility: selected semantic text pairs >=4.5:1 and essential input/focus
  pairs >=3:1; actual primary/hover/rail/portal readback, forced-colors solid
  focus and reduced-motion checked. Manual rendered review covers layout, visible
  selected/focus cues, wrap, reading order and labels. Not a universal WCAG, axe,
  screen-reader or physical-mobile certification.
- Retained behavior: full actual local browser→BFF→Auth/Platform/PostgreSQL smoke
  passed, including auth/session/privacy, Database, Project/Guide/Account, release
  and Live observation, Working iframe/readiness, unknown outcomes and no provider
  provisioning. Scoped shell sample (3/3) and eight-route UX matrix passed.
  Task-302 creation/admission hosted evidence reused for unchanged service owners.
- Reference: zero API/external requests/storage; actual compiled dashboard/Auth
  output, route/public graph and fallback-path exclusion passed. No hosted smoke,
  deploy, CI activation, cloud reset or resource publication was performed/needed.
- Focused validation: 80/80 UI regressions; control-panel typecheck/build, UI
  typecheck, Auth typecheck/ui:check, docs/architecture/diff checks passed.
  Restored compiled browser matrix passed. Clean native selected proof passed
  (1/1 selected; other test explicitly unselected).
- Fresh full acceptance: `corepack pnpm check --force` passed **32/32 tasks, zero
  cached, 1,850 tests, 3m13.766s**, including all final test/type/build/static owners.
  No reduced coverage, increased timeout or hidden retry was introduced.
- Build identity: theme SHA-256
  `f28db552c2bd063678bdf7bc1dfb319f671eecfa19a1fd7eb44b0275a8c3e6fd`;
  generated Auth SHA-256
  `34b76075bc184d44af53aeb266b57a651aaced80fc9ca8f9596114c501452407`;
  final dashboard CSS `index-CgSaKcOw.css` 70,388 bytes, SHA-256
  `11f0051b6b50db30224d9eeb190b4a84ff74cf34e2488fb9fe2b1df3be9a285d`.
  Generated Auth source shrank 8 bytes; loading source shrank 3 bytes. Main JS
  remained 512.09kB at reported build precision; no performance claim/threshold.
- Docs impact: design-system.md + control-panel-frontend.md + testing.md +
  docs/README.md updated for current ownership/proof; parent 352 and queue
  reconciled. Next executable is **361**, under separate parent 360.
- Debug residues: removed temporary palettes, capture/observation statements,
  scratch renderer/experiment scripts, 91 owned captures, experiment/gate logs
  and exact stopped launcher log directory. Browser/server/Testcontainers fixtures
  closed via existing teardown; zero local Projects/fixture users/listeners, one
  preexisting user preserved. Normal generated outputs/build caches/local Worker
  state and the existing PostgreSQL service remain intentionally user/repo-owned.
  No unresolved owned cleanup or narrow remaining blocker.
