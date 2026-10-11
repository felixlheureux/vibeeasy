# Task 383 — Prove Hosted Browser Run Can Open a Ready Preview

**Status:** Queued — 2026-10-11
**Priority:** P0 — current dogfood agents cannot complete interactive verification.
**Depends on:** completed Tasks 258 and 270, **implemented/deployed Tasks 387–388 and Task 393’s implemented consumer migration (human-only preview issuance and agent URL nondisclosure)**, and current Game/Basic starter and Browser Run paths.
**Queue direction — 2026-10-11:** Next executable by explicit human instruction. Task 393’s full hosted machine acceptance remains pending and resumes after 383–386; it does not block this evidence task. Reuse its actual deployed revision, human proof and correlated lease-admission failure.

**Successor:** [384 — Browser Run failure repair](384-browser-run-open-failure-repair.md); then [385 — browser-specific failure semantics](385-browser-open-failure-semantics.md).

## Task-size gate — before implementation

[x] One outcome: an independently selectable real-cloud regression proves or preserves the first failing boundary of `browser.open` on an already-ready Project preview.
[x] Narrow cloud fixture/test work, no product service/provider change.
[x] Two milestones, one browser-verification failure model, reviewable test-only diff.

If a product defect reproduces, preserve the failing assertion and route the **product fix** to 384. Do not turn this test task into a provider rewrite.

## Engineering-quality gate

**A/B — current authoritative paths and reuse.**
`workspace.ensure` → `AdmittedIdeOperations.ensure` → `WorkspaceRuntime.ensure` → private HTTP readiness probe → safe readiness result.
Browser startup obtains its capability through private IDE `ensureForBrowser`, never public ensure output.
`browser.open` → `BrowserService.open` → `CloudflareBrowserRuntime.acquire/openPreview` → Project browser observer.
Reuse `tests/cloud/workspace-readiness.cloud.test.ts`, `tests/cloud/browser-loop.cloud.test.ts`, `CloudAcceptanceWorld`, `CloudMcpClient` and existing exact cleanup. Avoid creating a second browser or OAuth test harness.

**C — state/race/retry.**
Ready/running/`preview.available` is a point-in-time authenticated HTTP HEAD observation, not a successful Browser Run session or proof that JS executed. After Task 388, `workspace.ensure` intentionally has **no** `preview_url`; use a server-internal Browser Run navigation capability, not a public agent result. A new cloud test must open **before any manual checkpoint or deployment**. Adapt existing `ensured.preview_url` consumers and any preexisting `browser.inspect.url` assertion to the new agent-safe result schemas. If workspace retires between status and open, record that changed state separately; do not retry the original unknown operation or treat a cold state as the same failure.

**D — trust.**
Use a disposable Project and synthetic browser content; Project-scoped preview token/cookie never appears in test diagnostics. Browser session IDs, cookies, page text, Playwright traces, and raw network URLs stay private. Test-only user/Project credentials follow existing fixture ownership.

**E — external facts / compatibility.**
Repository pins `@cloudflare/playwright@1.3.6`, `@cloudflare/sandbox@1.0.0` and Wrangler `4.147.0` (inspect lockfile and deployed versions again). Cloudflare's September 2026 Browser Run binding API supports `acquire`, `getSession` and `closeSession`, with a session-pinned connection; guardrails allow exact hostname entries and require Playwright >=1.3.6. Sandbox 1.0 serves preview via Worker → Durable Object → HTTP port, not the retired 0.x `exposePort` path. Reverify exact pinned Playwright `connect(..., {persistent: true})` behavior against types/source, not a generic upstream snippet.

Official references:
- https://developers.cloudflare.com/browser-run/reference/browser-binding-api/
- https://developers.cloudflare.com/browser-run/features/guardrails/
- https://developers.cloudflare.com/browser-run/limits/
- https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/
- https://developers.cloudflare.com/sandbox/previews/

**F — config/clocks.**
Canonical preview grammar is `prj-<payload>.preview.vibeeasy.dev` from `@vibeeasy/contracts` and `@vibeeasy/config`; **not** `p-<payload>.vibeeasy.dev`. Existing Playwright, browser and cloud test timeout owners remain unchanged. No timeout diagnosis exists to justify increasing them.

**G — applicable rule → owner → proof.**
- Test fidelity → `docs/testing.md` and cloud fixture owners → actual hosted Browser Run round trip, not mock BrowserRuntime or a HEAD-only test.
- Shared hostname → `packages/contracts/src/preview.ts` and `packages/config/src/environments.ts` → one canonical generated/parsed host and matching test assertion.
- Security → `apps/platform/src/ide/preview-token.ts` and Browser Run exact-host guardrail → no cross-Project/cross-origin access or leaked capability.
- Developer/cloud target → `docs/local-development.md` and existing preflight → explicit development target and verified owned cleanup.
- No UI, form, database schema, new public DTO or production deployment change.

## Goal

Retain a focused real-cloud test that checks `workspace.ensure` → ready/running/available → `browser.open` → `browser.inspect` → `browser.screenshot` **before checkpoint**, failing at the actual unavailable boundary rather than accepting an HTTP probe as browser success.

## Why now / evidence

In Project `prj_01m4k9d1phf02vft2xkwad6hjz` (Pew Pew, October 10–11), the agent reported ten `preview.unavailable` responses from `browser.open` while workspace status often said ready/running/available; last error ID: `6c00b0ef-43f8-4dcd-b406-b6146c28e846`. The report does **not** establish whether the public preview URL itself failed. Task 258 explicitly left historical Browser Run root cause unproven.

`tests/cloud/workspace-readiness.cloud.test.ts` proves HTTP readiness and a *negative* browser-open case, then stops after restoring HEAD availability. `tests/cloud/browser-loop.cloud.test.ts` still expects the removed `p-...vibeeasy.dev` grammar. These are confirmed test coverage/fixture gaps, not a proven cause of the provider defect. Preserve completed Task 258/270 evidence.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/debugging.md`, `docs/testing.md`, `docs/agent-interface.md`, `docs/external-dependency-research.md` and this task. Inspect:
- `tests/cloud/workspace-readiness.cloud.test.ts` — negative HEAD, then restored preview.
- `tests/cloud/browser-loop.cloud.test.ts` — real Browser Run loop and stale hostname assertion.
- `tests/cloud/mcp.ts` and `tests/cloud/fixtures.ts` — exact MCP error behavior and cleanup.
- `apps/platform/src/browser/service.ts` and `cloudflare-runtime.ts` — browser path to observe only, not edit in 383.

## Locked decisions, scope and non-goals

- Add the smallest positive browser-open/inspect/screenshot assertions to a **selected existing hosted scenario** or one independently selectable sibling; do not duplicate an entire OAuth/bootstrap fixture.
- Correct the stale hostname assertion through the canonical build/parse helper or exact canonical regex, preserving a meaningful identity/origin assertion **inside the authorized human dashboard fixture only**; the agent MCP result must not disclose a preview URL.
- Test status availability and Browser Run success as **different observations**. An HTML 200/HEAD 200 must not count as browser validation.
- Reuse existing negative preview rejection, session cleanup, private diagnostics and Project isolation. Preserve the original tests and all assertions; no skip/softening.
- Do not change Platform routing, Browser Run production code, generated Game source, Cloudflare bindings/permissions or customer Project state. Do not create a new Cloudflare Worker, API, timer, mock browser, or retry framework.
- May update only the selected cloud tests/adjacent fixture helpers and test guidance if materially needed.

## Implementation playbook

### Milestone 1 — truthful positive hosted assertion

Fix the old `p-` expectation against the canonical selected Project host without reading a URL from `workspace.ensure`: use the existing human-cookie-backed dashboard/BFF test fixture only when a signed browser-navigation capability is required. Extend the restored-ready journey to use actual `browser.open`, then `browser.inspect` and bounded screenshot. Never expose a signed capability or preview origin in agent-facing structured/text output. Assert an observable rendered app marker/semantic element; `open` returning `open` alone is insufficient. No checkpoint or deployment before this success.

**Gate:** focused static/cloud TypeScript and helper checks preserve existing negative and isolation assertions.

### Milestone 2 — real-cloud result and failure evidence

Run explicit development preflight, then the focused selected cloud file against the **actual deployed matching revision**, with one owned disposable Project. On failure, capture status/route and browser phase/error ID before cleanup; do not classify a browser/session failure as app code failure or swallow it. Preserve owned cleanup receipt and focused/full gate results separately. Let 384 repair an identified product defect, then rerun the **same unchanged** case before closing 383.

## Failure cases / tests

- Workspace cold/no preview: existing negative state still distinguishes it from ready.
- Ready HEAD with browser acquire/connect/navigation/observer failure: test fails and preserves the first safe error/phase; no fake browser success.
- Preview route/app HEAD 503: existing negative remains a negative, not counted as Browser Run provider failure.
- Browser opens but JS marker missing: fails despite `browser.open` success.
- Stale hostname expectation: updated to current canonical grammar without dropping hostname security checks.
- Aborted/failed hosted test: browser, Project, client and cloud resources settle through existing cleanup.

Focused:
~~~bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm typecheck:tooling
~~~
Select the actual existing test file(s) for `corepack pnpm test:cloud <file>` after verified development preflight/owned resource budget. At completion run fresh `corepack pnpm check`, plus the hosted case on the final effective revision. Never report an absent test match as a pass.

## Acceptance / stop condition

- [ ] Existing Browser Run cloud hostname assertion matches exact current development namespace.
- [ ] An actual positive `browser.open`, `browser.inspect`, screenshot and app evidence occurs after ready/available, before checkpoint or release.
- [ ] The negative unavailable HEAD/route case, authorization, exact-host isolation and HMR checks are not lost.
- [ ] Failure evidence identifies the **first failing boundary**, without conflating HTTP readiness and browser readiness.
- [ ] Real-cloud and fresh deterministic gates are recorded separately with exact revision and owned cleanup; provider-unavailable evidence remains a blocker, not a pass.

**Stop if the provider/product path fails:** keep the repro and hand its exact evidence to 384. Do not fix it by increasing timers, changing guardrails, adding blind retries, turning off the cloud case, or treating `preview.available` as browser success.

## Completion report

~~~text
Implemented:
First failing boundary / falsifiable hypothesis / actual result:
Cloudflare pinned research:
Focused and fresh gate:
Hosted browser evidence and deployed revision:
Negative/security coverage retained:
Owned cleanup and debug residues:
Follow-up to 384:
~~~
