# Task 375 — Refine the Database Capability Setting

**Status:** Complete 2026-10-10. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370; ordered after 374. **Successor:** [376](376-account-and-appearance-view-refinement.md).

## Task-size gate / goal

One outcome: a deliberate Database setting that displays only observed capability state and clearly explains the existing one-way enable action. Three milestones within the current feature. No SQL browser, storage metrics, database provisioning redesign or application-user administration.

## Context / source-backed starting point

Read frontend Database/mutation rules, dashboard-view-design, task template and debugging policy. Inspect `apps/control-panel/src/features/projects/components/database-settings.tsx`, `features/projects/api.ts`, `queries.ts`, `settings.test.tsx`, and its actual route/Project parent gate. The baseline expression `project.data?.database_enabled === true` selects Off otherwise. Determine which pending/error cases the parent already gates; do not claim a live defect without that trace. The target is explicit trustworthy state even through supported background failures.

## A–G gate / locked invariants

A/B: existing scoped Project query and enable mutation own fact and action; reuse content/Field/Alert/Badge. C: cancellation, synchronous duplicate guard, archived gate and unknown-result inspection remain; no optimistic enable or blind replay. D: only public capability data, no provider DB IDs or customer rows. E: enabled capability is not proof a Live DB exists; no provider inference. F: preserve all policies, no polling/clock/schema addition. G: known/unknown display -> query-state tests; click -> one existing mutation; response-loss -> inspect-first test; style -> local browser.

Composition: clear Database heading, short benefit, observed state and one action where supported. A labelled facts/explanation group may distinguish capability from lazy Live resource creation. Use read-only text for enabled capability, never a reversible switch. Before Enable, visible copy states permanence, no immediate Live creation and required application code. Pending/inspection labels say what the existing path actually does. Archived and authorization failures have separate safe explanations.

## Milestones

### 1 — Explicit observation presentation

Trace and model existing local UI states without a second source of truth: initial loading, trustworthy On/Off, archived, read error with/without last-known data, mutation pending and inspect-only unknown. Missing data is Loading/Unavailable, not Off. Stale known capability may remain only with an explicit observation warning and existing safe action gating. No caught failure becomes absence.

**Gate:** tests exercise actual parent and component paths; no request is sent while required authorized data is missing.

### 2 — Consequence and action layout

Apply the creation reference's clear decision-plus-context composition at a bounded settings width. Explanations precede irreversible action and remain visible on mobile. Keep enabled confirmation inline, meaningful non-color state and existing focus target. Do not add a confirmation wizard or extra click unless current policy already requires it. The mutation remains the existing `enableProjectDatabase` path with cancellation/Query invalidation/inspect-first ordering unchanged.

**Gate:** duplicate click, lost response, failed inspection, later known Off/On, archive and account switch preserve exact current semantics.

### 3 — Local review and regression

Inspect supported, disabled, enabled, archived, loading, pending, unknown and failure states in both themes and narrow/wide screens. No cloud database is enabled for screenshots: use controlled local observations and the current backend test where command semantics need proof. Run selected settings/query tests, affected types/builds and final required gate; document implemented setting truth and remove diagnostics.

## Scope / validation

Expected: current settings presenter and tests. May refine safe read-error composition locally; do not change contracts, backend capability defaults, provisioning, Accounts, schema or preview readiness. Use `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/projects/settings.test.tsx` with actual related query tests. Retain existing real service proof; do not repeat a physical recovery suite for presentation.

## Acceptance / report

- [x] only trustworthy capability observations are labelled On/Off; pending/error/unknown distinct;
- [x] permanence, application-code responsibility and lazy Live creation are visible and accurate;
- [x] duplicate/lost-response/inspection/archive/account boundaries remain tested;
- [x] screen is clear and accessible at desktop/mobile/light/dark without extra product controls;
- [x] no provider/resource call or optimistic state added;
- [x] docs, focused/final evidence and residue classification complete.

Stop at Database setting. Report the parent-gate finding, old-to-new state treatment, reuse, exact tests and inspected views, failures/limitations, deviations and debug residues.

## Implementation preflight and review checkpoints — 2026-10-10

Authoritative path: settings route -> ProjectSelection -> existing account-scoped
projectQuery/readProject/public schema; fieldless enable -> existing
useMutation/enableProjectDatabase -> BFF/ProjectsService. PostgreSQL owns capability.
No provider, source, schema, polling or configuration policy changes. The existing
synchronous controller, cancellation-before-cache-write and account-generation
fence own races; unknown acknowledgements remain inspect-first. Public DTOs only;
no application rows/provider identifiers are rendered. One bounded setting reuses
SectionHeader/panelVariants, StatusBadge, Button and Alert. No theme/token or
shared abstraction is added. Docs impact: frontend, dashboard-view design,
design-system, testing and docs index.

Parent trace: initial pending/no-data failures and 401/403/404 hide the outlet;
ordinary background failures retain authorized last-known data plus a read-error
recovery. The original component's false default was therefore not an initial
route defect. Its retained Off lacked freshness qualification and still admitted
Enable. The revised component explicitly labels stale observations and disables
Enable until a successful read. A component rendered independently with no data
also shows Loading/Unavailable, never Off. Inspect-only checks remain available
through ordinary failed reads; archive and account fences remain.

Baseline browser checkpoint: question was whether the compiled setting had a
clear decision hierarchy. Existing assets/actual CSP/owned loopback Chromium
produced inspected 1440px light and 375px dark screens. Baseline presented two
undifferentiated paragraphs, a subdued action and unused outcome space. No real
Project or database was touched. Sandbox listener EPERM required approved host
execution; exact browser/server teardown succeeded.

Focused first-run evidence: all selected tests returned green, but the new MSW
account-replacement handler emitted a swallowed assertion that its cloned Request
signal was aborted. That mock signal was not useful evidence of the application
fence. The test now awaits the late handler acknowledgement and verifies the new
account's Off/action/no-success state through the actual UI; its follow-up run
passed cleanly (18/18 including query isolation). No product timeout, retry or
cancellation mechanism changed.

Compiled review checkpoint: the changed final candidate needs actual CSS/CSP,
keyboard/reflow and state visibility proof, which jsdom cannot provide. Extend
the existing Project-surfaces owner, with synthetic scoped DTOs and controlled
read/write acknowledgements, across 1440/800/375/320/640px light/dark. Capture only
synthetic Database/creation comparison screens under /private/tmp; no SaaS,
provisioning or actual enable operation. The temporary capture driver and images
will be removed; owned browser/server close in finally. Focused types/build
precede browser inspection; the complete fresh deterministic gate follows cleanup.

First compiled run reached Off/stale/failed enable/unknown/inspection/pending/On/
archive/loading correctly, then the existing generic reflow helper required a
Project h1 during a no-data parent failure. The parent intentionally hides that
identity along with the setting. Hypothesis confirmed by the parent source and
zero headings in the browser: use an explicit expected-zero heading assertion
for this recovery state, retaining one heading for every admitted Project view.
No product recovery redesign or timeout change. The first typecheck also found
the temporary capture driver's unconditional closeAllConnections type; the
existing guarded teardown pattern corrected it, and affected types passed.

Compiled matrix passed after the parent-state fixture correction. Actual image
inspection covered desktop light Off, desktop dark unknown, tablet On, phone
Off/pending/failure/archive/loading, 320px stale/denied and the creation reference.
The labelled facts/action hierarchy is clear; full long identity wraps and
consequences precede Enable. Image inspection found pending body text still
stated the last Off as present truth beneath Enabling. Final candidate explicitly
says enablement's result is not confirmed instead. The unchanged mutation path
remains; compiled proof now also holds a status-check read to inspect Checking
and assert it sends no second write. Final fresh compiled review is required
because this wording and assertion changed; no unrelated provider/full-cloud
journey is needed.

Retained proof map: all existing settings assertions remain; pending-enable copy
migrates Checking database… -> Enabling database… while Checking remains the
read-only inspection label. The real-local Database journey uses the migrated
pending assertion and includes the new description-list facts in its existing
contrast measurement. It is not a newly rerun backend acceptance claim. The
full deterministic gate retains the actual REST/modern/legacy MCP PostgreSQL
enablement proof (including concurrent convergence and no provider effects).
No feature/test is retired. Focused settings/query isolation now passes 21/21,
including archived enabled/no-Live-inference and initial 403/404 parent gates.

Final compiled matrix passed, including held Checking and corrected Enabling
text without present-tense Off. Representative final Checking/phone Enabling
images were inspected. All temporary synthetic screenshots, capture driver and
build log are removed; its finally blocks closed exact owned Chromium and
loopback servers. No provider resources or production/config overrides exist.
Diff/worktree audit contains only this setting, retained proof migrations and
its active docs/evidence. Focused regression will run again after cleanup.

Full-gate checkpoint: question is whether the cleaned final candidate preserves
all deterministic owners, including actual PostgreSQL capability semantics,
frontend isolation and compiled assets. New evidence: final focused/browser
state proof and affected build/typecheck; cheaper fixtures cannot prove the
repository dependency/architecture/test integration obligations. Execute fresh
`corepack pnpm check --summarize` once, with normal uncached scheduling and
unchanged timeouts/coverage. Target is only local deterministic fixtures, not
hosted resources; standard test owners clean their exact containers/databases.
Retain a bounded local validation log and summarize any failure before selecting
a focused diagnosis. No deployment or broad cloud recovery is required here.


## Completion evidence — 2026-10-10

Implemented: one bounded Database setting with labelled consequences before the
primary Enable action, persistent enabled explanation, explicit archived state,
truthful observed/stale/missing/pending/unknown labels and safe action gating.
Existing scoped Query, canonical API decoder and mutation cancellation/cache/
inspection sequence are reused. No optimistic capability, provider inference,
new API/schema/timer/theme/state owner or provisioning behavior is added.

Tests: clean-candidate settings/query isolation 21/21; affected dashboard build
and typecheck passed; final existing compiled Project-surfaces Chromium matrix
passed across 1440/800/375/320/640px light/dark, including held read-only Checking,
keyboard enable/success focus, reflow, archive and parent failure gates. Actual
representative synthetic images were inspected before removal. Fresh
`corepack pnpm check --summarize` passed **32/32 tasks, zero cached**, in 3m18s.
This includes retained real PostgreSQL REST/modern/legacy MCP enablement proof,
all frontend regressions, affected builds/types and complete static checks.
Final docs-only completion metadata is checked separately after this gate.

Failure/recovery: duplicate pending input sends one write; unknown/lost or
cross-Project acknowledgements inspect rather than replay; failed inspection
retains a status-check-only action until authoritative Off/On; retained read
failures block Enable, and missing/denied Project data mounts no action. Late
route/account results cannot paint enabled success in the replacement scope.
Existing backend convergence/authorization proof remains unchanged. The
parent-gate and fixture-only first failures are recorded above; neither required
a product timeout, retry or provider change.

Research: reused existing installed React/Query/Router/UI/browser APIs and
repository cancellation/error patterns. No new external protocol/provider
mechanism or guarantee is introduced. Provider/cloud/AX suites and the explicit
real-local BFF browser enable journey were not rerun for this presentation task;
compiled HTTP fixtures do not certify hosted provisioning or deployment.

Docs impact: frontend, dashboard-view composition, design-system reuse, browser
proof and docs-index descriptions reconciled in this change. No invariant or
scope deviation; only retained pending-copy/contrast assertions migrated in the
real-local journey. Account/Appearance and other successor refinements are
intentionally untouched; **next executable: 376**.

Debug residues: temporary driver, synthetic images and build scratch removed;
exact owned browsers/listeners closed. No unresolved owned resource. Standard
ignored Turbo evidence and the local deterministic validation log at
`/private/tmp/vibeeasy-task375-check.log` are intentionally retained as validation
evidence, not product/debug configuration. The final worktree has only intended
Task-375 implementation, tests and documentation changes.
