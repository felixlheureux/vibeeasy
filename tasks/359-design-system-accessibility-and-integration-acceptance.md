# Task 359 — Design-System Accessibility and Integration Acceptance

**Type:** Integrated acceptance/audit; do not implement an additional redesign here.
**Status:** Queued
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

- [ ] approved compact rail and clean surface/hierarchy direction match actual desktop/mobile review without Sentry palette/features;
- [ ] one-file semantic color editing works in real compiled consumers and intended palette is restored;
- [ ] React/Tailwind reuse and class scanning remain coherent without duplicate primitives/state or customer-theme coupling;
- [ ] representative WCAG/keyboard/focus/reflow/motion/contrast checks pass with honest manual versus automated scope;
- [ ] all retained302/auth/Project/preview/Account behaviors and privacy remain at their real owners;
- [ ] offline reference is useful and absent from production, with no debug/private/resource residue;
- [ ] final fresh validation, implemented docs and successor queue are accurate; external gaps are explicitly resolved or pending.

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
