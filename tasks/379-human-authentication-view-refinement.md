# Task 379 — Refine Shared Human Sign-In and Sign-Up Presentation

**Status:** Complete — 2026-10-10. **Priority:** P0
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

- [x] shared credential presentation is coherent across actual native and SPA consumers;
- [x] all existing native/Form submission and return-context behavior remains;
- [x] safe errors, credential privacy, supported no-JS behavior and CSP preserved;
- [x] actual compiled light/dark/mobile/keyboard states inspected;
- [x] no new auth feature/provider/policy or copied presentation fork;
- [x] generation/focused/final checks, docs and residue audit recorded.

Stop at human credential presentation. Report shared files/consumer map, exact native/SPA proofs and visual findings, research applied, failed/unexecuted boundaries, deviations/follow-ups and debug residues.

## Implementation and acceptance notes — 2026-10-10

Authoritative presentation: `packages/ui/src/auth-layout.tsx`,
`auth-credentials.tsx` and `social-login.tsx`, consumed by the existing dashboard
CredentialsForm and native Auth credentialMarkup. Pure native document rendering
and unchanged security headers moved from routes to presentation (route exports
remain compatible); routing, Form, PostgreSQL/auth state and admission stay with
their existing owners. No new mutation or concurrency model was introduced.
44px targets and 28rem frame width are local presentation choices, not runtime
configuration. Inputs/output/context retain existing bounds and privacy rules.

Research before implementation: Base UI Button documentation
(https://base-ui.com/react/components/button) checked against installed 1.8.0
source: explicit submit type and ordinary anchors are retained. WHATWG implicit
submission (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission)
requires the first submit control; native hidden submit remains before provider
controls. React/JSX uses the repository-pinned compiler/runtime rather than a
client enhancement. Native CSP, OAuth provider and Better Auth policy are unchanged.

Debugging evidence: initial native suite was blocked by sandbox Docker socket
permissions; authorized local escalation passed 2/2. The standalone visual harness
initially imported route/provider runtime and then encountered cross-package JSX
compilation failure; the final harness bundles the pure native presenter explicitly
with esbuild/automatic JSX. A synthetic unknown sign-in fixture incorrectly expected
the form to survive session reinspection; the corrected signup fixture keeps the
existing route/Form owner and models a failed identity read. No product transport,
timeout, retry or auth fix was made to satisfy those harness errors.

Fresh final gate question: does the clean shared presentation/document-owner change
preserve all repository contracts? New evidence: focused Auth 7/7 and dashboard
24/24 passed, asset generation/check and dashboard build passed, the compiled
native/SPA visual matrix passed, real native Auth/PostgreSQL 2/2 passed, and tooling
checks passed. The final native suite is strengthened with no-JS/provider/Enter
proof. Narrow tests cannot establish unrelated architecture/build/type/test owners;
run one fresh `corepack pnpm check` (repository Turbo owners have cache disabled).
Target is the local checkout only; Docker fixtures, workerd and browsers are owned
and close through existing teardown. No cloud resource, deployment or reset is
involved. Review worktree and owned temp artifacts before completion; retain only
blank-field synthetic visual evidence and redacted logs outside the repository.


## Completion report

Implemented: one shared credential panel with responsive gutters, readable title
and email/password purpose, closed-beta signup explanation, 44px controls, safe
inline errors and focusable mode links. Removed unsupported recovery/legal fragment
links. Existing Apple/Google control order and unavailable-selection behavior remain
explicit, with no new configured provider. Native authenticated continuation and
consent shared-frame composition remain intact.

Engineering evidence:
- Authoritative path reused: shared package presenters; dashboard TanStack Form and
  native credentialMarkup/document renderer, not a second login implementation.
- Atomicity/concurrency: existing single-submit/session-inspection fences unchanged;
  native implicit submission retains the hidden first credential submit.
- Config/constant ownership: semantic theme and local layout sizes; no runtime knob,
  new credential storage, auth/CSP/session/admission policy or network destination.
- Retained proofs: SPA invalid/no-request, click/Enter, pending duplicate blocking,
  password clearing, lost-response inspection and account teardown; native origin,
  bounds, context validation, signup and OAuth consent/callback. Migrated proof:
  positive email purpose/closed-beta copy and absence of unsupported links replace
  assertions that those fragment placeholders existed. No retained test was removed.
- Shortcuts avoided: no native JS enhancement, private header fetch, fake social
  configuration, provider transport fork, hand-edited assets or weakened gate.

Research: official Base UI/WHATWG sources and installed 1.8.0 source checked above;
explicit native submit/ordinary anchor semantics and first-submit ordering preserved.

Tests:
- Auth `ui:build` / `ui:check` and dashboard build: passed.
- Clean focused Auth 7/7 + dashboard app 24/24: passed.
- Dashboard tooling typecheck, architecture and documentation checks: passed.
- `test:human-auth`: passed compiled native/SPA matrix at 1440/375/320/640px,
  light/class-driven dark, safe errors, provider/continuation, keyboard, reflow,
  pending/unknown and no unsolicited private/external requests. Actually inspected
  desktop login, phone login/signup/validation/error, unknown signup, native
  continuation and consent shared-frame screenshots; fields are blank.
- Strengthened `test:auth:browser`: passed 2/2 with actual Auth workerd/PostgreSQL,
  JavaScript disabled, native click/Enter and provider/context regression.
- Fresh `corepack pnpm check`: passed 32/32 tasks, zero cached, 3m13s.

Failure/recovery evidence: native safe rejection retains repeated OAuth context;
provider selection stays unavailable without consuming credential Enter. SPA invalid
input sends no request, pending Enter sends one request, lost acknowledgement
requires identity inspection rather than credential replay. Existing real session,
admission and invalid-context tests passed. Visual HTTP fixtures are not backend proof.

Provider/cloud/AX evidence: no cloud rollout/provider login/AX run required or
claimed; local native suite supplies the changed transport-boundary evidence.

Docs impact: updated design-system, frontend, dashboard-view-design, docs index
and testing descriptions/commands. The explicit visual script is typechecked but
manual-only; ordinary deterministic tests/builds remain in the existing root gate.

Deviations: pure native document/header rendering moved into presentation so visual
proof reuses production output without importing the provider runtime; exports and
all header bytes remain compatible. No auth redesign or additional feature.

Follow-ups intentionally not done: consent refinement (380), recovery states (381),
integrated view acceptance (382), social configuration, hosted rollout.

Debug residues: removed temporary bundle directories; owned native/browser servers,
Chromium, workerd and PostgreSQL fixtures settled through teardown. Reviewed tracked,
untracked and whitespace changes; no debug route/probe, credential fixture screenshot,
trace or bypass is committed. Intentionally retained blank-field synthetic screenshots
under `/tmp/vibeeasy-task-379` and redacted local verification logs under
`/tmp/vibeeasy-task-379-*.log` for review. No unresolved owned resource.
