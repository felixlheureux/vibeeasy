# Task 368 — First-Project Experience and Visual-Quality Acceptance

**Type:** Integrated acceptance/review; no broad implementation.
**Status:** Queued
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** 361–367, with actual post-359 baseline and current code evidence.
**Successor:** late [37 — API audit](37-agent-first-api-ergonomics.md), its release-blocking findings, then Sentry 111–113 and post-Sentry test improvements.

## Task-size gate / goal

One integrated outcome: the complete zero-Project -> creation -> actual Project -> agent setup -> returning-workspace journey is useful, visually polished and correct. Three acceptance milestones; defects go to the narrow owning child/follow-up, not another redesign inside this task. A green screenshot or linter is not enough, and an unexecuted environment is not a pass.

## Required context / evidence inputs

Read parent360, experience/design-system/frontend/testing/debugging docs, 361's actual before captures, child completion records and their combined final source diff. Inspect final routes, Form and transient provider, canonical Project history schema/projection/admission, Guide/copy/prompt owners and iframe/query tests. Identify actual source/build/migration/target versions; the initial baseline commit does not prove current deployed state.

## Engineering-quality gate

A/B: actual existing backend/HTTP/session/Router/browser path proves product behavior; the offline reference proves presentation only. C: no duplicate create, lost-response replay, cross-account redirect, form/frame reset or false first-use state. D: private idea/credentials/capability never leave their approved boundaries; capture only synthetic safe data and exact resource ownership. E: current supported browser/Query/Router/guide APIs and official provider references, not model memory. F: no reduced original security/negative coverage, new runtime clocks, blanket retries, cloud cache or CI activation. G: requirement -> owning test/read/browser capture -> observed result; keep source review, visual judgment, local simulation and hosted observations separate.

## Required acceptance matrix

| Scenario | Required evidence |
| --- | --- |
| Verified empty account default landing | Goes directly to first creation step; no empty table/long pre-setup detour or extra welcome click |
| Archived-only/nonempty/search-empty/error/pending | Correct existing destination/state; never false new-account redirect |
| Deep links, Guide, Account, sign out and Back | Accessible before creation; no global trap, bounce loop or unauthorized data |
| Four current starters and capabilities | Actual catalog and Form policy preserved, differentiated accessible selection, no fake controls |
| Name/multiline idea/review | Back/Edit preserves input, correct errors, textarea Enter inserts newline, real single final submit |
| Pending/conflict/quota/unknown create | Honest feedback, preserved choices, inspect before replay, no fake success or compute |
| Confirmed create and failed destination navigation | Canonical Project destination/acknowledgement, safe known-ID link on routing failure, never another create |
| Refresh/back and old handoff URL | Authorized identity-only result, no duplicated create/false receipt, optional idea not resurrected |
| Fresh/started/unknown history | Truthful monotonic 362 semantics; passive/setup operations do not mark; sleeping/recovery does not reset |
| Actual guide use | Canonical public connection URL and exact Project prompt; Already connected/copy/open are not verified connection or development |
| Clipboard/provider restrictions | Usable fallback and current official guidance, no broken mandatory provider choice |
| Account/Project change and delayed callbacks | Private handoff/cache/forms/frame and navigation remain scoped; no stale result changes another user's screen |
| Transition into active workspace | Existing Working/Live/recovery visible, no focus loss/remount/extra ensure from styling or help |

Do not execute a Cartesian product of all browsers/providers/themes for every row. Select representative high-risk intersections; preserve all meaningful invariants and recorded required repetitions in existing independent cloud/native suites. A source-code assertion cannot replace the actual route or database boundary above.

## Visual-quality acceptance, not only functional correctness

Compare the same synthetic-safe states from 361 at normal desktop (~1440px), mobile (~375px), 320px reflow, light/dark and relevant keyboard/zoom/short-height conditions. Open and inspect captures or the actual page. Required observations:

```text
One obvious current task and next action, without repeated headings or receipt screens.
Starter choices are recognizable and meaningfully differentiated; selection/focus is clear.
Name/idea fields have comfortable density, helpful short copy and visible errors.
Review separates editable choices, included policy and the actual create action.
Created Project shows concise choose/connect/prompt work, not an empty preview alarm plus a manual.
Returning workspace remains useful, with setup available but not permanently dominant.
Post-359 rail, typography, semantic theme and component treatments remain coherent across the journey.
Long names/URLs/errors wrap or use existing accessible overflow without clipped actions.
```

Do not claim conversion/usability metrics that were not measured. Document specific issues found and resolved rather than saying Looks good. Polished does not mean more colors, animated decoration, larger empty margins, a Sentry palette or marketing cards. Preserve accessible contrast, visible focus/non-color cues, labels/live announcements, mobile targets and reduced motion. Automated accessibility checks supplement manual keyboard and design review.

## Milestone 1 — Reconcile scope and clean effective candidate

Review all new state/route/component changes against the retained/changed requirement map. Confirm no hidden new provider detector, onboarding service, browser completion flag, API shape duplicate or backend idea field. Verify additive migration/default and canonical compatibility for legacy unknown; public resource additions retain bounded query behavior and current authorization.

Check source extraction reused actual components/typed guide data; Tailwind classes are static and theme values single-owned. Production still excludes the reference and synthetic fixtures. Remove speculative patches/temporary logs/overrides before proof; do not delete historical evidence or another agent's files.

**Gate:** missing or contradictory behavior/state ownership is corrected before broad acceptance, at its existing owner.

## Milestone 2 — Execute real local journey plus targeted negative cases

Run a real local browser through verified human session, server-backed zero/nonzero Project reads, creation and destination. Creation itself must have no Sandbox/provider effect. Exercise a deliberate admitted development operation in the existing controlled real service/DB boundary to prove not_started -> started, then passive reads and returning-cold presentation. A full physical hosted reset is unnecessary to prove a PostgreSQL-owned scalar and a UI composition; retain the independent cloud reset suites unchanged.

Use existing HTTP/network fault seams for unknown create, delayed account switch and failed navigation/clipboard, clearly labelled as fault-fixture evidence. Verify no private idea in request payloads, history/storage/Query/reporting, and no token/capability in external URLs. Test theme/viewport/guide interactions while a form is dirty and an existing iframe is loaded; prove stable identity and no extra compute/capability call.

If actual deployment compatibility of the new field is a remaining material gap, identify exact current schema/Worker versions and the authorized narrow rollout/smoke required. Do not deploy or migrate shared/cloud targets merely because this task exists. Missing permission/prerequisites remain an explicit blocker for that boundary; do not present local tests as deployed proof.

**Gate:** functional/privacy/accessibility failures cannot be waived because the screenshot is attractive. Route fixes to the smallest child; rerun that focused owner before another complete gate.

## Milestone 3 — Inspect final visuals, validate and reconcile docs

Perform the before/after visual matrix above on the combined candidate and record the observed improvements and unresolved limitations. Update current frontend/experience/Guide descriptions to implemented truth, remove obsolete active arrival/receipt instructions and retain completed historical300/302/359 evidence. Reconcile successor pointers and all new tasks in README.

Run required fresh deterministic validation for the final effective inputs, not after every screenshot correction. Preserve appropriate existing backend/Auth/Project/preview tests and exact discovered scope. Record local/browser/fixture/hosted-not-run separately. Clean owned listeners, browsers, synthetic Projects/rows and private traces through exact ownership; unresolved cleanup blocks a clean-completion claim. The approved intentional local reference is not residue but must remain excluded from production.

## Verification ladder

Use actual current scripts/selectors from each child. Minimum final scopes:

```bash
git diff --check
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
```

Also record exact real PostgreSQL history/admission tests and the actual local backend-backed browser journey; no-tests success is prohibited. Use the implemented force-fresh path if caching has since landed. Do not rerun full cloud auth, nine cold resets or release matrix solely for visual changes; they are not silently removed from their own acceptance owners.

## Acceptance criteria

- [ ] complete intended journey has no empty-list or success-interstitial detour and retains safe exit/deep-link/history behavior;
- [ ] real creation/catalog/Form/unknown outcome and account-scoped destination behavior remain correct with no extra side effects;
- [ ] history accurately separates new, started/sleeping and unknown without a tracking platform or false connection claims;
- [ ] concise actual Project setup, clipboard fallback and current guide sources are useful and private;
- [ ] rendered before/after review establishes concrete visual/interaction improvements across representative themes/viewports/states;
- [ ] retained security/preview/data behavior, fresh gates, current docs/queue and owned-residue cleanup are proven; unavailable external evidence is explicit.

## Stop / completion report

Stop at integrated acceptance. Independently scoped new findings go to a follow-up; no broader feature/UI platform or production rollout is authorized.

```text
Final effective source/build/schema identities:
Before/after screen/state/viewport evidence actually reviewed:
Zero-account routing/deep links/back/error matrix:
Creation/single-submit/unknown/destination proof:
History transition/legacy/authorization and query cost:
Exact Project guide/copy/private idea lifetime:
Returning workspace/iframe/account isolation:
Focused/local/backend/browser/fresh full/hosted-not-run results:
Current docs/successor queue:
Debug residues removed / retained with owner / unresolved:
Remaining narrow findings and limitations:
```
