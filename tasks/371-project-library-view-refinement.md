# Task 371 — Refine the Populated Project Library

**Status:** Complete — 2026-10-10. **Priority:** P0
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

- [x] one clear collection hierarchy using existing tokens/primitives and real records;
- [x] server order/cursors/loaded count and exact empty-account semantics preserved;
- [x] search/archive/history/partial-error/account-race behaviors remain tested;
- [x] mobile, long names, keyboard and light/dark states are actually inspected;
- [x] no additional provider requests, product controls or duplicate state added;
- [x] docs, focused/final evidence and clean residue audit complete.

Stop at Projects collection. Report implemented files/reuse, rule-owner-proof, research applied, actual tests/visual comparison, failures, deviations, follow-ups and debug residues. Follow debugging.md: focused experiments, no full gate after every edit.


## Implementation and verification record — 2026-10-10

Docs impact: control-panel-frontend.md, design-system.md,
dashboard-view-design.md and testing.md. Existing ProjectsPage/Query/Router and
Table/Field/Input/Button/StatusBadge/content recipes remain authoritative;
PostgreSQL/server DTOs own state, scoped Query owns reads, Router owns filters.
No mutation, API, cursor, ordering, polling, provider or shared-theme change.
Customer identities remain escaped text; continuation stays bounded by server
pages. No private storage or additional provider calls.

Current Carbon table/empty-state guidance was rechecked on 2026-10-10:
coherent toolbar/records/continuation, full identities and hover scanning guide
composition only; no Carbon dependency or optional table controls were added.

Focused diagnosis: the first three-file run passed 38/39; the sole failure was
first-project-routing's stale-empty check observing Search before a fresh read.
Cause: replacing the early loading return exposed the toolbar during that check.
Retained correction: withhold toolbar while awaiting fresh account evidence,
while keeping skeleton/status and the same redirect fence. Unchanged regression
then passed 39/39. No timeout, retry or coverage reduction.

Costly-run checkpoint: affected types/build and Chromium inspect actual emitted
CSS, semantic-table keyboard scrolling, names/dates, empty/failure and theme/reflow;
jsdom cannot prove geometry. Synthetic fixtures only; owned browser and ephemeral
loopback server close in finally, captures stay outside the repository and are
removed after inspection. Full uncached `corepack pnpm check --force` is the required
fresh final acceptance; focused checks cannot certify unaffected owners. It uses
existing local test fixtures and their cleanup, with no cloud deployment/reset.
Final test/visual/cleanup results follow below.


Rendered review: compared actual compiled creation and collection screens at
1440px, 375px and 320px in both themes, with 640px reflow and an additional 800px
keyboard-scroll fixture. The title/action now leads one aligned toolbar/records/
continuation surface; full Unicode names and secondary slugs replace truncation.
First review found lifecycle clipping at 320px. The final single table places
lifecycle beside identity on phones and labelled activity/creation facts below
it; desktop retains four columns. This preserves every fact and one link per
record without hiding Created from small-screen users. Initial skeleton,
retained refresh, failed refresh/cursor, search-empty, active-only empty and
initial read errors were opened and inspected. Design judgment: the collection
has the creation reference's restrained surface and readable hierarchy without
adding a wizard, side column or unsupported controls.

Browser fixture correction: the first capture run expected clear search to remove
`q`, but the established Router callback serializes an empty string. Product
navigation was correct; the new assertion now verifies the existing empty-string
contract. No production filter/history behavior changed. Sandbox loopback denial
was handled by authorized local execution; the first dashboard build succeeded
with a nonfatal out-of-sandbox Wrangler log warning, then subsequent runs directed
owned logs to /tmp. Captures and scratch runners were removed after inspection;
owned listeners/contexts were closed. Required `test:design-system` passed on the
clean candidate, covering normal compiled dashboard/Auth/reference exclusion and
retained Form/iframe/account/navigation behavior as well as the collection.


Final-gate diagnosis: first fresh gate completed 23 owners, zero cached, then
stopped at Platform integration global setup before test discovery (Docker daemon
unavailable, Testcontainers had no working strategy). `docker info` confirmed the
stopped Desktop socket. Started Desktop without resetting data; actual readiness
reported Docker 29.8.1. Focused unchanged real PostgreSQL development-history
integration passed 1/1 and cleaned its fixture. Static check separately found one
browser-fixture chain formatting discrepancy; formatted only that file and
verified a second check was clean. New evidence permits a second fresh complete
gate: working container runtime and clean formatting, same product candidate,
normal uncached owner graph, exact fixture teardown. No coverage/timeouts changed.


Final acceptance: focused collection/query/first-entry regression 40/40 passed;
affected dashboard typecheck/build and normal Auth UI build passed. Required
compiled `test:design-system` passed with 1440/800/375/320/640px light/dark collection
coverage, keyboard scrolling where needed, all facts accessible, twelve loaded
records and single continuation retry. Architecture/docs checks and complete
static checks passed. Fresh `corepack pnpm check --force` passed 32/32 tasks,
zero cached, in 3m10.237s (1,902 passing Vitest tests plus the separate Node/CLI
proofs). Initial Docker preflight failure remains recorded above; it was not waived.

Rule → owner → proof: server ordering/dedup/cursors remain in scoped Query and
ProjectsPage (partial-page and query regression); URL filters/history remain in
Router (search/archive and first-entry regressions); account truth stays with
SessionView/scoped Query (old-account cancellation and stale-empty proof);
responsive facts/link/keyboard semantics remain in the same Table presenters
(compiled matrix and full Unicode/date fallbacks); retries remain existing read
callbacks (retained-refresh and continuation failure tests). The shared theme and
creation reference are unchanged. No feature or proof was retired; the existing
empty-filter callback proof now also exercises the inline clear action, with the
original toolbar clear still using that same Router callback.

Debug residues: removed scratch runners, screenshots/captures and owned /tmp
logs after preserving bounded evidence here; no temporary route, probe, timeout,
retry, bypass or debug configuration remains. Owned browser contexts/listeners
closed in finally. Completed fixture teardown leaves no test container; the
pre-existing shared `vibeeasy-postgres` developer container is untouched.
Docker Desktop is intentionally left running as the shared test prerequisite,
not a customer/provider resource. Final diff/status audit contains only the
intentional collection presenters, focused tests/browser fixture and docs/task
records. No unresolved owned cleanup. No deployment/cloud proof was needed for
this presentation-only task. Successor: Task 372.
