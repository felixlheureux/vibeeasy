# Task 382 — Remaining-View Quality and Integration Acceptance

**Type:** Integrated acceptance/audit; defects route to their owning child, not a redesign here.
**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md).
**Depends on:** 370–381 completed or explicitly preserved with current reviewed evidence, plus completed 368.
**Successor:** late [Task 37](37-agent-first-api-ergonomics.md), release-blocking findings, Sentry 111–113 and the existing test-performance queue 323–345.

## Task-size gate / goal

One outcome: all remaining platform views match the purposeful quality of the approved creation flow, with actual rendered review and retained behavior/security. Three validation milestones. Acceptance spans domains but authorizes no broad implementation, deployment, test reduction or framework. Corrective code goes to a scoped owner, followed by focused regression before final combined proof.

## Required context and evidence

Read 369, `docs/dashboard-view-design.md`, current design-system/frontend/testing/debugging contracts, 370's route/state disposition and child completion records. Inspect actual final code/builds, not only checkboxes. Reuse 361/368 captures and native/SPA proof only where effective inputs remain unchanged. Identify final code/diff, browser/dependency versions, outputs, fixture types and unexecuted hosted boundaries.

Creation and first-agent setup are protected references, not redesign targets. Preserve the theme, rail and reusable owners. Map old behavior/negative cases to retained tests. Changing headings can update deliberate presentation assertions; privacy, authorization, no-effect and unknown-outcome proof stays. **The full-size action/view is explicitly retired by 372:** remove tests solely requiring that unwanted feature, migrate their useful preview/security assertions, and prove the action has no replacement and old URLs safely resolve. Do not fail acceptance merely because the correctly retired button is absent.

## Engineering-quality gate A–G

A/B: real feature services/hooks and compiled components own behavior, not fixture imitations. C: stable Form/Query/Router, account teardown, frame identity and unknown outcomes remain. D: safe synthetic evidence, no secrets/handles/private URLs; exact CSP/cross-origin boundaries. E: verify installed browser/ARIA/component behavior, distinguish guidance from observation. F: no hidden library/palette/retry/budget/coverage changes. G: every improvement has an actual screen and retained-behavior proof; source, fixture, real local and hosted evidence are labelled.

## Required matrix — representative intersections, not a Cartesian explosion

| Group | Required review and behavior |
| --- | --- |
| Creation/first-use reference | Three steps, idea privacy, canonical destination, exact-Project setup, true-zero redirect and used/cold/unknown history preserved |
| Projects | One/many/long-name/archived/filter-empty/error/refresh/pagination; truthful count, links/order, no per-row resource fetch |
| Canonical Working/Live | Setup/used/resting/error/loaded, status/actions, current-versus-pending release, history and frame preservation on theme/resize/help |
| Retired full-size detour | No Open full size or equivalent; dead presentation removed; old private URL replaces to canonical Working without duplicate viewer, wake or back loop |
| Deployment overview/history | Confirmed current versus distinct attempt, failed attempt versus failed observation, unpublished and bounded long-ID history |
| Deployment detail | Six actual ordered steps with waiting/running/skipped/failed/cancelled/reconciling distinctions and safe metadata |
| Database | Pending/error/unknown/Off/On/archived, permanent enable and inspect-first; no false Off or implicit Live provisioning |
| Account/Appearance/Security | Read-only email, native theme selection, credential/session validation/pending/rejected/unknown and teardown |
| Guide | Anchors, generic/exact prompt identity, provider/help disclosure, clipboard failure/manual fallback, no false connection proof |
| Human Auth/consent | Actual supported SPA/native/no-script states and safe errors; all requester/permission/destination/loopback facts and both decisions |
| Recovery/shell utilities | Read/render/denied/not-found/session transitions, explicit recovery, preserved shell and no write replay |

Inspect representative desktop, 375px phone, 320px reflow, shipped light/dark, long content and keyboard per group. Review zoom, reduced motion and forced-color focus on shared/risky intersections. Reuse valid unchanged combinations. Screenshot dimensions are not browser zoom; one automated scan is not complete accessibility certification.

Assess hierarchy, alignment, useful density, next-action clarity and truthful states against creation. Do not demand wizards everywhere, extra controls to fill space, a defect quota or conversion/performance claims. An already-good view may be preserved with current inspected evidence.

## Milestone 1 — Reconcile scope and retained proof

Inspect combined diff and route inventory. Every destination/overlay is changed, preserved, explicitly retired by 372 or assigned to a completed owner. Confirm single semantic token ownership, static class discovery, current content/header variants and actual primitives. No copied palette, global state mirror, unused abstraction, customer-template changes or production gallery code.

Reconcile functional cases and labels. Check Database unknown state, complete consent facts, first-development/idea privacy and full-size retirement at their actual owners. An old route alias must retain session/Project authorization and must not mount the obsolete view before redirect. Normal Live Open/Copy remains usable; no blanket removal of all app navigation.

**Gate:** complete route/state and retained/migrated/retired assertion ledger before expensive final runs.

## Milestone 2 — Inspect actual visuals and interactions

Open compiled product screens and inspect captures beside the same-state baseline and creation reference. Existing real local backend fixtures prove authorization/mutations separately from synthetic presentation. Include generated native Auth under unchanged CSP, not only a React gallery. Record visible improvements and unresolved issues; screenshot production alone is not review.

Verify stable components during theme/resize/query refresh: no Form clearing, iframe replacement, duplicate polling or capability/ensure. Verify navigation/menus/deep links/back/focus, manual clipboard fallback, exact prompt and security-request handling. Verify old full-size bookmarks and absence of any Expand/Fullscreen/raw-preview alternative. Use existing test seams, not a new measurement system.

A genuinely deployed-only gap requires its exact question and smallest authorized smoke. No full cloud/reset loop for layout. Necessary but unavailable evidence stays pending. Fix through the small owner, rerun focused failing proof and refresh affected captures.

**Gate:** no unresolved in-scope behavior/privacy/accessibility regression, actual visual review completed, unwanted feature not reintroduced.

## Milestone 3 — Clean candidate, documentation and final validation

Remove temporary CSS overrides, debug logs/routes, private screenshots/traces and owned listeners. Maintain intentional tests and the proven local-only reference. Recheck cleaned source; a pass relying on an override is not acceptance.

Update implemented descriptions in frontend, design-system and view-design docs. Reconcile old full-size instructions in active docs/tests/reference examples without rewriting historical completion evidence. Preserve one theme/reuse authority and all still-valid behavior. Mark 382 complete only after its evidence, then continue to Task 37.

Run required fresh complete deterministic validation for the final effective inputs. A complete command covering an owner is sufficient; do not mechanically rerun nested aggregates for a report. Existing verified local-cache force-fresh semantics apply only if implemented. No new CI trigger or remote visual service.

## Verification contract

Use actual current selectors and explicit local browser owners. Completion scopes include:

```bash
git diff --check
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/auth ui:build
corepack pnpm --filter @vibeeasy/auth ui:check
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Run the existing `test:design-system` and applicable local browser commands with documented prerequisites; no guessed flags or new runner. Focused tests are the debugging loop; full validation is final evidence. Keep thresholds, safeguards, provider budgets and all unrelated reliability repetitions.

## Acceptance criteria

- [ ] every platform view/state has inspected disposition and appropriate alignment with creation;
- [ ] semantic theme/components, state identity and customer-app exclusion preserved;
- [ ] full-size action/equivalents absent, old URL safe, useful former privacy/frame coverage migrated;
- [ ] retained navigation/session/Form/unknown/no-wake/Live semantics pass at their real owners;
- [ ] representative rendered mobile/theme/long-content/accessibility, native Auth/consent and failures inspected;
- [ ] no debugging/private/resource residue or shipped local reference;
- [ ] fresh final proof, honest limitations, active docs and successor queue agree.

## Stop / completion report

Stop at accepted view quality, not another redesign programme, product feature, provider loop or API implementation.

```text
Final code/diff and build identities:
Changed / preserved / retired route-state inventory:
Creation comparison and inspected captures:
Semantic owners and duplication removed:
Accessibility manual/automated findings and limitations:
Retained/migrated/retired behavior and frame evidence:
Legacy full-size URL and no-equivalent-control evidence:
Focused/local/native/backend/fresh-gate results:
Hosted evidence required/run/not-run and reason:
Docs/queue reconciliation:
Debug residues: removed / retained with owner / unresolved:
Independent follow-ups:
```
