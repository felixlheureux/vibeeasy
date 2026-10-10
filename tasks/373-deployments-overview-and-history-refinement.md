# Task 373 — Refine Current Release and Deployment History

**Status:** Complete 2026-10-10 — local presentation and acceptance. **Priority:** P0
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

- [x] confirmed live release is visually primary, distinct next attempt subordinate and duplicates absent;
- [x] absence, stale observation, queued/reconciling and failure remain truthful;
- [x] history retains all IDs/roles/statuses, order, loaded count and cursor behavior;
- [x] no new deployment control, provider request, polling policy or unsupported data;
- [x] actual desktop/mobile/light/dark and keyboard/long-content review completed;
- [x] focused/final proof, docs and residue status recorded.

Stop at overview/history. Report current files/reuse, state truth, research applied, before/after observations, tests and limitations, deviations/follow-ups, and debug residues. Full gates are not per-edit experiments.


## Implementation / validation record — 2026-10-10

Authoritative path: existing scoped productionQuery and deploymentsQuery through
validated read-only API; PostgreSQL/DeploymentService retain release truth.
Presentation-only changes reuse SectionHeader, panelVariants, Table, StatusBadge,
ReleaseLink, DeploymentDate and ReadError. No new state owner, provider effect,
mutation, polling/timeout/page-size change or shared primitive recipe. Existing
first-seen server order, later duplicate metadata, unknown outcomes, cursor retry,
cancellation and account/Project teardown remain authoritative. All returned
content stays validated public data; no raw errors/provider IDs/logs appear.

Research: checked the current official Carbon data-table guidelines (updated
2026-09-30), applying title/toolbar/records/continuation anatomy and room for real
records only; no optional sorting/bulk/pagination features. Existing installed
React/Query/Router/Table APIs are reused without dependency changes or new
external guarantees. Source: https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines

Baseline: actual existing compiled dashboard/CSP inspected at 1440 and 375px in
light/dark with synthetic releases. Generic Production/Current production stack
obscured the destination and gave attempts similar weight; three phone columns
split IDs across three lines. Rebuilt same-state screens show Live now and the
confirmed public address, quieter desktop attempt area with no empty column,
mobile stacking and a single unified history. Phones retain full ID links and
label dates below status in the same native table. Plain-language mapping:
Production -> Live now, Desired release -> Next attempt, Latest release -> Latest
attempt; history role labels and domain status labels remain unchanged.

Focused component/query proof passed 34/34 including six new cases: same-current,
same-attempt and latest-only success deduplication/no-unconfirmed-link; independent
production/history stale refresh and safe read recovery; initial pending then
unavailable separate from empty history. Existing cursor/order, cross-account/
Project, URL rejection, six-step detail and polling proofs remain retained.

Owned loopback baseline initially failed with sandbox EPERM before startup;
approved host execution succeeded. Dashboard build succeeded with a nonfatal
sandbox denial for Wrangler's user log directory and existing bundler warnings.
First affected typecheck encountered only the temporary screenshot runner's
HttpServer union closeAllConnections typing; corrected its feature guard and
remove the runner before final typecheck. No product or test bound adjusted.

Browser checkpoint: question is whether actual compiled/CSP presentation preserves
release truth, cursor/read recovery, reflow and existing Project creation/frame
surfaces. New evidence: focused tests and inspected rebuilt same-state desktop/
phone screens. Expanded existing Project-surfaces proof, with ephemeral local
server and owned Chromium/synthetic captures; no cloud/release/reset/database
write. Cheaper DOM tests cannot prove CSS, actual viewport and keyboard behavior.
Server/browser/captures settle in finally and are removed before final acceptance.


Compiled Project-surfaces proof passed at 1440/800/375/320/640px, light/dark,
under the actual dashboard CSP, including existing collection, Working/Live,
setup, detail and creation regressions. Inspected before/after screenshots and
representative running/failed/reconciling, stale production, continuation error,
empty and initial-error captures. Existing creation-browser proof also passed
its 1440/375/320/720x450 light/dark matrix; inspected actual desktop/phone starter
screens beside release overview. Reuse is intentional: purpose-led headings,
restrained surfaces, differentiated primary result and supporting content, with
one meaningful main action where data permits. Creation is unchanged. Full public
IDs and exceptionally long Unicode Project names reflow; no hover-only disclosure.
Keyboard table focus, Enter cursor recovery, full release links and unchanged
six-step navigation passed. Synthetic HTTP fixtures prove browser presentation,
not backend/cloud publication, physical recovery or provider outcomes.

Clean-candidate gate checkpoint: question is whether the final UI/test/docs
candidate satisfies the complete normal deterministic repository graph. New
evidence is focused 34/34 and compiled/CSP/browser acceptance with inspected
screens; no speculative product correction remains. Smaller feature checks
cannot certify all required repository owners. Run affected typecheck, cleaned
focused regression, then `corepack pnpm check --force` once. Scope: normal
32-task deterministic graph, existing local PostgreSQL/workerd/CLI fixtures and
builds; no cloud deployment/reset/native-image build. Exact fixture teardown stays
with existing owners. Temporary runner and synthetic /tmp captures removed;
owned browsers and ephemeral servers closed in finally. Final-gate log stays in
/tmp only until bounded results are recorded, then is removed.


## Final acceptance and cleanup

Clean focused deployment/query tests passed **34/34**; dashboard typecheck/build,
changed-owner Biome, architecture and docs passed. Fresh
`corepack pnpm check --force` passed **32/32 tasks, zero cached**, in
**3m9.591s**, with **1,914 passing Vitest tests** (dashboard 254/254), plus
separate Node/CLI checks. No full-gate failure, timeout adjustment, test-policy
change or coverage waiver. Existing nonfatal Rollup/chunk-size and local binding
warnings remain unchanged. One formatter needed a second pass to settle its
chained-call formatting before the fresh gate; product behavior was unaffected.

Retained / migrated / retired: all scoped API parsing, release status, adaptive
polling, account/Project fencing, cursor/order/deduplication, current-only safe
links and detail/back/forward proofs retained. Visible summary headings intentionally
migrate to the mapping above; existing desired/latest semantics remain. Phone
date presentation moves into the status cell while desktop retains three columns;
one table/link per release. No feature/proof retirement or new controls.

Docs impact: updated implemented frontend, dashboard-view composition, design
reuse, docs index and browser-testing descriptions; task, parent and current queue
record completion. No architecture/configuration/public-contract/provider change.
No hosted/cloud suite or deployment executed: unchanged read-only API/provider
boundaries are outside this presentation task, not claimed passes. Task 374 owns
the remaining six-step detail refinement; no unrelated follow-up was started.

Debug residues: removed owned temporary screenshot runner, all synthetic
`/tmp/task-373-*.png` captures and the full-gate log after preserving bounded
results here. Owned Chromium contexts and ephemeral loopback servers closed in
finally. Full-gate Docker audit lists only pre-existing shared
`vibeeasy-postgres`, left untouched. Normal ignored build outputs, tooling caches
and standard tool logs remain tooling-owned. Tracked/untracked diff contains
only intentional product/test/docs changes; no debug probe, bypass, operational
setting, unresolved resource or customer/private artifact. Successor: **374**.
