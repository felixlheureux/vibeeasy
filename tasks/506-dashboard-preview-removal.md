# Task 506 — Remove the dashboard preview and use Live for human review

**Status:** Implemented; local acceptance complete, 2026-10-14. Coherent development rollout remains 513. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 452. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

## Task-size gate

One dominant reviewable outcome with 2 coupled milestones and the failure model below. Follow [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md); recheck the actual caller inventory before coding. Split additional independently mergeable outcomes rather than exceeding three milestones or creating a generic framework. Task 452 is in flight: do not edit, reopen or absorb its implementation or acceptance. Preserve concurrent commits and completed evidence.

## Goal

Replace the dashboard's embedded Working application with a useful Project workspace summary and confirmed Live review.

## Why now / dependency

The human approved complete hosted-preview removal on 2026-10-14. Task 452 is currently in flight and must finish unchanged. This is the first removal child; a hidden button or disabled iframe is not completion. Follow [README.md](README.md) for execution order. All implementation children remain local until 513 publishes the coherent removal; no partial hosted cutover or compatibility bridge.

## Required context

Read root AGENTS.md, docs/README.md, TEMPLATE.md, parent 505 and the applicable owners: docs/control-panel-frontend.md; docs/design-system.md; docs/first-project-experience.md; docs/dashboard-view-design.md; apps/control-panel/AGENTS.md. Inspect current source and predecessor evidence; task paths are a starting map, not permission to overwrite newer correct code.

## Current implementation / starting map

- apps/control-panel/src/features/projects/components/{working-app,preview-open}.tsx — viewer and fresh/returning agent setup.
- apps/control-panel/src/features/projects/{preview,working-app-message,api,queries,readiness}.ts — capabilities and status consumers.
- apps/control-panel/src/features/deployments/components/{live-app,production-summary,release-link}.tsx — reuse confirmed Live truth.
- Selected Project Router views, project setup/copy-prompt owners and scripts/working-app-ui-browser.ts — trace actual callers first.

**Known-good pattern:** Reuse selected-Project routing, scoped Query keys, existing project-agent setup, source-download and confirmed production/deployment presenters. Preserve the compact shell and semantic controls.

## Engineering-quality gate and proof obligations

- UI/state → current selected Project/Query/Router owners → actual no-release, deployed, deploying, failed-new-release and unknown observations. Query owns server data; local React state must not duplicate it.
- Trust → existing authenticated BFF and cache teardown → account/Project switch rejects late private results.
- Config → existing dashboard query policy → no new polling interval or status endpoint.
- This is fieldless presentation/navigation; no new Form, schema copy, management console or UI framework is needed.
- Retain original useful failure/cause/phase and targeted secret redaction. Customer source/logs/screenshots remain untrusted; no provider secrets in public results.
- Follow docs/debugging.md: preserve first failure and actual serving revision, identify the owning clock and cheapest falsifiable check. Unknown cause never authorizes timeout increases, arbitrary sleeps or blind replay.

## Locked decisions / invariants

- Keep a useful Working/workspace summary, agent setup, code/download navigation and existing process/log access where already exposed. Remove only the app viewer and preview-specific controls/state; do not add a manual workspace-start button.
- Human app review uses the existing confirmed Live destination. Pending/failed deployment must not replace the previous active release; never label a deployment Live from queue acceptance or a successful build.
- Show a clear not-yet-deployed state with current agent guidance. Do not silently deploy to populate the view. Retain current checkpoint meaning until 483 implements flush/pin.
- Delete iframe mount/postMessage handlers, transient navigation-capability state, preview URL validation/copy paths and preview-only view aliases when their last UI caller is removed. Preserve shared source-download, agent-help and release components.
- Visiting/refocusing/refetching the Project remains read-only and non-waking. No ensure, start, checkpoint or release action from effects.
- Update actual dashboard handoff prompts now; do not wait for 502 while teaching users to open a removed preview.

## Implementation decisions still open

Choose exact helper/file extraction, focused test names and routine UI composition where applicable after current-source inspection. These choices cannot change the product removal, no-compatibility requirement, source safety, trust model or stated environment scope.

## Scope

Dashboard Project presentation, preview-specific client helpers and current handoff copy. Backend removal belongs to 508; existing backend preview routes are not a reason to keep an obsolete UI caller. No source-save UI for unimplemented 485 or broad navigation redesign.

Expected touch points are the starting owners above and their directly coupled tests/docs. Adjacent exports/generated files may change only to complete this outcome. Unrelated implementation, in-flight 452 and completed acceptance records are excluded.

## External research questions

Check pinned React event/effect and TanStack Query cancellation behavior only if those mechanisms change. Use current scoped request cancellation; do not add an effect-driven mutation.

Record exact pin/runtime, official source, supported mechanism, guarantee versus observation, whether the assumption remains valid and its implementation consequence. If no external mechanism changes, say so; do not manufacture a research or provider exercise.

## Implementation playbook

### Milestone 1 — Replace the viewer with truthful workspace and Live presentation

**Deliverable / implementation:** Trace fresh/returning Project flows and existing Live query first. Replace the viewer composition, preserve setup/source navigation, and remove all client capability requests and frame state. Update handoff copy and any preview-only route aliases; existing Working route may remain as the actual summary, not as a redirect shim.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Run focused overview/query/deployment presenter tests; prove no-release and previous-Live-plus-failed-release cases before removing more helpers. Fix a red boundary before the next milestone.

### Milestone 2 — Remove viewer residues and review the compiled UI

**Deliverable / implementation:** Delete dead client helpers/message protocol consumers and viewer-only browser harness code. Retain shared status/download assertions in their actual owner. Review compiled desktop/mobile light/dark and keyboard/error states, including fresh Project and account switch.

**Touch points:** corresponding named owners above; record actual exports after inspection. **Validate before continuing:** Prove entering/refocusing the summary performs no mutation or iframe request; inspect actual screen output and stale-result behavior. Fix a red boundary before the next milestone.

## Failure / recovery cases

| Condition | Required result |
| --- | --- |
| No successful release yet | Honest empty state and agent workflow; no automatic publication. |
| New release fails while an older one serves | Keep the confirmed Live link and expose the failed release separately. |
| Project/account changes during a request | Cancel/ignore late response and clear private state. |
| Status request fails | Unknown/error with existing inline recovery; never infer an inactive or unsaved workspace. |

## Tests and verification ladder

From the repository root with the documented Node/pnpm and native/DB prerequisites, inspect the current scripts and begin with:

~~~bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/features/projects/overview.test.tsx src/features/projects/queries.test.tsx src/features/deployments/deployments.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test:workspace-ui
~~~

Reuse the backend-backed Project/Live journey for the final integrated proof in 513. HTTP fixtures prove failure presentation only. Rename the compiled UI script if its old name no longer fits, updating its actual command rather than retaining a compatibility alias.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [x] No dashboard app iframe, preview start/navigation control, capability request or message listener remains in this feature.
- [x] Working/source/setup and confirmed Live navigation remain useful with truthful no-release/deploying/failed/unknown states.
- [x] Passive navigation/refetch cannot wake compute, start an app, checkpoint or deploy.
- [x] Scoped cancellation, private cache teardown and keyboard/mobile rendering are proven.
- [x] Dead viewer-only helpers/aliases are deleted, focused/fresh deterministic checks pass, and affected docs/handoff copy describe the implemented view.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.

## Execution — 2026-10-14

Pre-implementation sizing: one presentation/removal outcome, two milestones;
use WorkingApp, ProjectSelection, scoped workspaceQuery and existing LiveApp,
without another backend/status service or state mirror. Query/Router remain the
read/navigation owners. Remove PreviewOpen and its capability/frame/message
helpers; retain source/download, history-aware setup and confirmed production.
No new configuration or process/release action. Existing cancellation/identity
boundary is reused. No React/Query external mechanism is being introduced;
pinned React 19.3.0 / Query 5.104.0 behavior remains covered by actual observers.

Baseline experiment: inspect compiled current overview with synthetic identity,
Project, cold workspace and no release at desktop. Source alone cannot establish
visual hierarchy/reflow. One owned Vite preview and Chromium, strict existing
local port; close both and delete temporary script/screenshots after review.
No Docker, PostgreSQL or hosted resources and no overlapping validation.

Milestone 1: inspected the compiled baseline (1280px light) before editing: a
large empty app canvas dominated the cold workspace, with preview-centric status.
Replace it with a compact labelled workspace surface, explicit unknown/read errors,
scoped manual/focus reads and retained fresh/returning assistant setup. Current
Live presentation remains the existing confirmed-production consumer. Deleted
iframe/start/capability/message helpers and obsolete app bookmark route; retained
source navigation and monotonic history/help focus.

Next experiment: build the affected dashboard to regenerate the file Router after
route deletion and produce the actual candidate assets. Focused Vitest imports the
generated Router, so an ungenerated stale import cannot prove the feature. No
provider resources or image build. Vite owns normal generated outputs. Then run
focused overview/query/deployment/setup/Guide regressions sequentially.

Milestone 1 focused result: five selected owners passed **73/73** after correcting
two fixture issues (ordinary prose matched a tool-namespace guard; MSW's cloned
signal did not expose caller cancellation). The final regression observes the
actual fetch signal and late result; product cancellation is unchanged. Fresh
setup, retained focus/history, read-only refresh, denied Project, lifecycle,
unknown read recovery, Working/Live navigation, failed-new-release and confirmed
Live presenters are exercised. Proceed to milestone 2.

Assertion ledger: iframe/message-origin/HMR/bootstrap/start/old-bookmark cases in
overview/api tests are removed-feature proof, not retained requirements. Lifecycle,
authorization, URL/back-forward navigation, fresh/returning setup, guide focus and
source links remain in overview; actual signal cancellation stays in queries and
overview. Confirmed current versus pending/failed release remains in deployments.
Workspace states now have no readiness interval; no view initiates a mutation.
The compiled UI script is renamed to `workspace-ui-browser.ts` / `test:workspace-ui`
without an obsolete alias. Shared backend/cloud preview harness retirement remains
512; their unrelated source/auth/DB assertions are not deleted here.

Milestone 2 experiment: compiled dashboard review now uses the renamed owned
`test:workspace-ui` script. Four 1280/320px light/dark contexts exercise fresh and
returning setup, keyboard refresh, error recovery, no-release, current-plus-pending/
failed release, account replacement and zero mutations/iframes under real CSP.
Screenshots remain temporary synthetic review material. The strict local Vite
server and Chromium contexts close in finally; no external provider or Docker
work, and no concurrent validation. Build passed; focused owners now pass 75/75
including Project/account/Live read cancellation and discarded late responses.

Compiled matrix passed all four viewport/theme contexts. Inspected actual before
and after desktop plus 320px fresh, returning and failed-update Live screens:
compact semantic workspace surface replaces the large empty canvas, long Unicode
identity and controls wrap without horizontal overflow, fresh setup retains manual
prompt/copy, and confirmed Live remains visibly separate from its failed update.
Design judgment: removed one duplicated introduction found in the rendered review;
no theme/palette changes. Rebuild/review the clean final candidate after this small
presentation correction. Existing mixed shell browser proof now checks the stable
workspace summary instead of removed iframe/input state, preserving responsive
Account/menu, form and navigation assertions. Exclusive alias/frame assertions
are retired, not counted as retained proof.

Affected compiled-owner experiment: after the narrow workspace UI matrix, run the
existing `test:design-system` presentation harness sequentially. Its mixed shell
and Project-surface modules were migrated from iframe/old-alias to stable summary
assertions, and shared setup prompt copy changed; a narrow summary page alone
cannot prove retained shell/Form/Account/Guide behavior. It uses synthetic HTTP,
strict owned local servers and Chromium with existing finally cleanup; no Docker,
provider mutations or new acceptance bypass. Preserve any first failure and return
to the specific browser module rather than repeating the whole harness blindly.

First mixed browser failure: shell after failed sign-out/session inspection at
`dashboard-shell-browser.ts` expected the method chooser, but its actual preserved
URL still selected `method=manual` and rendered a fresh starter step. This is a
fixture expectation mismatch, not a product mutation/preview failure. Keep Router
selection authoritative; assert manual URL, starter step, no retained Basic
selection, disabled Continue and one sign-out. Run that exact compiled shell
module through a temporary owned runner before retrying the broader harness.
All preceding responsive workspace/menu/Account assertions reached this boundary.
No deadline, retry or product auth change. The runner owns Vite/Chromium teardown
and will be removed after proof. Only this validation runs.

Focused compiled shell passed with Router-owned manual selection and fresh form
state. Removed the temporary shell runner. Inspected the final 320px dark summary
and prior fresh/Live/error renders; removed screenshot probes from the permanent
matrix after review. No product change followed the accepted compiled UI. Re-run
the complete mixed presentation harness once against the corrected shell fixture;
this is fresh affected-owner acceptance, not a retry of an unexplained failure.


Actual product exports: `WorkingWorkspace` in
`components/working-workspace.tsx`, `workspaceQuery` for passive scoped reads and
existing `LiveApp` for confirmed production. Removed `WorkingApp`/`PreviewOpen`
viewer exports, preview navigation/message/readiness helpers, capability API client
and app bookmark route. The public workspace schema/backend remain 508's owner.

Complete compiled mixed presentation acceptance passed after the focused shell
correction: desktop/mobile/reflow and light/dark reference, actual CSS/token
checks, Form/portal/keyboard, shell workspace/Account lifetime, Project collection/
settings/deployments/Live/creation, Guide/security/recovery and retained pending/
unknown/conflict cases. The actual browser harness closed owned servers/contexts.
No provider or hosted behavior inferred. Final product naming is WorkingWorkspace;
run affected type/tests/build, then clean compiled summary regression and the
fresh deterministic repository gate sequentially. A broader gate is now justified
by green focused/compiled owners and the deletion of Router/client exports; those
checks cannot prove all remaining repository consumers. No Docker/native suite is
needed for this frontend-only child. Existing full gate owns its local fixtures
and normal teardown; 513 owns integrated backend/provider rollout.

Final cleanup before acceptance: temporary baseline/shell runners, screenshot
probes and all 17 inspected synthetic PNGs removed. Permanent regression matrix
has no screenshot side effects. Formatting, documentation and whitespace checks
passed; no temporary product logs, bypasses, configuration flags or provider
resources were introduced. Affected dashboard typecheck, complete package tests
and fresh build passed. Next run the clean compiled summary matrix, architecture
check and fresh full repository gate strictly sequentially. Ordinary ignored build/
test artifacts remain tool-owned; remaining scratch text logs will be removed
once their bounded result evidence is recorded here.

Test-count reconciliation: complete dashboard suite changed 404 → 360 cases.
Overview retains 14 non-viewer cases, retires 39 iframe/start/message/alias-only
cases and adds 7 summary/read/error/scope cases (53 → 21). The capability-only API
owner's 3 cases retire with that deleted client. Query tests replace the 9 removed
preview-readiness polling variants while retaining 3 passive workspace states and
actual detached-read cancellation (13 → 4); UI error recovery remains in overview.
Deployment, source download, identity/Form and other feature assertions remain.
This count change reflects removed feature proof, not a smaller selected gate or
reduced coverage of retained behavior.


## Completion report

Implemented: WorkingWorkspace replaces the dashboard app iframe with scoped
workspace observations, existing setup/source links and confirmed Live review.
Preview start/navigation/capability/message helpers and the old app alias are
deleted. Handoff and Guide copy direct testing locally and human review to a
confirmed release. No automatic start, checkpoint or deployment was added.

Engineering evidence:
- Authoritative path reused: selected Project context/Router, workspaceQuery,
  ProjectAgentSetup, Code/source-download and existing LiveApp/productionQuery.
- Invariants/atomicity/concurrency: no backend mutation or durable state change;
  scoped Query cancellation and account teardown discard late observations.
  Current production alone owns the public destination; failed/pending attempts
  remain separate. No duplicate server state in React.
- Config ownership: existing read/focus/reconnect policy; readiness interval and
  its client consumer are removed. No new operational constant or API.
- Applicable rules/proof: original shared semantic controls/theme, actual compiled
  1280/320px light/dark/keyboard/error review, retained mixed shell/Form/account
  browser proof, source/navigation and denied/late-response unit boundaries.
- Shortcuts avoided: no hidden viewer, compatibility alias, startup flag, new
  form/state framework, fake save status, partial deployment or guessed Live URL.

Research: exact installed React 19.3.0 / Query 5.104.0 and existing source owners
inspected. No external event/effect/cancellation mechanism changed; existing scoped
Query signal handling was exercised directly rather than inferring MSW semantics.
No provider research/guarantee or new dependency was needed for this UI deletion.

Tests: focused five owners **75/75**; complete dashboard package **24 files / 360
cases**, typecheck and build passed. Clean `test:workspace-ui` passed four compiled
viewport/theme contexts. Focused compiled shell and full `test:design-system`
passed. `corepack pnpm check:architecture`, docs/format/whitespace passed.
Fresh `corepack pnpm check`: **32 successful / 32, zero cached**, 3m42.321s.
CI remains manual-only; no push or hosted rollout is claimed.

Failure/recovery evidence: no-release stays unpublished; confirmed previous Live
survives a pending/failed update; workspace error stays Unknown rather than asleep;
manual read recovers; detached Live/Project/account results are cancelled/ignored;
fresh/returning setup and focus survive history transitions; all passive UI paths
send zero mutation/iframe requests through the synthetic compiled fixture. The
namespace/cancellation/shell fixture failures and corrections remain recorded above.

Provider/cloud/AX evidence: compiled actual CSS/CSP/browser and retained local
presentation proof only. No hosted backend or SaaS claim. 513 owns integrated
retained-product/backend acceptance and coherent deployment/resource retirement.
Docs impact: frontend architecture, design system/view contract, first-Project,
architecture and testing now describe the summary/Live model and staged backend
removal. Parent 505 assertion ledger and queue are reconciled.
Deviations from task: corrected the mixed shell's stale chooser-after-session
fixture to preserve Router-owned manual setup and prove reset form state. No
product auth/Router semantics or deadline changed.
Follow-ups intentionally not done: local auth/API/ingress/template/config/provider
removal in 507–513, autosave/reliability changes and narrowed diagnostics after 513.
Debug residues: removed. Exact task-owned scratch scripts, screenshot probes,
17 synthetic PNGs and text logs removed after bounded evidence capture. Reviewed
tracked/untracked diff; permanent workspace regression script is intentional.
Owned browser/server/test fixtures settled; normal ignored build/tool artifacts
remain. No external resources or customer source were modified.
