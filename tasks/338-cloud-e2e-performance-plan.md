# Task 338 — Cloud E2E Performance Without Coverage Loss

**Type:** Parent Plan / Cloud Harness + Acceptance — execute children, never this file as one implementation.
**Status:** Queued immediately after [434](434-container-browser-hosted-acceptance.md), by human direction on 2026-10-13. Execute 339–345 after 434. The local/deterministic track 324–337 follows 504 and precedes 434; its acceptance is separate.
**Priority:** P0 within the separate cloud-performance workstream; preserve current queue admission.
**Queue prerequisite:** 434 completed under its actual acceptance contract and recorded human deferrals; follow [the current execution order](README.md), preserving admitted operations and cleanup. Guidance is handled earlier by 502; the obsolete receipt-gate proposal is removed. The earlier diagnostic 448 and local 337 evidence stays intact; neither replaces this track's real-cloud baseline or acceptance.
**Related parent:** [323 — Test Performance Without Coverage Loss](323-test-performance-without-coverage-loss-plan.md).
**Original authoring baseline:** `5d64fb4682af1df18db0802ff949a814a8e20964` (historical). **Current-source review:** `6a4284c8aa132d65a64b0e19be8fd97eedf73ba1`, 2026-10-13 Toronto. Task 339 must inventory the actual candidate after 434; this review ran no tests or benchmarks.

## Outcome and scope authority

Improve real-cloud E2E feedback without removing tests, assertions, parameter variants, independent identities, cold-state transitions or reliability repetitions. The approved work is cloud-harness efficiency and correctness: observed application readiness, owned browser-process reuse with fresh contexts, reuse of existing PostgreSQL fixture ownership, bounded diagnostic lifetime, truthful focused selection and separate hosted acceptance.

Tasks 323–337 primarily own deterministic/local validation. They intentionally keep hosted tests separate and uncached; they are not evidence of hosted performance or coverage. This new cloud parent is independently assigned, so unavailable cloud prerequisites do not block useful local improvements. Preserve any in-flight scope. Do not retroactively expand Task 337 or reopen historical acceptance, Task 310, Tasks 193/206, or their failed/waived evidence. Closing the local track does not close this cloud track.

This planning request does not run cloud tests, deploy Platform/Auth, reset shared data, activate CI, publish retained templates or approve optional Accounts. Future explicit hosted executions must use the existing Doppler `test` launcher, verified target, destructive-test opt-in and exact receipt-owned fixture cleanup. A Live application hosted in development/test is not authorization to operate production infrastructure.

## Ordered children and technical prerequisites

| Task | Single outcome | Technical prerequisite |
| --- | --- | --- |
| [339](339-cloud-e2e-baseline-and-proof-inventory.md) | Complete cloud scenario/repetition/ownership inventory and comparable phase evidence | Current source and existing preflight; reuse 324's machine inventory where applicable |
| [340](340-cloud-preview-readiness-without-networkidle.md) | Replace network-idle gating with observed rendered readiness without weakening preview/HMR proof | 339 |
| [341](341-cloud-oauth-fixture-ownership.md) | Use existing world-owned PostgreSQL fixture and register every OAuth identity before side effects | 339 |
| [342](342-cloud-browser-process-ownership.md) | One lazily owned Chromium process per compatible world, isolated contexts and exact teardown | 340, 341 |
| [343](343-cloud-diagnostic-cancellation-and-settlement.md) | End diagnostic timers and work before their dependencies are torn down | 339; implement after 342 if both touch world disposal |
| [344](344-cloud-focused-selection-and-complete-suite.md) | Existing focused file/title selection is tested, explicit and never a smaller full suite | 339; refresh helper ownership from 340–343 |
| [345](345-cloud-e2e-performance-and-coverage-acceptance.md) | Real hosted coverage-preservation and performance acceptance | 339–344 resolved |

Numbered order is the default execution/review order, not permission to concurrently edit `fixtures.ts` or `browser.ts`. No new generic browser pool, fixture framework, reporter platform, scheduler or coverage service. A candidate may remain unchanged when a safe optimization cannot be demonstrated; unresolved required evidence remains blocked, not passed.

## Current-source review and exact owners

All seven children retain one useful outcome. Keep the task boundaries; this source review establishes candidates, not measured savings or equivalence. Re-read current owners after 434 and preserve changes from 442–448.

| Task | Source observation and execution consequence |
| --- | --- |
| 339 | The selector currently matches 26 cloud files, not the original 15. Include the newer App authentication/recovery, Basic/Website/Game, checkpoint download, Project creation, source-integrity, private-preview and container-verification families. Discover runtime cases/parameters rather than equating file count with coverage. |
| 340 | `PreviewBrowser.open()` still waits for network idle before its marker. Its direct consumers are golden, preview-hmr, development-db-recovery and development-process-lifecycle. Dashboard iframe/native verification use other paths; helper-only evidence cannot certify them. Preserve HTTP 200, rendered marker, HMR URL/global sentinel and diagnostics. |
| 341 | Among 30 source-visible OAuth-create call sites in cloud files, only golden and cold-ensure still use the two-argument form. The borrowed PostgreSQL/early-email API is already present. Migrate those gaps; retain all correctly owned callers and distinct foreign identities. No database-container saving is established. |
| 342 | OAuth still owns a local Chromium launch; PreviewBrowser owns another. Some journeys close/reopen PreviewBrowser during a world; others use manual or release-specific cleanup. Audit every close owner before sharing. Container Playwright/Chromium is a separate product process and must remain independent. |
| 343 | Outer 4-second and inner 3-second Promise.race timers still do not cancel or join lower work. The default teardown now includes DashboardPreview; release-specific cleanup deliberately keeps MCP alive for reconciliation. Preserve those dependencies and durable receipts; fix the collector's stale flat status/log field assumptions at the same read boundary. |
| 344 | Both launcher branches still forward argv through preflight to the full glob. Cloud config remains serial, with 20/7-minute defaults and case overrides. Verify exact installed no-match/title behavior; no runner execution was performed during review. Retain the dynamic selector and newer families. |
| 345 | Accept the actual post-434 suite, native verification, explicit human preview startup and diagnostic fidelity. Do not restore Browser Run, full-size preview or retired account-management routes. Complete hosted evidence remains separate from 337/434/448 and their historical waivers. |

The original 15 cloud files still exist, but names do not freeze their behavior: `browser-loop.cloud.test.ts` now tests finite native execution, interaction/HMR/failure/recovery, image delivery and retired-tool absence. The 11 additional files are:

```text
agent-project-creation.cloud.test.ts
app-authentication.cloud.test.ts
app-checkpoint-recovery.cloud.test.ts
basic-template.cloud.test.ts
checkpoint-download.cloud.test.ts
container-verification.cloud.test.ts
dashboard-project-creation.cloud.test.ts
game-template.cloud.test.ts
preview-private-boundary.cloud.test.ts
source-integrity.cloud.test.ts
website-template.cloud.test.ts
```

All paths above are under `tests/cloud/`; the count is a dated observation, never a maximum. Preserve three fresh cold-ensure Projects × three physical resets, golden's two explicit fixture destructions, development DB recovery's three replacements, both process-lifecycle journeys, and every current parameterized template/source-integrity variant. Explicit fixture destruction does not authorize automatic loss of uncovered Working source during ordinary recovery.

## Coverage and product boundaries locked for every child

Use parent 323's old-file/title/variant/assertion/path → retained-owner ledger. For cloud proof also record fresh identities/Projects, initial cold/warm state, mutation sequence, repeat count, deployed boundary, authoritative observation and cleanup. Local mocks or numeric coverage cannot replace hosted OAuth, native scheduling, preview, release or recovery evidence.

Keep real signup, DCR, unauthenticated MCP challenge, SDK-managed PKCE, native Enter-key sign-in, consent scope/client content, secure HttpOnly consent binding, callback state/issuer validation, token exchange and authenticated MCP continuation wherever currently exercised. No access-token shortcut, imported storageState, cached application credentials, shared test account or public-route bypass to speed up setup.

Browser contexts remain isolated across Auth, preview/generated application, dashboard and independent worlds. Never copy Auth cookies or headers into a generated app. Distinguish the test runner's local Playwright browser from Chromium inside Project compute, exercised through finite `workspace.exec` and `workspace.read_image`. Browser Run and MCP `browser.*` are retired: preserve their absence, not their former sessions/cursors/quotas.

Keep the full cloud command uncached and serial, preserve all unique scenarios and repetitions, fail preflight when prerequisites are absent, and retain nonzero assertion/cleanup outcomes. No `.skip`, `passWithNoTests`, test retry, increased timeout, broad parallel teardown, global browser pool, persistent Project reuse, prewarmed cold test or smaller default selector. Focused commands are explicitly partial and still run whole selected test bodies/loops.

Real source+D1 recovery, live candidate health/activation, old release continuity, cross-Project trust, DB-free versus DB-backed behavior, layered readiness and HMR without page reload remain independent proof obligations. Shared setup does not establish equivalent behavior. Preserve human-click startup only on an active workspace, refusal without waking cold/replaced compute, preparation without implicit dev-server start, native App authentication/D1 and private iframe/HMR behavior. Capability navigation helpers are not proof of the human Start preview flow.

## Research and measurement discipline

Read `AGENTS.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, active testing/configuration/cloud-target guidance, then actual source/pins before coding. Official references reviewed for task authoring on 2026-10-08: [Playwright navigation](https://playwright.dev/docs/api/class-page#page-goto), [isolated browser contexts](https://playwright.dev/docs/api/class-browser#browser-new-context), [Node AbortController](https://nodejs.org/api/globals.html#class-abortcontroller), [Vitest CLI](https://vitest.dev/guide/cli). Public Node documentation may describe a newer major than the repository's Node 24; installed APIs/types are mandatory evidence. Task-specific pinned API questions remain in the children. The 2026-10-13 review rechecked the Playwright navigation/context and Vitest CLI references: rendered assertions remain the readiness evidence, separate contexts isolate cookies/cache, and no-tests success must not be enabled. The lockfile currently resolves Playwright 1.63.0, Vitest 4.1.11 and MCP client 2.0.0; package.json requires Node 24.x. This is source/documentation evidence, not installed-runner or transport-cancellation proof.

Capture harness Git SHA, deployed Auth/Platform/preview/dispatch releases and relevant template/runtime identity, target configuration without secrets, machine/browser/toolchain, actual sample count and provider conditions. Compare the same scenario/repeat sequence against unchanged deployments when possible. A harness checkout SHA alone does not identify the deployed product. No test cache, fixture prewarming or reduced work may be counted as equivalent hosted speedup.

Break elapsed time into preflight, admission/signup/consent, browser launch/context creation, Project/compute setup, actions, checkpoint/release/recovery, diagnostics and cleanup. Use existing safe receipts/observations and bounded local instrumentation, not a new production telemetry feature. Keep all failed attempts and primary evidence. Take repeated targeted samples only within existing authorized fixture/cost limits; do not mandate three complete expensive cloud runs per child. Report limited samples honestly and no invented percentage/SLA.

## Integration and completion

Task 345 owns complete hosted validation; each implementation child owns cheap deterministic harness tests and its named focused real-cloud confirmation. A local/fixture pass may be committed for review but is not full completion of a required hosted acceptance check. Missing credentials, target mismatch, unavailable hosted runtime or an unrelated product blocker must be explicit.

Discover additional leaks/duplicates → preserve evidence and create the smallest separate task, not extra milestones in these children. No unrelated correction to active product docs that conflict with old prose; record the discrepancy at its owner. Current code wins over stale example paths without dropping the invariant.

Parent closes only after the preservation ledger, full no-filter cloud run, exact cleanup evidence and comparable performance results are reviewed. Then return to the current queue; no new deferred work is automatically admitted. The local track and earlier product acceptances retain their own status.

## Parent completion report

```text
Baseline/final harness and deployed revisions:
Children implemented, blocked or deliberately retained:
All cloud cases, loops, identities and repetitions reconciled:
Preview/Auth/process/diagnostic invariants retained:
Focused local versus real-hosted evidence:
Full uncached cloud run and fixture cleanup receipts:
Comparable phase timings, sample counts and failures:
Unverified provider conditions and remaining narrow follow-ups:
```

## Authentication scope reconciliation — 2026-10-08

Tasks 347–350 remove signed first-user/status/reset and dashboard credential management with their feature. Map exclusive old proofs to removal plus route-absence evidence; retain ordinary App signup/login/logout, invalid-input and same-email-uniqueness checks, session/cookie/CSRF/rate limits, ownership, source+D1 persistence and release continuity. All unrelated repetitions and boundaries remain required. Task 350's explicitly authorized development-only App v1 replacement/old-Project cleanup is separate from performance work; it does not authorize artifact refreshes or deployments in these tasks. Completed historical evidence stays intact.
