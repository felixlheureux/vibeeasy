# Task 363 — Route a Truly Empty Account Directly Into Project Creation

**Status:** Queued — after 359 and 361–362.
**Priority:** P0
**Parent:** [360](360-first-project-experience-plan.md).
**Depends on:** [361](361-first-project-flow-and-rendered-design-review.md); follow the parent's default sequence after 362.
**Successor:** [364](364-polished-project-creation-steps.md).

## Task-size gate / goal

One routing outcome: an authenticated default landing with confirmed zero Projects enters the existing creation page directly, without a redundant empty browser or redirect trap. At most three coupled milestones in current Query/Router entry composition and its tests. No new onboarding endpoint, wizard, stored completion flag or auth redesign.

## Required context and current starting map

Read [first-project-experience.md](../docs/first-project-experience.md) sections 1–3, the current frontend Query/Router/session contract and debugging policy. Inspect actual post-359 source:

```text
apps/control-panel/src/routes/_dashboard.index.tsx
apps/control-panel/src/routes/_dashboard.projects.new.tsx
apps/control-panel/src/features/projects/components/projects-page.tsx
apps/control-panel/src/features/projects/queries.ts; api.ts
apps/control-panel/src/features/project-creation/new-project-page.tsx
apps/control-panel/src/features/auth/components/session-view.tsx
apps/control-panel/src/lib/query/keys.ts; scope.tsx (resolve the actual scope module)
apps/control-panel/src/features/projects/projects.test.tsx; queries.test.tsx
```

At the inspected baseline, root defaults to `q=''` and `archived=true`; ProjectsPage derives `accountEmpty` from a successful unfiltered result including archived and renders `GettingStarted welcome` below browsing controls. Inspect actual API semantics: `includeArchived` means include both active and archived, not archived-only. A new route guard must not silently change filters or turn a permission error into empty onboarding.

## Engineering-quality gate

**A/B:** use current Projects query options/API and Router destination, not another count service or useEffect fetch. Read authorization is server-owned; SessionView/account scope fences private observers. Pick one routing decision owner, not both an effect and a loader competing to navigate.

**C:** current-scope successful data establishes emptiness. Pending/refetch/old-account cache cannot redirect. Identity changes invalidate the decision. Navigate only from the eligible landing; do not react globally to project-list invalidation after creation or while a form is dirty. A route preload alone must not perform visible navigation. Use supported typed Router navigation/redirect semantics and history replacement.

**D:** all private/deep-link permission checks remain. `first` query flags or localStorage are not truth. No new credential storage, client-side authorization, provider lookup or backend mutation. Safe post-login return locations keep their current policy.

**E:** verify installed TanStack Router and Query semantics for active navigation, aborts and preload; current examples are not proof of exact installed APIs. Keep the existing request client and cancellation path. No library upgrades.

**F:** no new query timings, polling, page-size limits or environment flags. Existing first-page read is sufficient; don't scan every Project page. Display classification is not an operational knob.

**G:** exact root zero result -> replacement navigation; excluded states -> correct existing view; account race -> no old-scope redirect; browser Back -> no bounce loop. These require route interaction tests, not a static source assertion that `navigate` appears.

## Locked behavior matrix

| State/entry | Required behavior |
| --- | --- |
| Default root, verified identity, successful fresh unfiltered first page, `data=[]`, no next page | Replace with `/projects/new`; first creation step visible and heading Create your first Project |
| At least one active or archived Project | Existing Projects browsing; do not call it a first account |
| Pending, initial error, missing/denied workspace, invalid response | Current safe loading/error/denial, never automatic create |
| Search-no-match, explicit active-only filter, later empty page | Existing contextual empty/filter recovery, not a new account inference |
| Guide/Account/Security or Project/deployment/settings/full-size deep link | Preserve requested destination and authorization; no global first-project trap |
| Creation in progress or confirmed destination | No redirect driven by stale empty-list data or later refetch |
| Account A's delayed empty response after B signs in | Discard; do not navigate B |

Use one verified emptiness observation where available; no duplicate requests just to render a different heading. A direct `/projects/new` visit may show New Project until the actual scoped account result supports first-project wording. The form must not remount or lose values when wording changes. Styling and detailed wizard composition belong to 364.

For a first-project exit, keep Guide/account/sign-out available and make Cancel/Not now lead to an actual safe destination such as Guide. It must not immediately return to a root that auto-redirects again. For nonempty accounts, normal Back to Projects remains valid. Do not add a persisted dismissal/completion system to solve this. Browser Back/forward and exact old handoff bookmarks remain functional; 365 changes success routing separately.

## Scope and implementation choices

Expected edits are the root route/ProjectsPage routing boundary, small creation-heading/exit composition and relevant tests. A tiny typed pure predicate may be useful; it does not replace current Query options or server validation. Choose supported loader versus render-level routing from the actual architecture, with one owner and explicit preload behavior. Do not hand-edit `routeTree.gen.ts`; regenerate only if route source changes require it.

No API/schema/backend changes are required. Do not remove the reusable connection guide from the dedicated Guide page, reorder the wizard, change account scope or start compute. Remove only the obsolete root empty-page composition, keeping failure/filter states and any remaining Guide consumer.

## Milestone 1 — Establish eligibility and routing once

Write the above matrix against current root/session/query behavior. Implement the narrow root decision using an authorized successful first-page observation. Prevent visible empty-toolbar flash while deciding, but keep a bounded truthful loading region and accessible error recovery. Replacement navigation cannot fire from an old scope, unrelated route or unused preload. Keep existing filter/search semantics and data ordering.

**Validate:** zero/default and nonzero/archived cases pass; initial error and filtered emptiness do not redirect; root loading is not a fake empty result. Assert no create, ensure or preview request.

## Milestone 2 — Make first-entry and exit coherent

Provide first-project heading/context to the actual creation form without a second wizard or duplicated account fetch. Remove only the now-unreachable welcome interstitial from root composition. Keep safe exit/Guide/account utilities and ordinary New Project behavior for returning accounts. Preserve all private destinations and the post-login return path.

**Validate:** browser Back cannot bounce between empty root and creation; explicit Guide/account/deep links remain reachable; resolving first-project copy after input begins does not reset the Form.

## Milestone 3 — Race and local browser proof

Run delayed A-to-B response, navigation-away, stale successful-empty cache followed by nonempty fresh result, offline/error and repeated root-visit tests. Use a small real local browser/session/Projects read journey to prove the actual decision boundary; controlled HTTP fixtures cover failures but are not server authorization proof. Update current landing-flow docs only when implemented. Remove temporary guards, duplicate predicates, obsolete imports and debug residues before final validation.

## Failure/recovery and verification

Missing response/has-more ambiguity -> preserve existing view/error, no forced onboarding. Redirect attempted after navigation away -> ignore through the owning Router/scope guard. Session expires -> established SessionView behavior. Catalog unavailable after redirect -> creation displays its own recoverable catalog failure, no root/creation retry loop. Browser history navigation never repeats creation.

Use existing selected Projects/navigation tests while iterating; record the actual filenames. Final scopes:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

No full cloud/reset suite or deployment is needed for this routing change. Use the current fresh-gate mechanism at completion and the debugging policy for failures. Existing post-359 navigation/focus/accessibility tests stay meaningful; update only intentionally changed first-landing expectations.

## Acceptance criteria

- [ ] confirmed zero-Project default landing enters creation directly; the first step and first-project copy are usable;
- [ ] error/loading/filter/archived/later-page states never masquerade as a new account;
- [ ] deep links, safe login return, Guide/account access and non-looping Back/Cancel behavior remain;
- [ ] old-scope/preload/refetch races cannot redirect unrelated or active-form routes;
- [ ] existing read owners are reused with no count endpoint, duplicate mutation, provider call or persisted flag;
- [ ] focused/real-local/fresh proof, current docs and residue cleanup are complete.

## Stop / completion report

Stop at direct empty-account entry. Do not implement wizard restyling or post-create guide here.

```text
Implemented routing owner and exact eligibility:
Preserved filter/deep-link/back/session behavior:
Current Query/Router pins and any API-dependent decision:
Focused matrix / real local browser / no-side-effects evidence:
Failures and account-race proof:
Docs and final gates:
Debug residues removed / retained with owner / unresolved:
```
