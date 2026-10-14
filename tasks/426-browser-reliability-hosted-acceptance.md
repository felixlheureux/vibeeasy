# Task 426 — Accept the Integrated Browser Reliability Fixes

**Status:** Superseded — 2026-10-12; **not executable**. The human approved [428 — container browser verification](428-container-browser-verification-plan.md), retaining dashboard preview and retiring the MCP browser family. **Next executable:** [429](429-container-playwright-tooling.md).

**Historical scope below:** retained for traceability, not a current implementation or acceptance requirement. This task is not completed or passed. Preserve completed 422–423 records; the new integrated acceptance is [434](434-container-browser-hosted-acceptance.md). Do not start further remote-browser feature work from this specification.
**Type:** Acceptance/audit. Certify implemented fixes through the existing development workflow; this is not exploratory infrastructure research or broad implementation authorization.

## Task-size / engineering-quality gate

One integrated verdict using the existing Browser Run product-loop fixture, matching deployed revision and owned-resource cleanup. Two acceptance milestones; new independent defects route to small follow-up tasks. Preserve source-integrity 416's acceptance and all prior completed browser evidence.

**A/B — real path:** actual authorized REST/MCP → BrowserService/private ensure → ProjectCoordinator/Browser Run → canonical signed preview proxy → generated application → observer/inspect/error output. Reuse `tests/cloud/browser-loop.cloud.test.ts`, `tests/cloud/browser.ts`, `tests/cloud/workspace-readiness.cloud.test.ts`, current World/ownership receipts, preflight and deployment commands.

**C — state/retry:** prove actual page state across open/reconnect, observer history across navigation, and exact generation/quota cleanup. Unknown provider effects require inspection; never restart a whole journey merely because a response was lost. Local unit/DO tests own deterministic injected races; hosted evidence owns actual provider connection/listener behavior.

**D — trust/safety:** use a disposable fixture-owned Project with synthetic source/data; never wake, edit, checkpoint, release, reset or delete an existing customer/incident Project. Signed paths/cookies/provider IDs/DOM/console payloads stay out of public evidence and telemetry. Track exact resources before execution and capture safe failure evidence before cleanup.

**E/F — provider/config:** use exact implementation pins and matching development Platform/preview dependencies; no SDK upgrade, production rollout, new infrastructure, timeout/retention change, broad cloud outage or paid service setup. Existing explicit preflight must fail clearly if prerequisites are missing. Cloud availability is not a deterministic-gate dependency.

**G — owner → proof:** BrowserService → retained form/SPA state with non-navigating reuse; observer → initial page/network diagnostics and correct document/history attribution; contracts/REST/MCP model text → truthful safe results and error stages. Workspace-ready/HTTP-available/browser-open are separate levels; DOMContentLoaded/open is not arbitrary feature correctness. No dashboard visual redesign or generic benchmarking.

## Goal / why now

Close the browser reliability sequence only after the concrete reuse and observation changes work on the actual supported provider, with honest limits and exact cleanup. This gate verifies known changes; it does not search broadly for alternative storage/runtime designs.

## Required context / starting map

Read `AGENTS.md`, [documentation contract](../docs/README.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [external research](../docs/external-dependency-research.md), [resource naming](../docs/resource-naming.md), [template](TEMPLATE.md), 422–425 completion reports and 416's accepted baseline. Inspect existing cloud selectors/preflight/deployment/resource ownership before running anything.

Reuse prior unchanged browser-loop assertions: authorized cold open without separate ensure, same-origin restrictions, bounded inspect/screenshot, real interaction, event gaps/truncation and cleanup. Do not replace these with a new test framework or one HTTP-200 assertion.

## Locked scope / acceptance playbook

### Milestone 1 — finalize a focused deterministic acceptance fixture

Extend the existing fixture minimally with synthetic startup diagnostics, persistent in-page state and two document visits. Inspect the unchanged candidate's deterministic results; run the focused selectors needed to certify the final fixture and the required fresh repository gate. Keep injected provider failures clearly labeled as contract/service evidence.

The hosted journey must prove:
1. Cold open captures an inline startup error plus early network/HTTP diagnostics before initial navigation completes; subsequent inspection receives them.
2. Set visible in-page state, repeat open and inspect: same healthy page/state, no extra navigation/duplicate observer. Exercise definitive stale page/expired-access repair through fixture-owned state with the supported private fixture seam; no public debug endpoint or arbitrary sleep until expiry.
3. Navigate to a clean synthetic document: retained errors are distinguishable from current observations; continuation and a real observation gap remain truthful. An empty event batch is not a claim all features work.
4. Real inspect/interact/screenshot and close still work through public transports; unauthorized/cross-origin attempts remain blocked. Stage output/privacy uses 425's deterministic failure matrix plus any naturally observed correlated failure, not deliberate provider outage.

If a condition cannot be induced safely with existing supported seams, report the precise missing provider proof rather than fabricate it or mutate customer Projects. Split any required independent fixture capability before expanding scope.

### Milestone 2 — matching development execution and verdict

Before the expensive run record the question, candidate/serving revision, why local proof is insufficient, selected file/scenarios, expected owned resources and cleanup. Follow the current documented development preflight/deployment workflow to publish the coherent 422–425 candidate if needed; no unrelated build/deploy churn. Verify actual serving versions, run the selected existing Browser Run journey and preserve first failure before teardown.

## Verification ladder

Start from the current root `corepack pnpm test:cloud tests/cloud/browser-loop.cloud.test.ts` selector after confirming script support; use the existing workspace-readiness selector only for a materially changed readiness assertion. Fresh `corepack pnpm check` is required on the clean final candidate. Local/hosted outcomes and selected counts must be explicit; zero-match, skipped or missing credentials is not a pass.

A failure returns to the smallest causal boundary. After two expensive attempts without new evidence, reassess under the debugging policy; do not repeat the full cloud loop as a diagnostic guess. Route new independent defects to narrow tasks, preserve the first evidence, verify the fix, then rerun only the required affected acceptance. Do not reopen completed 416 or 383–385.

## Documentation impact

Record actual revisions, focused/deterministic/hosted results, safe failure matrix and cleanup in this task; update the [queue](README.md) with the real verdict. Reconcile implemented browser guarantees in architecture/agent-interface docs if needed. Do not claim historical Pew Pew/Spyro failures have been explained without matching evidence, or that application feature correctness follows from open success.

## Acceptance criteria

- [ ] Matching hosted candidate proves non-resetting healthy reuse and bounded definitive page/access repair.
- [ ] Real first-navigation events survive observer handoff; current-document/history/gap interpretation agrees with 424's contract.
- [ ] Existing origin/auth, interaction, bounded output, screenshot and exact quota/session cleanup assertions remain green.
- [ ] Failure phases/redaction/retry matrix is proved at the stated boundary; provider facts and historical unknowns are not exaggerated.
- [ ] Required fresh deterministic and selected hosted results pass, owned resources/debug residue are reconciled, and the current queue advances only on the accepted verdict.

## Stop condition / completion report

Stop at the integrated verdict. No storage experiment, source journal, new S3/R2 mount, browser pool, log store, dashboard rework or broad performance project. Use [template completion fields](TEMPLATE.md#completion-report), with exact serving/candidate versions, real versus injected observations, failed/unexecuted attempts, cleanup receipts, docs/deviations and `Debug residues: removed / intentionally retained (reason) / unresolved (safe next action)`. Missing hosted evidence remains pending; task authoring does not waive it.
