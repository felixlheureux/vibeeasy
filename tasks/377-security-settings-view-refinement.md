# Task 377 — Refine Human Security Settings Without Changing Their Contract

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 370, 376. **Successor:** [378](378-guide-and-prompt-library-refinement.md).

## Task-size gate / goal

One outcome: make the existing password and other-session settings clear, calm and usable while retaining every credential/unknown-outcome guarantee. Three milestones in SecurityPage and its tests. Not a new account-security product, reset service or session inventory.

## Context / exact owners

Read frontend Form/security/privacy rules, dashboard-view-design and debugging.md. Inspect `apps/control-panel/src/features/account/security-page.tsx`, `security-page.test.tsx`, `api.ts`, `features/auth/session-change.ts`, shared Field/Input/Button and 376 settings composition. Current Form owns current/new/confirm passwords; requests intentionally bypass Query mutations to exclude passwords from mutation history. Keep that boundary.

## A–G preflight and locked decisions

A/B: existing TanStack Form/shared schema and direct safe API path stay authority; reuse 376's basic settings composition. C: one busy guard blocks overlapping password/session actions; unknown password outcome blocks blind resubmission, identity inspection does not prove password truth; account/route teardown aborts and fences late writes. D: passwords never enter URL/Query/history/storage/logs/screenshots; safe feedback only. E: official form-error/React identity guidance is relevant, no auth dependency upgrade. F: no new timer/retry/policy/storage/config. G: invalid input -> no request; valid click/Enter -> exactly one current request; unknown/teardown -> existing negative tests; layout -> inspected local screen.

Use two explicit groups: Password and Other sessions. Keep the consequence that changing the password signs out other sessions beside the form. Label current/new/confirmation fields, preserve password-manager autocomplete, and make error/output easy to find. Keep normal input width rather than a stretched three-column form. Session revocation is visually secondary with its exact consequence. No account deletion, 2FA placeholder, device cards, strength meter/service or unsupported forgot-password link.

## Milestones

### 1 — Compose clear settings groups

Apply shared setting/header/surface vocabulary without extracting credential state into layout. At desktop short explanations may sit beside the bounded form; mobile places them before fields. Preserve stable Form component identity and active pending state. No collapsible container that hides essential fields/results and no duplicate mobile form. Use accessible existing field and button states, not new password wrappers.

**Gate:** editing, theme change and resizing do not clear values; account/logout/unmount still do.

### 2 — Make outcomes understandable

Present success, rejected and unknown outcomes distinctly and inline at the affected operation. Preserve current safe explanation and retry restrictions; copy may become less technical but must still say what is known and what the user must do next. Do not turn an unknown outcome into a red Try again message or a green success banner. Keep validation associated with each field and current focus behavior; do not steal focus during unrelated session reads. When buttons are unavailable, the applicable reason is visible.

**Gate:** invalid/no request, click/Enter one request, overlap suppression, rejection, unknown, subsequent inspection and late response/account replacement pass unchanged semantics.

### 3 — Review the actual screen and clean candidate

Inspect empty/editing/validation/pending/rejected/unknown/success and session-action cases in both themes on desktop/mobile, with keyboard and password-manager-compatible DOM. Synthetic input only; redact or avoid captures containing even test passwords. Run existing selected security tests, affected type/build and required final gate after temporary diagnostics are removed. Update current frontend security presentation description only.

## Scope / verification

Expected: SecurityPage presentation and focused tests. Do not change BFF endpoints, schemas, hash cost, session invalidation policy, credentials transport or account mechanisms. Existing real backend/security proofs remain; use a narrow local browser journey for presentation. Focused command: `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/account/security-page.test.tsx`. Check current package scripts for affected type/build and root completion gate. No repeated hosted password reset to test spacing.

## Acceptance / report

- [ ] two clear security groups with visible consequences and readable fields/actions;
- [ ] Form/credential privacy, native submission and unknown-result rules preserved;
- [ ] no overlap/late-result/account-switch regression or UI-induced form remount;
- [ ] actual responsive/theme/focus/error states inspected;
- [ ] no new security feature, external library or unsafe retry;
- [ ] focused/final evidence, docs and residue classification complete.

Stop at human Security settings. Report changed owners, retained truth model, exact tests and views, failures/unexecuted checks, deviations/follow-ups and debug residues.
