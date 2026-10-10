# Task 379 — Refine Shared Human Sign-In and Sign-Up Presentation

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370; ordered after 378. **Successor:** [380](380-oauth-consent-view-refinement.md).

## Task-size gate / goal

One outcome: coherent, polished VibeEasy human credential pages across the existing SPA/native consumers. Three milestones at the already shared presentation boundary. This is not an auth redesign and does not touch customer App login. If a transport/security defect requires independent implementation, split it instead of hiding it in styling.

## Required context and exact owners

Read root/local AGENTS, design-system shared Auth compilation, frontend Form/privacy/native-POST rules and debugging.md. Trace exports `@vibeeasy/ui/auth-layout`, `auth-credentials`, `social-login`, their actual `packages/ui/src` owners; `apps/control-panel/src/features/auth/components/credentials-form.tsx`; current public credential routes/frame; `apps/auth/src/presentation.tsx` (`credentialMarkup`), `pages.ts` and `apps/auth/scripts/build-ui.ts`. Current Auth credential pages are server-rendered native forms with no client enhancement entry; preserve that no-script boundary. Inspect current native markup before refactoring: hidden first submit, `oauth_query`, mode-switch query and provider control semantics are intentional.

## A–G preflight / locked decisions

A/B: reuse shared layout/fields; preserve dashboard TanStack Form and Auth's existing native path. Shared UI receives content/slots, never auth sessions or Query. C: duplicate/native Enter behavior, pending/error/mode switch, return-to and admitted/signup paths stay exact. D: credentials and authorization query/hidden values never enter logs, URLs beyond current protocol, mutation cache or reference fixtures; no new remote logos/scripts. E: verify installed Base UI/native form behavior and actual compiled Auth CSS, not a hosted-only assumption. F: no provider, hash/session/rate-limit/CSP/endpoint changes or new feature flags. G: real compiled consumers + native click/Enter and existing validation tests, not gallery-only evidence.

The visual target is one brand, title, short purpose and bounded form, with a clear main credential action, useful safe error and mode-switch link. Existing configured provider controls stay in their established order and scope; no fake social choices, unsupported recovery links or invented trust claims. Optional contextual illustration is not necessary; avoid marketing filler and large empty decorative columns. Public pages must never fetch a private Project/account just to personalize the header.

## Milestones

### 1 — Shared frame and field composition

Adjust the existing shared Auth layout/credential presenters to the creation reference's hierarchy, spacing and input/action clarity. Keep role names and semantic tokens, stable Form children and correct password autocomplete/labels. Do not globally alter Card/Button to fix one auth page. Reuse native props/ref/event behavior; navigation is an anchor, not a forced button. Shared changes must include actual SPA and native consumer review.

**Gate:** no duplicate forms/IDs/nested interaction; native first submit and configured provider selection remain unchanged.

### 2 — Supported credential and error states

Review sign-in, signup/closed-beta explanation, already-authenticated continuation and safe failure/pending/validation states actually present. Do not expose account existence or increase detailed server errors for UX. Keep credential inputs out of reference screenshots and use synthetic safe examples for visual review. Native Auth pages remain functional with their current no-JS behavior; enhancement must not create a new validation/transport implementation. Preserve existing valid OAuth query/return context and invalid-context rejection.

**Gate:** invalid/no-request where current Form validates, correct click and Enter submit, provider path, safe error and session/account teardown tests all retain their guarantees.

### 3 — Compile both consumers and inspect

Run existing Auth asset generation/check and dashboard build. Open actual generated native pages and SPA views in light/dark where supported, phone/desktop, keyboard and long errors. Confirm static CSS source registration, CSP and no new network dependency. Run focused existing Auth/SPA tests and final required gate after cleanup. Do not edit `ui-assets.gen.ts` by hand. Update current shared presentation/build docs only where changed.

## Verification / exclusions

Actual existing commands include `corepack pnpm --filter @vibeeasy/auth ui:build`, `ui:check` and `corepack pnpm --filter @vibeeasy/control-panel build`. Discover exact focused credential/presentation/native browser tests from current imports/package scripts; no made-up runner. Root final validation remains required, not an every-edit step. No cloud login loop unless a concrete changed hosted boundary cannot be proven locally through existing authorized acceptance.

Do not change auth options/protocol, dashboard topology, cookie flags, trusted origins, admission, sessions, provider secrets, generated customer templates or sign-up policy. 380 owns consent content; this task may affect its shared frame only with regression, not rescope its decision.

## Acceptance / stop / report

- [ ] shared credential presentation is coherent across actual native and SPA consumers;
- [ ] all existing native/Form submission and return-context behavior remains;
- [ ] safe errors, credential privacy, supported no-JS behavior and CSP preserved;
- [ ] actual compiled light/dark/mobile/keyboard states inspected;
- [ ] no new auth feature/provider/policy or copied presentation fork;
- [ ] generation/focused/final checks, docs and residue audit recorded.

Stop at human credential presentation. Report shared files/consumer map, exact native/SPA proofs and visual findings, research applied, failed/unexecuted boundaries, deviations/follow-ups and debug residues.
