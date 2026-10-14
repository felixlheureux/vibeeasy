# Task 506 — Remove the dashboard preview and use Live for human review

**Status:** Queued, 2026-10-14. **Priority:** P0. **Parent:** [505](505-hosted-preview-removal-plan.md). **Predecessor:** 452. **Final development acceptance:** [513](513-preview-removal-development-acceptance.md).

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
corepack pnpm --filter @vibeeasy/control-panel test:working-app-ui
~~~

Reuse the backend-backed Project/Live journey for the final integrated proof in 513. HTTP fixtures prove failure presentation only. Rename the compiled UI script if its old name no longer fits, updating its actual command rather than retaining a compatibility alias.

These are current starting selectors, not permission to claim removed/new files exist or empty runs passed. Update commands after moving assertions. Use focused checks during debugging, then affected package checks, architecture checks for changed boundaries and docs:check. Run the required fresh corepack pnpm check on the final clean candidate; inspect actual CI triggers rather than claiming push ran tests. Real provider/host proof is separately owned by 513/434 as stated.

## Documentation impact

Reconcile the specific active docs listed in Required context in the same implementation diff as their owned behavior. Each changed contract has one authoritative document; link elsewhere. Planning is not deployed truth. Delete obsolete feature instructions at the assigned owner and repair incoming links; no legacy archive or backward-compatibility guide.

## Acceptance criteria

- [ ] No dashboard app iframe, preview start/navigation control, capability request or message listener remains in this feature.
- [ ] Working/source/setup and confirmed Live navigation remain useful with truthful no-release/deploying/failed/unknown states.
- [ ] Passive navigation/refetch cannot wake compute, start an app, checkpoint or deploy.
- [ ] Scoped cancellation, private cache teardown and keyboard/mobile rendering are proven.
- [ ] Dead viewer-only helpers/aliases are deleted, focused/fresh deterministic checks pass, and affected docs/handoff copy describe the implemented view.

## Stop condition / non-goals

Stop when this outcome and its named proof are complete. No feature flag, legacy reader, compatibility alias, disabled preview implementation or replacement hosted preview. Retain on-demand local app execution, Chromium, source durability, production health checks and Project isolation. Do not pull future workspace/autosave changes into this task.

## Completion report

Use TEMPLATE.md's exact fields: Implemented; Engineering evidence (authoritative path, invariants/atomicity/concurrency, config ownership, applicable rules/proof, shortcuts avoided); Research (actual official source/pin and consequence); Tests (exact selectors/discovered cases/revision/results); Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations from task; Follow-ups intentionally not done. Also report Debug residues: removed / intentionally retained with reason / unresolved with exact safe next action. Update 505's ownership/assertion ledger and the queue only when evidence supports it.
