# Task 373 — Refine Current Release and Deployment History

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370; ordered after 372. **Successor:** [374](374-deployment-detail-progress-refinement.md).

## Task-size gate / goal

One outcome: users can distinguish what is live now from the next release attempt and scan history without deciphering a stack of equal-weight statuses. Three milestones in the existing deployments feature. No release mutation controls, new summaries API, data-table framework or metrics.

## Required context / starting map

Read design-system, dashboard-view-design, frontend deployment observation and debugging policy. Start with `apps/control-panel/src/features/deployments/components/{production-summary,deployments-page,release-link,deployment-date}.tsx`, `features/deployments/{queries,status,api}.ts`, `features/deployments/{deployments,queries}.test.tsx` and the existing deployments route. ProductionSummary already deduplicates current/desired/latest; history already uses a bounded three-column table. Reuse these behaviors rather than replacing them with guessed status aggregation.

## A–G engineering gate / invariants

A/B: existing production/history Query owners and domain status maps remain authoritative; content/header/table primitives own visuals. C: the two reads can fail independently, next attempts do not replace current release, rows survive refresh/continuation failure, timers remain the existing policy. D: only validated current production URL is actionable; no internal provider IDs/logs/raw errors. E: Carbon collection principles guide anatomy; don't import its optional bulk/sort features. F: no changed refresh interval/page size/retry/ordering or new runtime value. G: status/identity -> existing API parsing tests; freshness -> independent read-error tests; history -> cursor/race tests; layout -> real responsive review.

Target: one page heading and concise release explanation. The most prominent section answers What is live now, showing confirmed release and public link only when supported. A distinct next/latest attempt is visually subordinate and never repeated when identical. Below is one aligned history surface with a clear header/refresh, release identity/role, outcome/date and the current loaded-count continuation. Use the existing status labels or an explicitly mapped plain-language equivalent; never equate deployment succeeded with active/current.

## Milestones

### 1 — Compose current versus next attempt

Reshape ProductionSummary using the current deduplication/confirmed URL conditions. On wide screens, a quieter adjacent next-attempt area may be used when actual data exists; omit an empty placeholder column. Stack meaningfully on mobile. Explain failed/reconciling next attempts without making the previous serving release appear broken. Keep no-current, unavailable and initial-pending states distinct. Background failure may retain prior data only with visible stale/inspection feedback, not silent freshness.

**Gate:** current absent, current present, desired=latest, failed desired with healthy current and read failure all preserve the exact truth model.

### 2 — Make history scannable

Group toolbar/table/footer using the collection vocabulary from 371 while keeping feature data ownership local. Keep real public identity, role and status readable. Preserve server order and duplicate reconciliation; no client sort on a partial page, synthetic release number/title, summary counts or additional row fetch. Long IDs may have a shorter visual treatment only if the full public identity remains accessible/selectable and links still use canonical IDs. Do not rely on hover-only tooltips. Use native table semantics and current bounded continuation; no hidden duplicate interactive mobile tree.

**Gate:** failed load-more keeps loaded rows and one correct cursor retry; account/Project transitions cannot retain another Project's history.

### 3 — Review and prove

Open representative current/next/history/empty/error and long-ID states in the actual local dashboard, desktop/mobile/light/dark. Compare hierarchy and scanning with the creation reference, not just a DOM snapshot. Run selected feature/query tests, affected build/types and final required gate after cleanup. Update the implemented frontend deployments description and any real shared reference sample changed.

## Scope, failure and validation

Expected: production summary/history presenters and focused tests. May change shared collection styling only for demonstrated reuse; do not alter underlying query/API/status contracts, metadata or deployment service. If current response cannot supply a desired new fact, omit it. Child 374 owns detail; do not redesign it here.

Focused start: `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/deployments/deployments.test.tsx src/features/deployments/queries.test.tsx` after verifying actual filenames. Required type/build, architecture/docs and complete deterministic checks occur for the credible final candidate. No cloud release/reset needed to verify an unchanged read-only UI contract; existing hosted evidence remains separately scoped.

## Acceptance criteria / report

- [ ] confirmed live release is visually primary, distinct next attempt subordinate and duplicates absent;
- [ ] absence, stale observation, queued/reconciling and failure remain truthful;
- [ ] history retains all IDs/roles/statuses, order, loaded count and cursor behavior;
- [ ] no new deployment control, provider request, polling policy or unsupported data;
- [ ] actual desktop/mobile/light/dark and keyboard/long-content review completed;
- [ ] focused/final proof, docs and residue status recorded.

Stop at overview/history. Report current files/reuse, state truth, research applied, before/after observations, tests and limitations, deviations/follow-ups, and debug residues. Full gates are not per-edit experiments.
