# Task 422 — Validate the Page Before Reusing a Project Browser

**Status:** Complete locally — 2026-10-12. **Priority:** P1, immediately after [416](416-source-integrity-native-cloud-acceptance.md). **Next:** [423](423-browser-initial-navigation-observation.md). **Hosted acceptance:** [426](426-browser-reliability-hosted-acceptance.md).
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

- [x] Repeated healthy open preserves the current page, application state and session generation while validating actual browser access.
- [x] Definitive broken/expired states recover through the bounded owned path; wrong origin and unknown outcomes fail safely without blind replacement.
- [x] Concurrent opens, lost replies and stale generations preserve quota and successor ownership; no source recovery regression.
- [x] Public result/auth/privacy contracts remain intact; focused and fresh deterministic gates pass.
- [x] Docs, external facts, pending hosted proof and exact cleanup are recorded accurately.

## Stop condition / completion report

Stop at validated reuse. No generic app-health heuristic, session pool, storage redesign or adjacent cleanup. Use [TEMPLATE.md](TEMPLATE.md#completion-report)'s report: implemented path, atomicity/retry evidence, config/contract ownership, research consequences, actual tests, failure/provider evidence, docs, deviations and omitted follow-ups. Audit debug artifacts and owned resources; report `Debug residues: removed / intentionally retained (reason) / unresolved (safe next action)`.

## Implementation evidence — 2026-10-12

Implemented: BrowserService validates both retained and newly bootstrapped pages
through BrowserRuntime.validatePreview. CloudflareBrowserRuntime observes the
persistent context, single target, exact origin, closed/blank state and a bounded
literal page probe; it verifies the actual URL-applicable reserved preview cookie
through createPreviewAccessVerifier and the existing verifyPreviewToken. Invalid
access or missing/closed/blank targets use one existing bootstrap; a confirmed
crash replaces only the target. Repair is revalidated without changing the
Project's session generation or quota. Only authoritative provider-session expiry
allows close/clear/release and a new acquisition. REST/MCP composition supplies the
same narrow verifier; public DTOs are unchanged.

Engineering evidence:
- Authoritative path: existing REST/MCP → BrowserService → serialized Project
  browser lease → narrow runtime → Cloudflare adapter; no second business path.
- State/races/retry: generation-guarded coordinator/quota ownership remains
  authoritative. Concurrent repeated opens and repairs converge. Unknown validation,
  unverified repair and lost repair replies retain the existing record/capacity;
  the next open observes before navigation. Wrong recorded/actual origins and
  multiple targets are refused without replacement. Existing acquired-session
  publication/closure and unknown-acquisition regression cases remain intact.
- Configuration: existing browser actionTimeoutMs bounds the literal probe;
  bootstrap uses pageLoadTimeoutMs. Preview HMAC expiry/purpose/Project checks
  remain canonical. No timeout/TTL/quota/retry/dependency/configuration change.
- Trust/privacy: cookie selection follows ingress's secure-name precedence;
  duplicate selected cookies fail unknown instead of guessing header order.
  Only cookies applicable to the actual page URL are examined. Cookies, bootstrap
  URLs and provider errors stay private; a native literal probe is not an app
  action or application-functionality assertion. No content/status health heuristic.
- Shortcuts avoided: fresh HEAD credentials cannot attest retained access;
  console errors cannot trigger reload; provider-connect failure cannot prove
  session expiry. No source, checkpoint or lease-recovery policy change.

Research:
- Lockfile resolves @cloudflare/playwright1.3.6 with playwright-core1.63.0;
  Platform Wrangler4.147.0, compatibility2026-09-21 with nodejs_compat.
- Checked official [Cloudflare Playwright](https://developers.cloudflare.com/browser-run/playwright/),
  [session reuse](https://developers.cloudflare.com/browser-run/features/reuse-sessions/)
  and [Browser Run changelog](https://developers.cloudflare.com/browser-run/changelog/),
  plus Playwright [Page](https://playwright.dev/docs/api/class-page) and
  [BrowserContext cookies](https://playwright.dev/docs/api/class-browsercontext#browser-context-cookies).
  Public context/pages/isClosed/url/cookies and bounded waitForFunction support
  non-navigating observation. Cookie presence alone is not authorization: the
  existing HMAC verifier checks the held token, including identity/purpose/expiry.
- Inspected installed Cloudflare lib/index.js, client/browser.js and server
  frames.js/dispatchers/dispatcher.js. Persistent CDP keeps the default context;
  close() on the connected client detaches, whereas closeSession destroys the
  provider session. Exact `page.waitForFunction: Target crashed` is a pinned
  implementation crash signal, not a universal documented provider guarantee;
  other probe failures remain unknown. No upgrade to newer examples.

Tests: final focused browser/service/acquisition/preview-token/preview-security
selection passed103/103. Platform typecheck, architecture and docs checks passed.
Initial focused selection had65 passes/two fixture failures: injected
browser.unavailable errors omitted mandatory causes. Corrected those fixtures;
initial tsc reported those same two missing arguments. No product invariant or
assertion was weakened. Wrangler types check initially could not write its
outside-sandbox log, but generated types and tsc passed; final repository gate
uses the approved local runtime access.

Failure/recovery evidence: imported real service + narrow owned runtime substitute
proves concurrent reuse/repair, lost-reply observation, one repair/no loop,
wrong-origin/unknown retention, generation/quota preservation and confirmed new
session cleanup. Adapter tests with native Web Crypto token signing/verification
prove expired/tampered/wrong-Project/wrong-purpose/absent cookies, missing/closed/
blank/crash target classification, connect/context/probe/cookie uncertainty,
multiple targets, mid-observation navigation and ambiguous-cookie refusal.
Mocked Playwright objects prove adapter decisions, not provider behavior.

Provider/cloud/AX evidence: no hosted run or deployment under422. Task426 must
exercise actual Browser Run reconnect/healthy form or game state, missing/closed/
crashed targets, actual cookie expiry/bootstrap repair, unknown/lost repair,
concurrent opens, generation/quota/privacy and cleanup on a matching development
revision. Tasks423–425 retain their independent initial-observer/history/phase
scope. No dashboard, customer Project or provider resource mutation.

Docs impact: architecture.md and agent-interface.md describe implemented page/
credential validation, bounded repair and unknown-outcome retention. No public
schema/error, configuration or source durability contract changes.
Deviations from task: none; invalid/tampered held access uses the same bounded
repair as expired access, without trusting application responses.
Follow-ups intentionally not done:423–426, mandatory-guidance418–421, independent
performance324/339; no adjacent coordinator or observer redesign.

Final fresh gate: `corepack pnpm check --force` passed32/32 tasks, zero cached,
3m49.025s on the clean product/test/docs candidate. This includes actual local
DO89/89, PostgreSQL Platform507/507, CLI8/8 and the retained live-D1 restart
journey; these retained lanes do not prove hosted Browser Run behavior. Final
completion/queue edits receive focused regression and static/docs/whitespace
checks, without repeating the expensive unchanged full gate.

Debug residues: no temporary scripts, probes, test bypasses, debug configuration,
traces, source dumps or task-created provider resources. Only intentional
product/test/docs changes are tracked; normal ignored build/cache/Turbo and
Wrangler diagnostic files remain tooling-owned. Exact test fixtures use their
existing teardown; final local resource audit recorded below. No timeout,
coverage, scheduler, fixture-ownership or provider policy was relaxed.
Next executable:423; no adjacent task or hosted rollout started.

Final resource audit: `docker ps` shows only the pre-existing developer
vibeeasy-postgres (postgres:18-alpine); no task-owned test container remains.
Tracked/untracked worktree audit contains only the twelve intended implementation,
test/doc/task files plus the queue index. No scratch artifact or unresolved owned
cleanup remains. Post-audit focused regression passed103/103; completion/queue
architecture, test-convention, documentation and whitespace checks passed.
