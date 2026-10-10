# Task 374 — Refine the Release Detail and Real Step Progress

**Status:** Queued. **Priority:** P0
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

- [ ] release result/role/metadata and six-step progress have a clear hierarchy;
- [ ] all canonical step states and public identity survive, without fabricated percentages/ETA;
- [ ] route, decoding, refresh and privacy invariants remain tested;
- [ ] mobile/zoom/non-color/focus and real light/dark views inspected;
- [ ] no new API/controls/timers or unnecessary shared abstraction;
- [ ] focused/final tests, docs and debugging-residue cleanup recorded.

Stop at detail view. Completion reports exact files, reused owners, real screenshots inspected, negative tests, evidence limitations, deviations and residues.
