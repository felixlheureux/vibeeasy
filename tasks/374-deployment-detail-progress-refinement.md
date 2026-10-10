# Task 374 — Refine the Release Detail and Real Step Progress

**Status:** Complete 2026-10-10. **Priority:** P0
**Parent:** [369](369-dashboard-view-quality-plan.md). **Depends on:** 370, 373. **Successor:** [375](375-database-capability-view-refinement.md).

## Task-size gate / goal

One outcome: a release detail page that clearly explains its actual result and six observed steps. Three tightly coupled milestones in the existing detail presenter. No progress estimator, activity stream, live logs or new release controls.

## Context and current owners

Read dashboard-view-design release-detail target, frontend deployment rules and debugging.md. Inspect `apps/control-panel/src/features/deployments/components/deployment-detail.tsx`, `deployment-date.tsx`, `features/deployments/status.ts`, `api.ts`, `queries.ts`, detail route and `deployments.test.tsx`. `deploymentStepKeys` in `@vibeeasy/contracts` owns the six-step order; API parsing validates completeness/identity. Reuse those facts rather than a parallel frontend step model.

## Engineering preflight and locked choices

A/B: current detail query/decoder and status mapping supply all data; existing content/Header/Badge provide presentation. C: refresh and transitions keep selected release and focus; terminal/failed-read polling policy stays unchanged. D: render only safe public metadata, not provider errors/source/logs. E: an observed sequence is not an estimated duration or percent; WAI tab/navigation semantics do not apply to a static progress list. F: no timer, ETA, count default or animation policy added. G: canonical steps -> existing parser/status tests; real state changes -> focused fixtures; layout/focus -> actual browser.

The top contains Back to history, one release heading, status/role and short safe outcome explanation. Group identity/created/available timestamps as labelled facts rather than repeated paragraphs. A vertical ordered timeline may visually connect all six steps with icons plus text. Completed, active, pending, skipped, failed and cancelled remain distinct; reconciling/unknown cannot become success. Keep full public identity available. A secondary fact column is optional only when useful data exists; no empty filler.

## Milestone 1 — Header and outcome hierarchy

Apply 373's consistent release vocabulary to detail. Preserve the exact selected Project/release link and refresh action. Show current/desired role separately from execution status. Keep safe failure guidance visible near the outcome; do not hide it in a tooltip or expose raw upstream error detail. Metadata uses semantic labels/description list where appropriate.

**Gate:** deep links, history return, forbidden/malformed resource, initial load/error and stale refresh preserve existing behavior.

## Milestone 2 — Semantic step presentation

Render the actual canonical list in its fixed order using the current status mapper. Use a narrow noninteractive visual connector and decorative state icon with visible label/meaning. Any motion is restricted to truly active states and honors reduced motion. No auto-scroll/focus jump on polling. Preserve visible known start/finish information; absent timestamps remain absent. A duration may be shown only if already authoritatively supplied or as a correctly labelled deterministic difference of known timestamps; no ticking interval or invented ETA. Prefer omission over a new calculation feature.

**Gate:** mixed failed/skipped/pending steps and cancelled release fixtures do not collapse into Done/Not done; malformed/missing steps retain fail-closed parsing rather than a green incomplete list.

## Milestone 3 — Rendered proof and docs

Inspect all-terminal, active, reconciling, failed and long-content detail at desktop/mobile/light/dark. Confirm status changes are readable without color and background updates don't displace keyboard focus. Run selected detail/decoder/query tests; required affected types/build and final deterministic gate on the cleaned candidate. Update exact implemented detail description, not historical task evidence.

## Scope and verification

Expected: detail presenter and focused tests; local feature helper only if actual repeated metadata semantics justify it. Do not change service, schema, status definitions, polling, cancellation, routing or source. Use current `corepack pnpm --filter @vibeeasy/control-panel exec vitest run src/features/deployments/deployments.test.tsx` and actual query/decoder files where changed. No full cloud workflow as a visual inner loop.

## Acceptance / stop / report

- [x] release result/role/metadata and six-step progress have a clear hierarchy;
- [x] all canonical step states and public identity survive, without fabricated percentages/ETA;
- [x] route, decoding, refresh and privacy invariants remain tested;
- [x] mobile/zoom/non-color/focus and real light/dark views inspected;
- [x] no new API/controls/timers or unnecessary shared abstraction;
- [x] focused/final tests, docs and debugging-residue cleanup recorded.

Stop at detail view. Completion reports exact files, reused owners, real screenshots inspected, negative tests, evidence limitations, deviations and residues.

## Implementation and validation evidence — 2026-10-10

Authoritative path: existing detail route -> account-scoped deploymentQuery ->
readDeployment/shared strict schema and requested identity/complete step checks.
PostgreSQL/DeploymentService retain business truth. This change only presents
validated public observations; it introduces no write, provider call, retry,
polling/timing policy, source transition or concurrency model. Existing Query
cancellation/account fencing and unknown-outcome semantics remain authoritative.
Source/log/provider data never enter this view. Six bounded canonical steps and
public metadata remain the only detail content.

Changed owners: deployment-detail.tsx, deployment component regression tests,
the existing Project-surfaces compiled-browser fixture and the real-local smoke's
heading assertion. Reused SectionHeader/panelVariants, StatusBadge, DeploymentDate,
releaseStates/stepStates/stepLabels and deploymentStepKeys. Local typed outcome
copy/decorative Lucide icons add no shared abstraction or alternate status model.
Release detail/Refresh release replace the corresponding deployment wording;
Current production becomes Live only when the existing current flag is true.
Desired role remains separate from execution status. Known release/step timestamps
use description lists; absent values remain absent. Static connected steps keep
heading/status adjacent and retain all six observed states. Cancelled remains a
release state, since the canonical step contract has no cancelled state. Safe
guidance avoids declaring a reconciling error failed. Retained refresh failures
explicitly disclose stale results; compact badge changes announce politely
without making the whole step list live or moving focus.

Baseline checkpoint: question was whether actual compiled/CSP layout needed
hierarchy changes. Existing dashboard assets, loopback Vite and owned Chromium
produced inspected 1440px light/375px dark baseline screens: full-width divided
rows separated labels/statuses and metadata had no outcome explanation. Synthetic
public fixtures only; no hosted release, provider mutation or database write.
Sandbox denied the loopback listener (EPERM); approved host execution succeeded.
Existing fixture teardown closed the owned browser/server.

Focused component/query proof passed 47/47: all eight release outcomes, six
distinct step states, safe reconciliation guidance, known/absent timestamps,
pending/403/404, missing/duplicate/cross-resource/private-field rejection,
retained read failure and explicit recovery with focus. Existing deep-link,
history Back/Forward, account/Project isolation, cursor and polling proof retained.
No tests or functionality retired; only heading/refresh/role wording migrated.

Browser checkpoint: question is whether compiled layout preserves non-color
meaning, responsive geometry and focus during status changes. Cheaper DOM tests
cannot prove actual CSS/viewport behavior. Existing Project-surfaces matrix passed
1440/800/375/320/640px light/dark with active/reconciling/failed/cancelled/terminal
fixtures and forced colors/reduced motion; inspected representative desktop and
phone captures plus the unchanged creation reference. Full IDs wrap, known facts
stack on phones, connectors remain quiet and all steps/statuses stay readable.
Synthetic screenshots captured rapid badge transitions; final capture disables
finite screenshot animations to inspect settled colors using Playwright's existing
API, without changing product motion or adding waits. Final candidate shortens
success copy and strengthens per-row browser state assertions. Fresh compiled
proof is required for those final changes before cleanup/acceptance.

Docs impact: implemented frontend, dashboard-view composition, design-system
reuse, docs index and browser-testing descriptions updated in this change.
Research: existing installed React/Query/Router/Lucide and browser APIs reused;
no new external/provider mechanism or guarantee. No provider/cloud suite or
deployment is required by this presentation task, and none is claimed.

Final gate checkpoint: after final browser proof and removal of the temporary
runner/captures/logs, run affected typecheck, cleaned focused regression and
corepack pnpm check --force. Smaller checks cannot certify the complete repository
graph. The standard deterministic PostgreSQL/workerd/CLI fixture owners retain
their exact teardown. No cloud reset, image build or deployment is authorized or
needed here. Record final results and owned-resource audit below before closure.


## Final acceptance and cleanup

Final rebuilt Project-surfaces browser proof passed all five widths in light/dark,
including the strengthened skipped/active/failure row assertions and retained
history-link focus. Inspected settled-color 1440/375/320px captures of running,
reconciling, failed, cancelled and succeeded outcomes; compared desktop/phone
creation reference screens. Full public identity, timestamp wrapping, static
connectors and text/glyph meanings remain clear without color. No motion policy,
operational bound, trust contract or provider behavior changed. The reviewed
candidate is based on `0582d9fae5da5b4f46e0739ebc4fcf626d967dad` plus this task's
intentional diff, compiled through the normal dashboard build and actual asset CSP.

Clean focused deployment/query tests passed **47/47**; affected dashboard
**typecheck/build**, changed-owner Biome and documentation checks passed. Fresh
`corepack pnpm check --force` passed **32/32 tasks, zero cached**, in
**3m7.716s**, with **1,927 passing Vitest tests** (dashboard **267/267**), plus
normal Node/CLI checks. No gate failure, timeout change, coverage waiver or
speculative runtime correction. Existing nonfatal bundler/chunk/local-binding
warnings remain; the initial sandboxed build also reported the usual denied
Wrangler user-log write while its build succeeded. Final full gate ran with
normal host permissions.

Retained: strict resource/step decoder, authorization/identity fencing, adaptive
polling/terminal/error stop, deep links/Back/Forward, timestamps, safe errors and
read refresh. Migrated: Release detail/Refresh release and current-role Live
wording; real-local smoke's existing detail heading assertion follows the new
copy. Retired: none. New no-Live-inference, missing-step, mixed-state, stale-read,
pending/denied/missing and keyboard-focus proofs add coverage of real invariants.
No deployment, cloud suite or real-local backend smoke executed for this scoped
presentation change; synthetic HTTP/browser evidence does not certify provider
publication or physical recovery. Existing backend acceptance owners remain
separate. No unrelated follow-up task was started.

Docs impact: updated docs/control-panel-frontend.md, docs/dashboard-view-design.md,
docs/design-system.md, docs/testing.md and docs/README.md to describe implemented
composition/reuse/proof; task, parent and queue record completion.

Debug residues: removed the owned temporary task-374-review.ts runner, all
`/tmp/task-374-*.png` synthetic captures and temporary build/full-gate logs after
preserving bounded results here. Chromium and ephemeral Vite listeners closed in
finally. Final Docker inventory contains only pre-existing shared
`vibeeasy-postgres`, left untouched. Standard ignored build outputs/tooling caches
and logs remain tooling-owned. Tracked/untracked diff contains only intentional
product/test/docs changes; no debug probe, bypass, secret, unresolved resource or
scratch file. Successor: **375**; parent 369 remains open.
