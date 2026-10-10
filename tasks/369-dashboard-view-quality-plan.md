# Task 369 — Bring Remaining Platform Views to the Creation-Flow Quality Bar

**Type:** Parent plan; never assign as one implementation task.
**Status:** Complete 2026-10-10. Tasks 370–382 accepted; next executable late Task 37. Scheduled immediately after completed 368 by human direction on 2026-10-09.
**Priority:** P0 within this ordered presentation workstream.
**Baseline inspected:** `cf6549700ec0a27e86971f54225e5ee3a75eb5f3`; refreshed through `eea191ef6167aea4d20a04aa8488978c52b2b98a` to preserve completed 367/368 and their evidence.
**First executable:** [370](370-remaining-view-review-and-composition-map.md).
**Final acceptance:** [382](382-dashboard-view-quality-acceptance.md).

## Goal and scope

Use the human-approved Project-creation experience as the design-quality reference for the remaining platform views. The target is cohesive, useful screens—not a second theme or identical wizard everywhere. [docs/dashboard-view-design.md](../docs/dashboard-view-design.md) owns page-specific compositions, research, safety and visual-review criteria. Existing design-system and frontend architecture remain authoritative.

Include actual Projects, canonical Working/Live workspace, releases/history/detail, Database, Account/Appearance/Security, Guide, platform human authentication/consent and recovery states. Exclude generated apps/templates and all new product functionality. Preserve the compact rail and completed first-project journey. Source-backed opportunities are not claims of a completed rendered audit; reuse 361/368 evidence and inspect only missing/changed states in 370.

**Additional explicit human decision:** remove the useless Open full size action, not repair or replace it. Task 372 owns removal of the action, dead full-size-only presentation and a minimal authorized old-URL alias to the canonical Working overview. Do not add Expand, Fullscreen, an icon-only equivalent, a popup or a raw Working URL. This is the only approved route-feature retirement in this workstream; normal privacy and preview coverage remain.

## Sequence and bounded children

```text
368 -> 370 -> 371 -> 372 -> 373 -> 374 -> 375 -> 376
    -> 377 -> 378 -> 379 -> 380 -> 381 -> 382
    -> late API audit 37 -> Sentry 111–113 -> test-performance 323–345
```

| Task | One outcome |
| --- | --- |
| [370](370-remaining-view-review-and-composition-map.md) | Complete route/state disposition and rendered reference delta; no product implementation |
| [371](371-project-library-view-refinement.md) | Coherent populated Projects collection, with truthful filtering/pagination |
| [372](372-working-live-workspace-view-refinement.md) | Useful canonical Working/Live workspace; retire Open full size without replacing it |
| [373](373-deployments-overview-and-history-refinement.md) | Clear current-live/next-attempt/history hierarchy |
| [374](374-deployment-detail-progress-refinement.md) | Readable real six-step release inspection |
| [375](375-database-capability-view-refinement.md) | Honest, useful capability setting and one-way-action presentation |
| [376](376-account-and-appearance-view-refinement.md) | Coherent read-only identity and native theme-selection settings |
| [377](377-security-settings-view-refinement.md) | Clear password/session controls without changing security semantics |
| [378](378-guide-and-prompt-library-refinement.md) | Goal-oriented help/recipe discovery reusing current connection content |
| [379](379-human-authentication-view-refinement.md) | Consistent dashboard/native sign-in/sign-up presentation |
| [380](380-oauth-consent-view-refinement.md) | Clear informed consent retaining every security fact and action |
| [381](381-dashboard-recovery-state-refinement.md) | Coherent existing route/session/read-error surfaces and safe recovery |
| [382](382-dashboard-view-quality-acceptance.md) | Integrated actual-screen, accessibility, behavior and clean-diff evidence |

369 is coordination only. Each executable has one dominant outcome, at most three milestones and a scoped owner map. Shared extraction must be justified by actual consumers, not scheduled as an independent abstraction project. If a task exceeds the template's sizing boundaries, split the smallest independently mergeable outcome before coding and update this queue. Do not absorb unrelated bug fixes or unfinished backend features into styling.

## Decisions already locked

- Project creation is the quality reference and a protected regression journey, not the redesign target. Completed 367/368 remain complete; no new acceptance is appended to their historical records.
- Preserve existing routes and capabilities except the explicitly retired full-size presentation. Preserve server ordering/cursors, Form/Query/Router ownership, private-cache reset and unknown-outcome recovery. Presentation does not require new API fields, provider queries, polling or mutations.
- Keep one editable semantic theme, existing 5rem rail and current shared components. No Sentry colors, second permanent navigation column, generic PageBuilder or card-for-everything treatment.
- No invented charts, totals, screenshot thumbnails, provider badges, profile fields, connected status, device/session lists, deploy/reset controls or generated-app administration.
- Working remains private/warm-only; Live links come only from confirmed current release. Same-Project refresh/theme/layout/help cannot remount the frame or mint credentials.
- Public human auth/consent retains native versus SPA transport boundaries, full warning/permission content and strict CSP. Consent is not a marketing surface.
- Every visible state—pending, empty, refresh, denied, error, unknown—gets intentional treatment. Unknown Database observation cannot be labelled Off; fix at its existing presentation owner after confirming the parent gate.
- Maintain coverage for retained behavior, local reference exclusion and exact resource cleanup. Tests specific to the deliberately removed full-size control/view may be retired; migrate their useful preview/privacy/identity assertions to the canonical view and add old-URL/no-control proof.

## Rule -> owner -> proof

Theme/reuse -> `packages/ui` and dashboard `content.tsx` -> compiled styles and actual consumers. State -> existing feature hooks/Form -> tests for pending, stale, account switch and unknown outcomes. Navigation -> typed Router -> direct link/history/keyboard behavior and authorized old-URL alias. Preview -> current PreviewOpen -> same frame and zero new effects. Auth -> existing shared layout plus native markup -> actual compiled no-JS/native and hydrated flow where supported, safe escaping/CSP. Visual judgment -> inspected same-state captures beside the creation reference, not unit-test color assertions.

Every child reports applicable A–G engineering gate decisions. No provider/runtime/config work is justified solely by visual polish. Do not change semantics just to avoid a hard screenshot state.

## Documentation ownership

`docs/dashboard-view-design.md` is the approved target; `docs/control-panel-frontend.md` describes implemented flows. Update precise current descriptions with each implementation, without copying component APIs into prose. `docs/design-system.md` remains the single token/reuse authority. Parent/queue completion records report actual evidence; historical tasks remain unchanged. The docs index and dashboard AGENTS link this target and state its post-368 scheduling.

At implementation of 372, reconcile current active instructions that prescribe full-size navigation, including frontend, design-system, first-project-experience and explicit browser guidance. Preserve historical tests/results as historical; do not let an old preservation requirement reintroduce the removed button. The current README order supersedes earlier next-37 pointers in completed acceptance records without rewriting their evidence.

## Verification cadence and completion

Start each view from current code and valid 361/368 captures. Use selected behavior tests and a local rendered screen, then affected types/builds, then the required final gate on a credible cleaned candidate. 382 reconciles combined evidence and runs required fresh integrated validation; independent proof remains valid only for unchanged effective inputs. No new visual testing framework, snapshot explosion, retry or coverage waiver. Source review is not rendered proof and a fixture is not hosted interoperability.

Close when every current route/state in the inventory is improved or explicitly preserved with evidence, the creation reference remains intact, the useless control is actually gone, final intended source has no debugging residue and no unauthorized effect/resource is introduced. No product implementation or deployment occurs by authoring these tasks.

## Completion report

```text
Children and effective revisions:
Route/state disposition, including preserved views and retired detour:
Creation-flow reference and actual visual comparisons:
Shared owners reused; local exceptions and reasons:
Retained behavior/security/identity/frame proof:
Focused/affected/fresh combined checks and unexecuted boundaries:
Documentation/queue status:
Debug residues: removed / retained with reason and owner / unresolved:
Narrow follow-ups intentionally not done:
```


Task 373 completed 2026-10-10: confirmed Live and distinct attempts now have
clear hierarchy; history groups toolbar/records/continuation with readable phone
IDs/dates and honest independent stale feedback. Focused 34/34, compiled Chromium
Project/creation matrices and fresh deterministic gate (32/32, zero cached,
1,914 tests) passed; exact owned cleanup recorded in the child. No deployment or
provider/state/polling change. Next executable: 374; parent remains open.


Task 374 completed 2026-10-10: release detail now leads with safe outcome and
separate Live/desired roles, labelled public identity/known timestamps and a
static six-step timeline with adjacent text statuses/decorative icons. No
estimated progress, new controls or changed polling/provider semantics. Focused
47/47, inspected compiled Chromium state/width/theme matrix and fresh full gate
32/32 tasks (zero cached, 1,927 tests) passed; owned cleanup complete. Next
executable: 375; parent remains open.


Task 376 completed 2026-10-10: compact labelled read-only identity and native
Light/Dark/System icon/radio tiles, with existing query/theme/privacy owners.
Clean focused Account/app/Security 33/33, inspected compiled Chromium responsive
light/dark/state review and system/refresh/cross-tab/form-lifetime proof passed.
Fresh full gate 32/32 tasks, zero cached; docs/owned cleanup reconciled. Task 375
is already closed in its own evidence/current queue. Next executable: 377;
parent remains open pending its remaining children/integrated acceptance.


Task 377 completed 2026-10-10: separate Password/Other sessions groups, visible
consequences, bounded fields and labelled pending/confirmed/rejected/unconfirmed
outcomes. Existing credential transport, Form identity, overlap and unknown
inspection/account/teardown semantics retained. Clean focused 37/37 and compiled
Chromium four-width/light-dark state/keyboard/reflow matrix passed; fresh full
gate 32/32 tasks, zero cached (284 dashboard tests). Docs/owned cleanup reconciled.
Next executable: 378; parent remains open for later children/integrated acceptance.


Task 378 completed 2026-10-10: goal-oriented Guide headings, visible closed recipe
descriptions and retained Start/Build/Live/Help anchors; one registry/setup/copy
owner remains. Session-gated bookmark scrolling now honors the Router-selected
section. All recipe/help/provider content and exact/generic privacy boundaries
retain their proofs. Clean focused 32/32, inspected compiled Guide matrix and full
shared-browser command passed; fresh gate 32/32 tasks, zero cached, 287 dashboard
tests. Docs/residue cleanup complete. Next executable: 379; parent remains open.


Task 380 completed 2026-10-10: native consent groups full requester/publisher/
destination facts, all permissions and independent unverified/loopback warnings
before adjacent 44px Approve/Deny controls. Existing provider/handle/origin/
session/CSP and scope authority retained. Clean focused 11/11, PostgreSQL consent
6/6, real no-JS browser 2/2 and inspected compiled width/theme/long-content/
keyboard matrix passed; fresh gate 32/32 tasks, zero cached. Docs/owned cleanup
reconciled. Task 379 is complete in its own record/current queue. Next executable:
381; parent remains open pending recovery and integrated acceptance.


Task 381 completed 2026-10-10: provider-free route/session recovery composition,
44px retry/exit targets and reporting-failure containment preserve original safe
outcomes, shell navigation, identity/read ownership and unknown-write inspection.
Clean focused 34/34, inspected compiled width/theme/keyboard recovery matrix and
complete maintained design-system browser proof passed. Final fresh gate 32/32
tasks, zero cached, 1,960 tests; docs and owned cleanup reconciled. Next executable:
382; parent remains open pending integrated acceptance.

Task 382 completed 2026-10-10: actual compiled/native view audit and retained
real-local security/preview/deployment-read acceptance passed; legacy browser
assertions and responsive ARIA guidance reconciled. Additional human direction
made Auth headers match the dashboard's shared wordmark. Final fresh gate passed
32/32 tasks, zero cached, 1,960 tests; exact owned cleanup completed. All children
370–382 are complete and the parent is closed. Next executable: late Task 37.
Hosted source/recovery/release and exhaustive accessibility remain separately
labelled, not inferred from this presentation audit.
