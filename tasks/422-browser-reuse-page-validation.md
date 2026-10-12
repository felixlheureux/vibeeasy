# Task 422 — Validate the Page Before Reusing a Project Browser

**Status:** Queued — 2026-10-12. **Priority:** P1, immediately after [416](416-source-integrity-native-cloud-acceptance.md). **Next:** [423](423-browser-initial-navigation-observation.md). **Hosted acceptance:** [426](426-browser-reliability-hosted-acceptance.md).
**Planning baseline:** main at `55d8b60fc2fc50c583c4716c736d9a2bdfdf5a26`. Tasks 413–415 are locally complete; 416 owns their integrated source-integrity acceptance. Preserve their scope and completed 383–385/393 evidence. The [queue](README.md) owns the overall 422–426 sequence.

## Task-size gate

One outcome: `browser.open` reuses a valid existing page without resetting its state, and repairs only a definitively unusable browser/preview-access state. Three coupled owners: BrowserService, its narrow runtime port/adapter, and existing preview authorization. One implementation milestone, one PR-sized diff. Re-run sizing if this needs a new lifecycle service or more than 8–10 core implementation files.

## Engineering-quality gate

**A/B — path and reuse:** `browser/{http,mcp}.ts` → `BrowserService.open` → private `HeadlessIdeService.ensureForBrowser` → Project browser lease/generation and `BrowserRuntime` → `CloudflareBrowserRuntime`. Reuse existing exact-origin confinement, canonical errors, quota claim/publish/release and guarded navigation; adapters remain thin.

**C — state/races/retry:** ProjectCoordinator's recorded generation and quota ledger own session identity/capacity; a live provider connection is not page readiness. Validate the selected current page under the existing serialized Project operation. Concurrent opens converge; stale callbacks cannot replace/clear a successor. A lost repair/open response requires inspection of existing state before another acquisition/navigation. Unknown connect/auth observation is not proof of expiry. Preserve unresolved acquisition/closure accounting and the lease-completion/fencing behavior accepted by 416.

**D — trust:** Project identity/allowed origin come from authorized server state. Page content, status text and arbitrary application responses cannot attest authorization. Signed bootstrap URL and reserved preview cookies remain private; never return/store them in public results or telemetry. A different Project/origin is not an acceptable reuse target.

**E — evidence:** Current `alive()` checks provider session/connection; `open()` combines it with the recorded origin and observer startup, without validating the actual retained page or its current preview authorization. This is a code gap, not the established cause of historical browser errors. Recheck current source before changing it.

**F — constants:** Reuse `RuntimeConfig.browser`, `QuotaPolicy.browser` and canonical preview authorization lifetime/configuration. No timeout increase, keepalive increase, new retry loop or environment variable. If an existing clock is implicated, record expired clock, phase/elapsed time, unchanged focused reproduction, normal scheduling comparison, awaited invariant, pins, official source and cause under [testing.md](../docs/testing.md); unknown cause does not authorize increasing it.

**G — rule → owner → proof:** canonical input/output → `BrowserOpenInputSchema/BrowserOpenResultSchema` and existing REST/MCP handlers → unchanged Project-only input/status output; safe recovery → `BrowserService`/`VibeEasyError` → unknown health does not reacquire or replay; authorization → current preview issuer/proxy → wrong host and expired access cannot masquerade as a usable page. Dashboard/Form/Query rules are excluded: no UI change.

## Goal / why now

A repeated open establishes a usable, authorized Project browser target without erasing healthy form/game/SPA state. Workspace ready, HTTP preview available and browser access are distinct observations; none proves arbitrary application functionality.

## Required context / starting map

Read `AGENTS.md`, [documentation contract](../docs/README.md), [architecture](../docs/architecture.md), [agent interface](../docs/agent-interface.md), [code architecture](../docs/code-architecture.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [external research](../docs/external-dependency-research.md), [template](TEMPLATE.md) and 416's completion evidence.

Inspect `apps/platform/src/browser/{service,runtime,cloudflare-runtime,connection,coordinator-client}.ts`, `ide/{admitted-operations,preview-readiness}.ts`, `sandbox/preview-readiness.ts` and the existing signed preview authorization boundary. Reuse `service.test.ts`, `cloudflare-runtime.test.ts` and acquisition/lease/quota regression patterns. These are starting points, not permission to overwrite newer correct code.

## Locked decisions / scope

- Keep `browser.open` responsible for its internal ensure; no public `workspace.ensure` prerequisite and no requirement to turn an uncertain lightweight HEAD observation into an automatic failure.
- Validate actual context/page count, page liveness and exact origin, plus current browser-held preview access through the existing trusted authorization mechanism. A separately minted HEAD credential does not validate the retained browser's credential.
- Healthy reuse performs no main-frame navigation, page/context replacement or application action. Console errors alone are not a reason to reload.
- A definitively missing/crashed/uninitialized page or definitively expired preview access may use one bounded existing bootstrap/repair path. Replace the provider session only when its unusability is established and current ownership/closure accounting permits it. App 4xx/5xx is not automatically an auth failure.
- Unknown observation returns the existing honest safe error; no destructive repair, arbitrary authenticated URL fetch, repeated bootstrap or blind session creation.

**Expected to change:** browser service, runtime port/Cloudflare adapter and their tests. **May change:** a narrow existing preview-auth helper or coordinator browser method if necessary to validate authority. **Do not change:** source/checkpoint/lease recovery policy, Browser Run quotas, dashboard readiness, event history, error taxonomy, infrastructure or dependencies. Local validation-result/helper names remain open.

## External research questions

Revalidate exact lockfile resolution of `@cloudflare/playwright` (manifest currently `^1.3.6`), Worker runtime and existing preview-token mechanism. Official starting sources checked 2026-10-12: [Cloudflare Playwright](https://developers.cloudflare.com/browser-run/playwright/), [session reuse](https://developers.cloudflare.com/browser-run/features/reuse-sessions/), [Playwright Page](https://playwright.dev/docs/api/class-page).

1. Which pinned operations inspect page/context/crash/connect state without navigating, and which outcomes definitively mean the target/session is gone?
2. How does the current reserved preview authorization establish expiry/validity for the browser's actual access, and can renewal preserve a healthy page?
3. What does disconnect versus close do in this pinned Cloudflare connection mode?

Record dependency/pin, official source, supported mechanism, guarantee versus observation, whether the task assumption holds and implementation consequence before coding. Do not upgrade dependencies to copy a newer example.

## Implementation playbook

### Milestone 1 — validated reuse through the existing service

Define a narrow internal valid/definitively unusable/unknown observation with no provider leakage. Validate before the existing reuse success; perform the smallest bounded repair only for definitive states, then validate its result. Preserve generation/lease/quota cleanup and remove superseded liveness-only success logic. Prove healthy in-page state preservation, stale/closed page and expired-access handling, wrong-origin rejection, unknown connect/repair outcome and concurrent repeated open through the real service with only narrow provider substitution.

**Gate:** focused service/adapter tests must pass before broader checks. Runtime/provider facts are not proved by faked page objects; 426 owns hosted verification.

## Verification / documentation impact

From repository root, run `corepack pnpm --filter @vibeeasy/platform test:unit src/browser/service.test.ts src/browser/cloudflare-runtime.test.ts src/browser/cloudflare-runtime-acquisition.test.ts`; inspect current selectors and extend existing DO/preview-auth tests only where that boundary changes. Then affected typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check`, and fresh `corepack pnpm check` on the clean final candidate. Focused debugging first; no full-cloud experiment after every edit.

Update only the implemented browser reuse/readiness guarantees in `docs/architecture.md` and `docs/agent-interface.md`; configuration/code-architecture docs only if their contract changes. Local acceptance is not hosted acceptance; hand the exact cases to 426.

## Acceptance criteria

- [ ] Repeated healthy open preserves the current page, application state and session generation while validating actual browser access.
- [ ] Definitive broken/expired states recover through the bounded owned path; wrong origin and unknown outcomes fail safely without blind replacement.
- [ ] Concurrent opens, lost replies and stale generations preserve quota and successor ownership; no source recovery regression.
- [ ] Public result/auth/privacy contracts remain intact; focused and fresh deterministic gates pass.
- [ ] Docs, external facts, pending hosted proof and exact cleanup are recorded accurately.

## Stop condition / completion report

Stop at validated reuse. No generic app-health heuristic, session pool, storage redesign or adjacent cleanup. Use [TEMPLATE.md](TEMPLATE.md#completion-report)'s report: implemented path, atomicity/retry evidence, config/contract ownership, research consequences, actual tests, failure/provider evidence, docs, deviations and omitted follow-ups. Audit debug artifacts and owned resources; report `Debug residues: removed / intentionally retained (reason) / unresolved (safe next action)`.
