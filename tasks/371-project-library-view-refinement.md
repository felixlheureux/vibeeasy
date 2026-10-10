# Task 371 — Refine the Populated Project Library

**Status:** Queued. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 368, 370. **Successor:** [372](372-working-live-workspace-view-refinement.md).

## Task-size gate / goal

One outcome: a coherent, scannable Projects collection at the creation-flow quality bar. Three milestones within the existing collection composition. This is not new search, dashboard analytics, a card-grid conversion or a data-table framework.

## Required context / starting map

Read root/dashboard AGENTS, design-system, dashboard-view-design collection contract and frontend Query/Router rules. Start at `apps/control-panel/src/features/projects/components/{projects-page,projects-toolbar,projects-table,projects-footer,read-error}.tsx`, `features/projects/queries.ts`, `features/projects/projects.test.tsx`, `features/projects/queries.test.tsx`, `features/projects/first-project-routing.test.tsx`, `routes/_dashboard.index.tsx` and `components/shell/content.tsx`. The source baseline already has real server ordering, count-of-loaded records, duplicate handling and safe empty-account redirect. Preserve these; no reimplementation of 363.

## A–G engineering preflight / locked decisions

A/B: existing ProjectsPage/query/table path and current content recipes own behavior/style. C: query/filter/account races, retained pages and failed continuation remain unchanged; no local list mirror. D: customer names are text, real links use canonical IDs; no private state persistence. E: Carbon table principles guide grouping, not installation of Carbon or unsupported toolbar features. F: no new page size, poll/debounce interval, storage preference or server field. G: Router search -> existing schema/history tests; Query identity -> stale-account tests; table -> native semantics/keyboard/reflow; CSS -> static token variants and actual browser review.

Desired hierarchy: one Your Projects heading and New Project action; a single bounded collection surface containing aligned search/archive/refresh, table and continuation. Name/link primary, slug secondary, Active/Archived explicit and independent from runtime readiness. Keep dates and loaded-count wording truthful. Use hover and focus-within without adding a click handler to the whole row. No icons implying unknown starter type, preview thumbnails, totals, fake stats, favorites, row mutation menus or local sort across partial pages.

## Milestones

### 1 — Compose the collection surface

Use 370's verified gaps, current content/table primitives and compact scalable spacing. Integrate toolbar/table/footer visually without moving query ownership or mounting duplicates. Keep visible field labels and adequate touch targets. Reuse an existing recipe; add a narrow static treatment only if two real production consumers need it. Do not repaint the approved creation view.

**Gate:** existing selection/search/cursor behavior tests pass before styling other states.

### 2 — Make all collection states deliberate

Provide consistent initial skeleton, retained rows plus refresh feedback, search-empty with clear-search action through existing Router callback, active-only empty with include-archived action, and inline read/continuation failure. True zero default still enters creation. Do not treat `undefined`/cached empty/error as no Projects. Mobile prioritizes essential columns while preserving secondary data access; prefer one semantic responsive table, with labelled keyboard scrolling only where necessary. No invisible duplicate tab stops.

**Gate:** filter/no-results/archived/error/back/forward/account-replacement cases preserve original meaning and safe URL behavior.

### 3 — Inspect final views and verify

Inspect actual populated/long-name/many-loaded/empty/error screens at desktop, 375px, 320px reflow and both themes. Compare against the creation reference and document hierarchy improvement, not merely 'new classes'. Run focused collection tests, affected types/builds and required final clean-candidate gate. Update implemented collection description in frontend docs and reference samples only where shared patterns changed.

## Scope / failure / tests

Do not change API/contracts, ordering, cursors, preview/runtime calls, creation transport or completed tasks. If a real unrelated backend bug appears, preserve its evidence and split it. Expected files are collection presenters and behavior tests; API/query files only for demonstrably necessary presentation wiring, not new policy.

Starting focused command: `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/projects/projects.test.tsx src/features/projects/queries.test.tsx` after checking current discovery. Final obligations: affected typecheck/build, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, required `corepack pnpm check`. Reuse `corepack pnpm --filter @vibeeasy/control-panel test:design-system` after normal dashboard/Auth builds and its existing `scripts/project-surfaces-browser.ts` collection fixture. Task 370’s scratch capture command was removed and is not a supported runner; no full cloud run for table layout.

## Acceptance / stop

- [ ] one clear collection hierarchy using existing tokens/primitives and real records;
- [ ] server order/cursors/loaded count and exact empty-account semantics preserved;
- [ ] search/archive/history/partial-error/account-race behaviors remain tested;
- [ ] mobile, long names, keyboard and light/dark states are actually inspected;
- [ ] no additional provider requests, product controls or duplicate state added;
- [ ] docs, focused/final evidence and clean residue audit complete.

Stop at Projects collection. Report implemented files/reuse, rule-owner-proof, research applied, actual tests/visual comparison, failures, deviations, follow-ups and debug residues. Follow debugging.md: focused experiments, no full gate after every edit.
