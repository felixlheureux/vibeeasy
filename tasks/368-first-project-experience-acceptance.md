# Task 368 — First-Project Experience and Visual-Quality Acceptance

**Type:** Integrated acceptance/review; no broad implementation.
**Status:** Complete 2026-10-09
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

- [x] complete intended journey has no empty-list or success-interstitial detour and retains safe exit/deep-link/history behavior;
- [x] real creation/catalog/Form/unknown outcome and account-scoped destination behavior remain correct with no extra side effects;
- [x] history accurately separates new, started/sleeping and unknown without a tracking platform or false connection claims;
- [x] concise actual Project setup, clipboard fallback and current guide sources are useful and private;
- [x] rendered before/after review establishes concrete visual/interaction improvements across representative themes/viewports/states;
- [x] retained security/preview/data behavior, fresh gates, current docs/queue and owned-residue cleanup are proven; unavailable external evidence is explicit.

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

## Execution record

Effective starting revision: `1210989` (367), clean worktree. Docs impact:
testing.md + first-project-experience.md + control-panel-frontend.md, plus parent/queue.
Authoritative paths reviewed: scoped SessionView/Query/Router/Form, memory-only
handoff, ProjectSelection/WorkingApp/PreviewOpen, canonical ProjectResourceSchema,
ProjectsService and HeadlessIdeService admission. PostgreSQL alone owns history;
unknown create uses inspection; setup has no provider/connection detector or history
mutation. Existing iframe/capability and account fences stay authoritative.

Costly-run checkpoint: combined source and child records establish the candidate;
the missing proof is the integrated real-local session/BFF/create -> admitted
development history -> returning-cold browser journey and final compiled visual
matrix. Component tests cannot prove browser rendering or real session/database
behavior. Use existing loopback local services/database and explicit Chromium
owners; retain negative/privacy/security coverage and independent cloud/native
suites. No deployment/shared migration/physical reset is authorized or required.
Owned synthetic users/Workspace/Projects, browsers/listeners and temporary safe
captures/logs use exact cleanup. Final full fresh gate follows focused proof and
listener cleanup; it cannot share port 5173 with local development.

### Candidate review and focused proof

Product source remains `1210989` (367); this change adds integrated acceptance,
repairs stale explicit browser assertions and reconciles active documentation.
Combined implementation reviewed against post-359 `932ea16`: actual Form/Router/
Query/private handoff components, canonical schema and additive history migration,
service admission and unchanged viewer owner. No new backend idea field, browser
completion flag, provider detector, lifecycle service, API duplicate, theme values,
runtime clocks or production UI fixture graph. The nullable checked history
column preserves legacy unknown, defaults only future Projects and conditionally
advances once; membership/archive admission is rechecked before runtime. Project
list projection adds no per-row provider/read query.

Local source/schema/build identity: ordinary launcher, local Worker release
`local`, 27 applied migrations through `0026_tidy_terrax.sql` (journal timestamp
`1791578123252`); migration SHA-256
`73fedb5152370f0d9f3816b4d91f4b5012612ad4aa53e43d931452c0ea2776c1`.
Normal dashboard build passed, CSS `index-D9pT_1s3.css`, SHA-256
`b69dd21882ecc8cfdb15a266b19f577b8913982c0f12f68b982915ff49086e21`;
main JS `index-B8RZRmbQ.js`. Native Auth asset/reference exclusion uses the existing
compiled owner. No remote serving Worker/schema identity was inspected or changed;
local compatibility is proven, hosted rollout remains unclaimed. Old-server
omission -> unknown remains covered by canonical contract tests.

| Requirement | Actual owner/proof | Observed boundary |
| --- | --- | --- |
| Empty/default versus archived/nonempty/filter/error/pending and safe exits | `first-project-routing.test.tsx`, compiled creation/surface fixture; real-local `--first-project` | Real human session/BFF/PostgreSQL empty and archived reads, repeated replacement/Back/Guide/Account and retained mobile Form; filtered/error/cache/account cases are HTTP fixtures |
| Catalog, four starters, Form multiline/Edit/policy and final submit | Real-local create/catalog, `new-project-page.test.tsx`, `project-creation-ui.ts`, compiled creation owner | Four current starter choices; App required Database/Accounts and optional other policy; textarea newline, same dirty Form, one exact final payload, validation and keyboard focus |
| Pending/conflict/quota/unknown/destination failures | Existing route/Form tests and compiled pending/unknown/conflict matrix; real PostgreSQL creation/catalog suites | No fake success/blind replay, preserved choices, name inspection and known-ID navigation recovery; fault seams remain explicitly controlled |
| Canonical destination/refresh/back/legacy | Real-local `--first-project-experience` reuses destination owner; account/navigation races remain route tests | One 201 create, actual Project/focus/live receipt, no receipt/idea after refresh, authorized legacy redirect, Back/Forward and no extra create |
| Durable new/started/unknown history and query cost | `project-development-state.integration.test.ts`, `ide-admission.integration.test.ts`; new integrated local helper | Real migration/concurrency/authorization and admission; integrated controlled source read sees started through actual BFF before runtime, later passive cold read retains it; no direct history update or Sandbox |
| Exact setup/private idea/clipboard/provider restrictions | Setup/creation component tests, `project-agent-setup-browser.ts`, real-local destination | Canonical authorized ID/name and JSON-escaped synthetic idea copied; idea absent from transport/history/storage, disappears on reload/account/Project teardown; denied clipboard/manual selection and documented restrictions; no connection verification |
| Active setup/returning workspace/iframe/account isolation | Overview tests, compiled shell/surface owner, integrated local helper | Focused setup survives observed started; reload shows ordinary resting canvas; unchanged iframe node/input and request count through help/theme/resize; explicit Live stays Live, prior confirmed Live retained on failed next release |

Executed four selected PostgreSQL files with the actual integration config:
`project-development-state`, `ide-admission`, `control-panel-project-creation`,
`project-creation-catalog`: **4 files / 31 tests passed**, no empty selection.
Full control-panel: **16 files / 241 tests passed**. Explicit build, Platform
typecheck, tooling typecheck, docs:check and check:architecture passed.
Real-local `test:dashboard:local --first-project-experience` and `--first-project`
passed. Retained standalone Chromium `tests/local/project-creation-ui.ts` passed
24 starter/viewport/theme combinations. Existing `test:design-system` passed the
clean compiled consumer/focus/reflow/reference exclusion/Form/frame/clipboard
and failure matrix. Independent native/cloud/auth/reset/release suites were
preserved, not executed or relabelled as new hosted proof.

### First failures and corrections

The old destination helper expected pre-366 `I want to build …` and clipboard
feedback, always-visible setup on Live, and a desktop-only exact Guide link while
at 320px. Last good boundary: real 201 creation and canonical destination with
current escaped prompt. First bad boundaries: obsolete text assertions, then the
inaccessible mobile locator (Playwright action clock expired, not a server clock).
Reviewed actual prompt/copy/Working-Live owners before changing assertions. Current
idea text and exact copied JSON context/ID/name are verified; Live hides help,
Working restores the private context; the visible contextual Guide link exercises
Back/Forward. No product timeout/retry/security change, replay or provider action.
The fixture creation matrix also now declares real newly-created not_started
history and uses the same current copy contract.

A new integrated assertion initially demanded the resting canvas be absent from
the DOM. A later focused run observed the intentionally retained hidden viewer
once its passive query completed. Corrected to assert hidden presentation, matching
the frame-lifetime contract; after admission/reload it must be visible. Focused
clean final local rerun passed. No product correction or speculative patch.

### Inspected final visuals and comparison limits

Captured actual compiled Router/Form/components under the existing asset CSP,
using existing synthetic HTTP DTO/catalog-copy fixtures at 1440/375/320px in
light/dark; 720x450 creation is 200%-equivalent reflow and 360px short-height
review actions were keyboard reached. Workspace owner additionally covers
640px reflow and the shell 1024x240 short-height. Reviewed representative images,
not a claim that every automated duplicate was manually inspected. The main
capture inventory contained 59 creation states and 96 Project surface states;
selected ready-frame review added four desktop/mobile/light/dark captures. Real
local created-Project 320px capture was opened too. Raw synthetic captures and
scratch runners are removed. Task 361's original raw images were already removed
by its owner; comparison uses its recorded actual baseline/state inventory, not
newly invented before screenshots.

Concrete observed improvements against 361: empty entry immediately presents the
starter question; desktop creation uses a decision/context composition instead
of the floating narrow form. Starter icons, capabilities, native radio/check and
outline distinguish selection; mobile cards follow one document column. Name/idea
has clear selected-starter context, native multiline editing and privacy hint.
Review groups the real required policy and editable answers with one final create
button; unknown outcome retains inspection as the next action. Actual created
Project carries one short receipt and useful choose/connect/exact-prompt groups,
without another Open Project screen or competing resting alarm. Returning/unknown
views have ordinary canvas and compact optional help; ready application frame
remains primary and unthemed. Current shell/theme/typography are coherent; long
names/IDs/errors wrap without horizontal document clipping. The sixfold long-name
stress fixture necessarily scrolls before actions on mobile, but actions remain
reachable. No conversion/usability measurement, full WCAG certification, native
browser-menu zoom or provider installation is claimed.

Initial ready screenshots captured in-progress color transitions after manual
class switching. Rejected those transient frames; screenshot-only finite animation
completion produced settled dark controls, which were opened and inspected. No
product theme, timeout or motion behavior changed.

### Clean final acceptance checkpoint

All affected owners and actual browser/DB boundaries pass on the effective test
candidate. Scratch capture scripts/images removed; owned browser/context/ephemeral
servers closed through finally. Exact launcher PID was stopped through its normal
SIGINT handler; ports 5173/5174/8787/8788 are free before the repository gate.
Synthetic local identities/Workspaces/Projects and integration databases/scopes
use the existing exact-owned teardown. Existing persistent local PostgreSQL and
normal build/cache outputs remain repository tooling, not disposable debug data.
Question for the one required fresh gate: do all deterministic owners still pass
on this cleaned final candidate? Focused tests cannot cover the full retained
Worker/PostgreSQL/starter/static graph. Scope `corepack pnpm check --force`;
existing deterministic owned fixtures only, no remote rollout/reset, normal
fixture cleanup. Full gate result is recorded below after execution.


### Final result and stop

Fresh `corepack pnpm check --force` passed **32/32 tasks, zero cached, 1,901
Vitest tests**, in **3m26.604s**. This includes required package tests/builds/type
checks, real local PostgreSQL, pinned Worker/D1, root/AX and complete deterministic
static gates. Normal informational chunk-size/local binding/fixture-secret notices
remain; expected negative-fixture Worker exceptions are not failed assertions.
No acceptance was skipped or weakened. The clean final explicit local/browser
proof above passed after all harness corrections and strengthened ID/context copy
checks. Final docs/queue-only reconciliation is checked separately below; no
product source changed after the fresh gate.

Docs impact: testing.md documents the real integrated helper and controlled
compute/coordination seams; first-project-experience.md, frontend/README and the
local AGENTS contract now describe implemented truth. Parent 360 and the current
queue close this workstream; Task 37's next audit prerequisites no longer require
retired managed-account bootstrap. Completed 300/302/359 and child evidence remain
historical records, not rewritten passes. Next: late **Task 37 API audit** and its
small release-blocking findings; no successor implementation started here.

Debug residues: temporary capture runners/copies/images and task command logs
removed after recording bounded failure/success evidence; exact-owned local
launcher log directory removed. Browser contexts/listeners and test-owned
PostgreSQL clients/databases/rows settled through existing finally teardown.
No provider resources, trace/HAR, probes, bypasses, instrumentation or unresolved
owned cleanup. Normal repository build/Turbo/Wrangler diagnostics and Docker
image caches remain tooling-owned outputs; the pre-existing persistent local
PostgreSQL service/data and supported offline reference remain intentional.
Final worktree inspection contains only intended test/documentation/task changes.

Remaining limitations: no hosted rollout/migration/physical Sandbox recovery,
assistant installation/interoperability, native browser-menu zoom, full WCAG or
measured conversion claim. Independent real-cloud/native acceptance suites remain
unchanged. No new product finding requires a follow-up from this review.

Final reconciliation checks: docs:check passed (12 active / 345 task docs),
`git diff --check` passed, changed TypeScript Biome check passed with only the
pre-existing local smoke `DATABASE_URL`/Turbo metadata warning. No cache/CI policy
was changed for an explicit local-only command. Final listener audit found none
on owned ports; Docker audit found only the pre-existing healthy
`vibeeasy-postgres` service. Normal generated assets remain unchanged in Git.
