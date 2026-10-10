# Task 377 — Refine Human Security Settings Without Changing Their Contract

**Status:** Complete 2026-10-10. **Priority:** P0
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

- [x] two clear security groups with visible consequences and readable fields/actions;
- [x] Form/credential privacy, native submission and unknown-result rules preserved;
- [x] no overlap/late-result/account-switch regression or UI-induced form remount;
- [x] actual responsive/theme/focus/error states inspected;
- [x] no new security feature, external library or unsafe retry;
- [x] focused/final evidence, docs and residue classification complete.

Stop at human Security settings. Report changed owners, retained truth model, exact tests and views, failures/unexecuted checks, deviations/follow-ups and debug residues.

## Implementation and validation checkpoint — 2026-10-10

Authority remains SecurityPage's TanStack Form -> direct account API -> existing
same-origin BFF. Credentials never enter Query mutations. Existing busy guard,
abort/account fence, canonical schema, inspection and unknown-outcome semantics
are unchanged. Atomic mutation, provider reconciliation and auth policy remain
backend-owned. UI results contain only static safe text; existing bounded API
transport remains unchanged. No timer, runtime bound, storage or dependency added.
React 19 stable position/identity and TanStack Form 1.33.5 field/submit integration
are retained; current official React state-preservation and TanStack validation
references confirm the existing mechanism. No auth dependency behavior changes.

Docs impact: frontend/security presentation, dashboard-view-design, testing and
current docs/queue status. Reuse panel/SectionHeader/Field/Input/Button/Separator;
no credential layout abstraction, duplicated form or theme token introduced.
The Password group has bounded fields inside a separated operation area; Other
sessions has explicit device/browser consequences and a secondary action. Pending
blocks show a reason. Results name confirmed success, rejection or unconfirmed
outcome independently of color. Unknown password button describes its existing
sign-in-before-another-change guidance. Session inspection still cannot establish
password truth. Existing copy/retry semantics remain intact; Sessions heading
becomes Other sessions. No function or security proof retired.

Focused Security tests passed 13/13, including new operation grouping/autocomplete,
reverse overlap/unsent-value retention and both late route-result fences. Existing
validation/Enter/single request, unknown inspection, replacement/logout and theme
identity tests retain their assertions. Browser checkpoint: determine whether
compiled hierarchy, field width, focus and all outcomes work at 1440/375/320/640px
in light/dark. DOM tests cannot establish CSS geometry or native keyboard flow.
Use owned ephemeral loopback Vite preview under actual asset CSP and Chromium,
synthetic HTTP fixtures only; no real password action, cloud/reset or deployment.
Close browser/server in finally and remove exact owned captures/runner/logs.
Affected build/type checks and one fresh final full gate follow clean candidate.

Rendered result: final Chromium matrix passed four widths in light/dark under
actual dashboard asset CSP. Reviewed empty desktop light, unknown mobile dark
and rejected 320px light captures with cleared fields only. Compared with 370's
recorded inline Password/Sessions baseline: stronger operation separation,
normal-width fields, explicit Other sessions consequence and labelled results
improve hierarchy without making a second settings column. All rendered empty,
editing, validation, pending, rejected, unknown, success and session cases were
checked for readable/reflowing content, native autocomplete/Tab/Enter, stable
focused DOM on resize and single request. Unknown guidance remains beside its
disabled button; identity inspection never enables blind password retry. Clean
capture-free browser rerun passed. No password screenshots, traces or real auth
mutations. HTTP fixtures do not claim backend or hosted acceptance.

Initial review could not open sandbox loopback listener (EPERM); authorized host
loopback review succeeded. A review-harness release callback initially narrowed
to never; exact-optional handling and a callback holder's settle method corrected
that harness-only type error. Temporary runner's missing-address type guard was
also corrected. Affected typecheck/build now pass; no runtime product correction,
timeout or retry change. All owned capture probes/runner/PNGs removed. Clean
focused Security/app tests passed 37/37; docs checks passed. Account behavior is
covered in app.test.tsx (there is no separate account-page.test.tsx owner).

Final gate checkpoint: question is whether the cleaned presentation/test/docs
candidate preserves the complete deterministic repository graph. Focused and
compiled proofs passed; these cannot prove all architecture/type/workerd/DB
owners. Run corepack pnpm check --force once, no cache, against repository
 ea8aebe42025740b628416b73aaee761b044e688 plus this intentional diff. Standard
local PostgreSQL/workerd fixtures require host process/listener/Docker access;
no deployment/cloud/provider reset. Retain bounded safe failure evidence and
standard owned teardown; inspect final diff and Docker inventory afterwards.


## Final acceptance and cleanup

Fresh `corepack pnpm check --force` passed **32/32 tasks, zero cached**,
in **3m18.349s**, including **284/284 dashboard tests**. Clean focused Security/
app tests passed **37/37** (Security **13/13**); affected dashboard typecheck/build,
docs and two compiled-browser matrices passed. The second browser matrix ran
after removing screenshot probes. No full-gate failure or coverage waiver.
Standard nonfatal bundler, lint and local-binding warnings remain. No hosted
journey, real password mutation, cloud reset or deployment required/executed.

Research applied: [React identity/state preservation](https://react.dev/learn/preserving-and-resetting-state)
and [TanStack Form validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation).
Existing integration remains unchanged; no upgrade or new external guarantee.
Retained all existing validation/unknown/account/logout/theme proofs. Added
operation-group/autocomplete, reverse overlap/value retention and two late-result
regressions; compiled browser covers actual state/keyboard/width/theme behavior.
Copy mapping: Sessions -> Other sessions; static result titles and wait reasons
added above/beside existing safe feedback. No functionality or tests retired.

Docs impact: updated control-panel-frontend.md, dashboard-view-design.md,
testing.md and docs/README.md for implemented presentation/explicit browser proof;
parent/task/queue advance to **378**. Semantic design-system/token contract, auth
transport and security truth/retry policies remain unchanged.

Debug residues: removed exact owned temporary task-377-review.ts runner, capture
probes, cleared-field PNGs and task377 logs after preserving bounded results here.
Owned Chromium contexts/browser and ephemeral loopback server closed in finally.
Docker audit retained only pre-existing shared vibeeasy-postgres, untouched.
Normal ignored build outputs/caches remain tooling-owned. Final tracked/untracked
diff contains only intentional product/test/docs changes; no credential, debug
route, bypass, trace or unresolved owned resource. Parent 369 remains open.
