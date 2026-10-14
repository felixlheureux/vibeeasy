# Task 338 — Cloud E2E Performance Without Coverage Loss

**Type:** Parent Plan / Cloud Harness + Acceptance — execute children, never this file as one implementation.
**Status:** Separate later cloud track; 339 is its first executable after 421 in the current default [queue](README.md). The human-prioritized local/deterministic track 324–337 runs immediately after 448; it does not depend on cloud acceptance.
**Priority:** P0 within the separate cloud-performance workstream; preserve current queue admission.
**Queue prerequisite:** follow [the current execution order](README.md); earlier Sentry 111–113 and guidance 399 records are already closed. This is scheduling, not a new technical dependency on local caching/concurrency. Existing child dependencies, cold repetitions and hosted acceptance remain unchanged.
**Related parent:** [323 — Test Performance Without Coverage Loss](323-test-performance-without-coverage-loss-plan.md).
**Authoring baseline:** `main` at `5d64fb4682af1df18db0802ff949a814a8e20964`.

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

## Concrete source findings, not benchmark claims

1. `tests/cloud/browser.ts`: `PreviewBrowser.open()` waits for `page.goto(...waitUntil: "networkidle", timeout: 120_000)`, then separately polls the expected `#e2e-marker` for 60 seconds. `assertHmr()` also proves unchanged URL and a browser-global sentinel, which must remain.
2. `tests/cloud/oauth.ts`: `completeAuthorization()` launches/closes Chromium; `PreviewBrowser` later launches a different process. Reuse the executable process only where the world genuinely owns both; do not reuse authenticated context/session state.
3. `CloudOAuthFlow.create(authUrl, runId, postgres?, recordOwnedIdentity?)` already supports early email ownership and an existing PostgresFixture. `workspace-readiness.cloud.test.ts` uses this pattern; `golden.cloud.test.ts` and `workspace-cold-ensure.cloud.test.ts` use the older two-argument form. Audit all callers before migration. This is an additional fixture/client lifecycle, not proof that cloud starts a PostgreSQL container per test.
4. `fixtures.ts`: an outer diagnostic `Promise.race` waits four seconds, while `CloudAcceptanceWorld.captureDiagnostics()` may sequentially start three independently raced three-second observations. `CloudMcpClient.callToolResult()` uses a 150-second request timeout; Cloudflare instance reads use 15-second fetch timeouts. Winning the outer race does not cancel those requests/timers. Task 343 must prove actual cancellation/settlement, not merely return sooner.
5. `vitest.cloud.config.ts`: the complete selector is `tests/cloud/**/*.cloud.test.ts`, `maxWorkers:1`, `fileParallelism:false`; global test/hook limits are 20/7 minutes. Individual cases can have their own bounds, including the 30-minute cold-ensure case. These are limits, not observed durations.
6. `workspace-cold-ensure.cloud.test.ts`: three fresh Projects, three physical resets per Project, nine resets total. `golden.cloud.test.ts` separately proves checkpointed and uncheckpointed source across two destructions and actual replacement identities. No reduction of either repetition/transition set is authorized.

At the baseline, the cloud directory contains 15 E2E files: `auth-boundary`, `browser-loop`, `code-intelligence`, `control-panel-preview`, `control-panel`, `development-db-recovery`, `development-process-lifecycle`, `golden`, `optional-database`, `preview-hmr`, `production-release`, `workspace-cold-ensure`, `workspace-git-recovery`, `workspace-list`, and `workspace-readiness` (all `.cloud.test.ts`). Task 339 must inspect all case bodies, nested loops and helper consumers; this list is a starting inventory, not an assertion-by-assertion audit or frozen maximum.

## Coverage and product boundaries locked for every child

Use parent 323's old-file/title/variant/assertion/path → retained-owner ledger. For cloud proof also record fresh identities/Projects, initial cold/warm state, mutation sequence, repeat count, deployed boundary, authoritative observation and cleanup. Local mocks or numeric coverage cannot replace hosted OAuth, native scheduling, preview, release or recovery evidence.

Keep real signup, DCR, unauthenticated MCP challenge, SDK-managed PKCE, native Enter-key sign-in, consent scope/client content, secure HttpOnly consent binding, callback state/issuer validation, token exchange and authenticated MCP continuation wherever currently exercised. No access-token shortcut, imported storageState, cached application credentials, shared test account or public-route bypass to speed up setup.

Browser contexts remain isolated across Auth, preview/generated application, dashboard and independent worlds. Never copy Auth cookies or headers into a generated app. Do not confuse this local Playwright browser process with the remote Browser Run process exercised by MCP `browser.*` tools.

Keep the full cloud command uncached and serial, preserve all unique scenarios and repetitions, fail preflight when prerequisites are absent, and retain nonzero assertion/cleanup outcomes. No `.skip`, `passWithNoTests`, test retry, increased timeout, broad parallel teardown, global browser pool, persistent Project reuse, prewarmed cold test or smaller default selector. Focused commands are explicitly partial and still run whole selected test bodies/loops.

Real source+D1 recovery, live candidate health/activation, old release continuity, cross-Project trust, DB-free versus DB-backed behavior, layered readiness and HMR without page reload remain independent proof obligations. Shared setup does not establish equivalent behavior.

## Research and measurement discipline

Read `AGENTS.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, active testing/configuration/cloud-target guidance, then actual source/pins before coding. Official references reviewed for task authoring on 2026-10-08: [Playwright navigation](https://playwright.dev/docs/api/class-page#page-goto), [isolated browser contexts](https://playwright.dev/docs/api/class-browser#browser-new-context), [Node AbortController](https://nodejs.org/api/globals.html#class-abortcontroller), [Vitest CLI](https://vitest.dev/guide/cli). Public Node documentation may describe a newer major than the repository's Node 24; installed APIs/types are mandatory evidence. Task-specific pinned API questions remain in the children.

Capture harness Git SHA, deployed Auth/Platform/preview/dispatch releases and relevant template/runtime identity, target configuration without secrets, machine/browser/toolchain, actual sample count and provider conditions. Compare the same scenario/repeat sequence against unchanged deployments when possible. A harness checkout SHA alone does not identify the deployed product. No test cache, fixture prewarming or reduced work may be counted as equivalent hosted speedup.

Break elapsed time into preflight, admission/signup/consent, browser launch/context creation, Project/compute setup, actions, checkpoint/release/recovery, diagnostics and cleanup. Use existing safe receipts/observations and bounded local instrumentation, not a new production telemetry feature. Keep all failed attempts and primary evidence. Take repeated targeted samples only within existing authorized fixture/cost limits; do not mandate three complete expensive cloud runs per child. Report limited samples honestly and no invented percentage/SLA.

## Integration and completion

Task 345 owns complete hosted validation; each implementation child owns cheap deterministic harness tests and its named focused real-cloud confirmation. A local/fixture pass may be committed for review but is not full completion of a required hosted acceptance check. Missing credentials, target mismatch, unavailable hosted runtime or an unrelated product blocker must be explicit.

Discover additional leaks/duplicates → preserve evidence and create the smallest separate task, not extra milestones in these children. No unrelated correction to active product docs that conflict with old prose; record the discrepancy at its owner. Current code wins over stale example paths without dropping the invariant.

Parent closes only after the preservation ledger, full no-filter cloud run, exact cleanup evidence and comparable performance results are reviewed. The local track and unrelated product queue retain their own status.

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

Tasks 347–350 remove signed first-user/status/reset and dashboard credential management with their feature. Map exclusive old proofs to removal plus route-absence evidence; retain ordinary App signup/login/logout, closed-signup policy, session/cookie/CSRF/rate limits, ownership, source+D1 persistence and release continuity. All unrelated repetitions and boundaries remain required. Task 350's explicitly authorized development-only App v1 replacement/old-Project cleanup is separate from performance work; it does not authorize artifact refreshes or deployments in these tasks. Completed historical evidence stays intact.
