# Task 375 — Refine the Database Capability Setting

**Status:** Queued. **Priority:** P0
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

- [ ] only trustworthy capability observations are labelled On/Off; pending/error/unknown distinct;
- [ ] permanence, application-code responsibility and lazy Live creation are visible and accurate;
- [ ] duplicate/lost-response/inspection/archive/account boundaries remain tested;
- [ ] screen is clear and accessible at desktop/mobile/light/dark without extra product controls;
- [ ] no provider/resource call or optimistic state added;
- [ ] docs, focused/final evidence and residue classification complete.

Stop at Database setting. Report the parent-gate finding, old-to-new state treatment, reuse, exact tests and inspected views, failures/limitations, deviations and debug residues.
