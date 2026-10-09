# Task 363 — Route a Truly Empty Account Directly Into Project Creation

**Status:** Complete — 2026-10-09.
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

- [x] confirmed zero-Project default landing enters creation directly; the first step and first-project copy are usable;
- [x] error/loading/filter/archived/later-page states never masquerade as a new account;
- [x] deep links, safe login return, Guide/account access and non-looping Back/Cancel behavior remain;
- [x] old-scope/preload/refetch races cannot redirect unrelated or active-form routes;
- [x] existing read owners are reused with no count endpoint, duplicate mutation, provider call or persisted flag;
- [x] focused/real-local/fresh proof, current docs and residue cleanup are complete.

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

## Task 363 implementation / validation record

Docs impact: `first-project-experience.md`, `control-panel-frontend.md` and
`testing.md`: implemented landing and cache-observation/exit semantics.

Authoritative path: mounted ProjectsPage → existing scoped infinite Query / browser
API → cookie BFF / authorized ProjectsService. PostgreSQL remains identity and
Project truth; no backend/schema mutation or provider work is introduced. One
mounted effect owns replacement navigation, gated by successful post-mount read,
idle fetch/Router, exact default landing and current AccountScope. Cancellation
uses the existing request signal; private observers remain inside SessionView.
Only one complete first page with zero data and no continuation proves emptiness.
Creation observes that cache without fetching; existing canonical productStaleMs
classifies heading freshness. No new timing/flag/storage or Form identity exists.

Research: Router 1.170.41, Query 5.104.0. Checked current official
[Router navigation API](https://tanstack.com/router/latest/docs/framework/react/api/router/useNavigateHook),
[Query observer API](https://tanstack.com/query/latest/docs/framework/react/reference/useQuery),
and the Router release matching the pin. Inspected pinned Router imperative
navigation implementation. Component navigation runs after mount; a preload does
not mount ProjectsPage. Query post-mount fetch state distinguishes seeded cache
from a completed read. No dependency upgrade.

Costly-run checkpoint: question is whether the cleaned implementation works through
actual local identity/session/BFF/PostgreSQL and whether unrelated owners still
pass. New evidence: focused 46/46 and control-panel 216/216, typecheck/build passed.
HTTP fixtures cannot certify session authorization; focused `--first-project`
reuses the real-local smoke with disposable admitted identities and one exact-owned
archived read fixture, no compute/deployment. Local launcher initially lacked current
migrations; existing migrations were applied explicitly to designated local
vibeeasy-postgres. Local services/Chromium are owned and stopped after proof; database
and applied migrations are retained by the normal local-development contract.
Full `pnpm check --summarize` is final acceptance, not an experiment after each edit.
No full cloud/reset journey or deployment is required/authorized here.

First focused failures were obsolete root-welcome expectations and an unintended
creation list observer fetch colliding with inspect-first search fixtures. The
retained correction uses a cache-only creation observer and moves Guide coverage
to its actual destination. No test deadline/retry/security boundary was changed.

Focused evidence: three selected files pass 46/46; new real-route matrix is 15/15.
Control-panel suite passes 216/216; typecheck and production build pass. Architecture
and docs checks pass. Real-local `--first-project` passes ordinary login,
authorized zero/archived Project reads, repeat root replacement/Back/Guide/Account
and mobile retained input, with no Project/workspace mutation. Existing exact-owned
teardown completed with exit 0. The four-starter × three-width × light/dark Chromium
creation/handoff/privacy/reflow fixture also passes. It is presentation evidence,
not server authorization evidence. No hosted provider journey was run for this UI
routing task.

Local browser first failure: first replacement/exit/Back sequence passed; iteration
2 attempted Not now from Guide. The harness now begins each explicit iteration at
root; unchanged 30-second action deadline. The architecture first failure was
`queryKey: accountOptions.queryKey` in the cache lookup; it now calls canonical
queryKeys directly. No architecture rule was weakened.

Rendered review: actual local 1280px entry shows the first-Project heading and
starter step directly beside the existing rail, without table/search/tutorial.
The 375px Form keeps its name and actions after resize. Removed a redundant generic
New Project feature heading; the shell still owns that title for direct/returning
entry. Wider wizard/starter polish remains exclusively Task 364. Reviewed temporary
captures were removed; owned launcher/services/Chromium and fixture identities/read
row are settled. Local PostgreSQL and applied migrations intentionally remain.

First fresh full gate: 17 successful / 22 scheduled, zero cached; stopped at three
shell tests expecting empty-account `/` to retain Projects. Earlier aggregate UI
pass had observed that title transiently before replacement. Falsifiable hypothesis:
shell-specific tests should use a returning account, while the new route matrix
owns emptiness. Retained correction populates only the shell read fixture, preserving
its original mounted-shell/focus/auth/navigation assertions; no deadline or assertion
was weakened. Removed the now-unused root-only entryPrompt alias. All live Guide
recipes remain. Next experiment: app shell + routing + Guide + creation owners;
a second fresh full gate follows only if these pass.

Affected shell/Guide/creation/routing rerun passes 55/55, confirming the corrected
returning-account fixture without losing shell assertions. Second full-gate
checkpoint: new evidence is the isolated shell/routing pass and removed unused alias;
first full-gate failure is fully explained. Fresh final `pnpm check --summarize`
rechecks all unchanged owners and current static/type/build/test inputs. Local
listeners and fixture cleanup are already complete; no provider effects to replay.

Final review found and reproduced an additional race at the smallest boundary:
Project emptiness resolved while background identity verification was pending;
verification returned structurally identical account data. SessionView correctly
fenced the first attempt, but unchanged identity data did not retrigger the routing
effect, leaving loading at `/`. The new unchanged-clock focused route case failed.
Retained correction subscribes to the existing identity query's fetching count
(no fetch or credential copy) and reevaluates only this mounted landing when it
settles. Current-scope and idle-Router checks remain mandatory. A delayed different
account still cannot use the old response. Focused routing + shell proof precedes
another final gate; this is new reproduced evidence, not a repeated unexplained
full-gate experiment.

The reproduced same-account identity race now passes, as do all 68 selected
shell/routing/list/creation cases (including 16 new routing cases). Second broad
attempt independently encountered that exact newly added case before its correction;
216 existing tests passed. Pinned useIsFetching source confirms it subscribes to
Query cache changes and calls client.isFetching, without creating a query/fetch.
Final candidate now observes that existing completion signal. Architecture/docs
checks pass again. No further runtime edits are planned. The final local and full
acceptance runs verify this correction; no deadline or concurrency policy changed.

Final local startup failed before Platform readiness: Docker Hub OAuth-token
metadata request returned HTTP 500 while resolving the unchanged pinned image.
No browser/Project operation or fixture was started; launcher settled its children.
This is a provider startup failure, not the routing boundary. One explicit startup
retry is safe (no uncertain product mutation). No image/runtime configuration,
security gate or deadline is changed; a second unchanged failure stops this method.


Final acceptance: fresh `corepack pnpm check --summarize` passed 32/32 tasks,
zero cached, 1,877 Vitest tests, in 3m10s. Summary receipt:
`.turbo/runs/3KTTMmlMcFpPbVTUHbh3hucRJQv.json`. Control-panel final suite is
217/217; the full gate includes fresh typecheck/build, architecture, docs/static,
PostgreSQL and Worker owners. Final real-local `--first-project` passed with exit 0
after the temporary Docker Hub failure cleared. Earlier 24-combination Chromium
creation/handoff proof remains applicable; no creation transport/Form/handoff
behavior changed with the final identity-fetch subscription. No full cloud/reset
suite or deployment was run, as excluded by this task.

Debug residues: removed reviewed desktop/mobile captures, temporary read copies,
and the three exact-owned local launcher log directories. Launcher/Auth/Platform/
dashboard processes and listeners, Chromium contexts and disposable identity/read
fixtures are closed/removed. No temporary probe/bypass/configuration exists. Normal
Turbo/build outputs and the designated local database/applied migrations are
intentionally retained under their ordinary tooling owners. Redacted first-failure
records above preserve shell-fixture, same-identity and Docker Hub evidence. No
unresolved resources. Focused route/shell proof passed 37/37 after cleanup.

Implemented the direct empty-account entry only. Task 364 owns wizard polish;
Task 365 owns confirmed destination routing. Next executable: 364.
