# Task 383 — Prove Hosted Browser Run Can Open a Ready Preview

**Status:** Complete — 2026-10-11. Positive hosted proof and unchanged post-repair full machine-loop/readiness reruns passed in Task 384; prior failure evidence preserved.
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

- [x] Existing Browser Run cloud hostname assertion matches exact current development namespace.
- [x] An actual positive `browser.open`, `browser.inspect`, screenshot and app evidence occurs after ready/available, before checkpoint or release.
- [x] The negative unavailable HEAD/route case, authorization, exact-host isolation and HMR checks are not lost.
- [x] Failure evidence identifies the **first failing boundary**, without conflating HTTP readiness and browser readiness.
- [x] Real-cloud and fresh deterministic gates are recorded separately with exact revision and owned cleanup; provider-unavailable evidence remains a blocker, not a pass.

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

## Execution record — 2026-10-11

Docs impact: `docs/testing.md` (focused ready-preview proof) and task/queue evidence;
no public/product/runtime contract changes.

Authoritative path and state: existing CloudAcceptanceWorld/OAuth/dashboard creation,
public ensure/status and private BrowserService navigation. PostgreSQL and existing
Project/browser leases remain authoritative; no mutation/retry/provider changes.
The readiness scenario now selects immutable Basic v1, retaining cold, HEAD-503,
negative browser rejection and restored readiness, then opens/inspects/screenshots
before any checkpoint/deployment. The React-rendered heading proves JS, and JPEG
signature/dimensions/byte bounds prove the screenshot contract. A failed positive
operation retains its first boundary and read-only before/after canonical readiness,
without replay. Existing resource teardown owns session/Project/source/identity cleanup.

Task 393 already removed the stale browser-loop URL assertion before this task.
The added replacement verifies exact canonical host/protocol only in the ordinary
human dashboard BFF fixture; machine output remains URL-free. HMR, authorization,
injection-as-data, event bounds and session continuity assertions remain intact.

Research: installed and lockfile Playwright 1.3.6, Sandbox 1.0.0 and Wrangler 4.147.0
verified. Pinned Playwright `lib/index.js` forwards `persistent: true` to CDP.
Current official [binding API](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/),
[guardrails](https://developers.cloudflare.com/browser-run/features/guardrails/),
[changelog](https://developers.cloudflare.com/browser-run/changelog/) and
[separate-hostname previews](https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/)
checked: exact hostname guardrails and >=1.3.6 remain supported; Sandbox previews
use Worker/DO HTTP forwarding. No provider mechanism is changed.

Focused checks: fixture regression 16/16, architecture and tooling types passed.
Initial sandbox preflight failed at Doppler keychain access, before any resource
creation. The same command with keychain access passed: Auth/Platform actual release
`cc71e2b8d23b034aff02a5bd2f4cb6176b146ec3`, contract 1. Repository HEAD
`305194e87ebdffe319f618a033d35a84485d297f`; only tests/docs differ, product path
matches the deployed Task-393 implementation.

Expensive-run checkpoint: question — does the restored HEAD-ready Basic preview
support open → rendered inspect → bounded screenshot? Hypothesis — readiness alone
may pass while browser/session/lease admission fails; the unchanged real hosted
boundary discriminates this from an application HEAD rejection. New evidence is the
positive test implementation and verified serving revision. Selected scope:
`workspace-readiness.cloud.test.ts` only, explicit development target through normal
test-config preflight; full HMR/release/recovery journeys omitted here and retained.
A local fake/HEAD probe cannot answer hosted Browser Run behavior. Budget: one owned
synthetic identity/Basic Project/Sandbox and Browser Run session, no release/checkpoint,
normal exact CloudAcceptanceWorld teardown. Preserve first error and receipt before
routing any product fix to 384; do not repeat unknown operations.

Hosted readiness result: **passed 1/1**, 81.379s (82.60s file),
2026-10-11 16:34:12–16:35:34Z, matching Auth/Platform release above. Cold status,
HEAD-503 rejection and negative browser.open, restored ready/running/available,
positive open, React-rendered heading inspection and bounded JPEG all passed.
Exact provider cleanup receipt: `prj_01m4nx1f4ge8drvj4fb190xbk3`,
16:35:34.431Z; remaining fixture teardown completed without aggregate errors.
This disproves a universal ready-preview Browser Run failure; it does not erase
Task 393's prior subsequent-ensure lease admission failure or historical dogfood errors.

Next expensive-run checkpoint: verify the canonical human BFF host assertion and
retained full Browser Run HMR/security/session loop. New evidence: independent
positive Browser Run succeeds on this same deployed revision. The hostname check
runs before open, on the already-ready authored Basic fixture, so an ensuing lease
failure cannot hide the host assertion. Scope: `browser-loop.cloud.test.ts`, one owned
synthetic Basic Project/session, ordinary fixture cleanup; no deployment or full
recovery journey. Cheaper tests cannot verify issued hosted capability identity or
real session/HMR. On a reproduced product failure stop and preserve evidence for
384; no speculative code fix or repeated unknown operation.

Broader browser-loop result: **failed 1/1**, 81.646s (82.83s file),
16:36:04–16:37:27Z. Exact human BFF canonical hostname, bearer/mixed mint denial,
discovery nondisclosure and private browser.open passed. The first failing boundary
is the immediately following `workspace.ensure` at browser-loop line 114, code
`workspace.unavailable`, error ID `b2bf4847-bdc7-429a-b377-3f304d75d365`,
observed before diagnostics at 16:37:19.309Z. Provider observation retained a running
Sandbox, exact image `sha256:a4783b746db0fc63fa608edbd097027d265cc6d63b44ada64711865c2ab745f4`.
This reproduces Task 393's public failing boundary; fresh private root-cause
correlation has not been obtained, so do not assert its cause from historical evidence.
HMR/interact/later screenshot/session-history assertions remain present but were
not reached. No test weakening, retry, timer, guardrail or product patch.
Exact cleanup receipt: `prj_01m4nx4tvmfnptm9xjeepjp2j2`, 16:37:27.160Z;
all remaining World cleanup completed without aggregate errors. No replacement
hosted attempt is authorized by this evidence task; Task 384 owns repair.

Clean-candidate focused fixture tests rerun 16/16 and tooling types passed after
both changes. Debug residues: the one owned `/tmp/task383-context.txt` context copy
removed; no scratch test, trace, screenshot, probe, bypass or provider configuration
was introduced. Worktree review contains only intentional two cloud tests,
testing guidance and task evidence.

Final expensive-run checkpoint: question — does the final test-only candidate
preserve the complete deterministic repository gates? New evidence: focused
checks passed, positive hosted case passed, separate repeated machine-loop failure
and exact cleanup settled. Run fresh `corepack pnpm check` with canonical uncached
Turbo tasks, no cloud sessions overlapping, existing local PostgreSQL/workerd/build
resource owners and cleanup. A narrower check cannot satisfy required final
acceptance. Hosted failure remains a blocker for the complete machine loop and is
recorded separately; full deterministic green cannot convert it into a pass.

First full-gate attempt stopped after 30.505s, 11 successful/20 scheduled, zero
cached, at Website typecheck: `listen EPERM 0.0.0.0:9229`; Wrangler log writes
outside workspace were also denied. This is sandbox execution permission evidence,
not a product/test failure. No timeout or test configuration changed. Repeat the
same complete canonical gate with local runtime/Docker/log access; cheaper checks
cannot satisfy acceptance. Prior process has exited, no cloud resources overlap.

Final fresh unrestricted `corepack pnpm check`: **passed 32/32 tasks**, zero
cached, 5m27.598s. Includes Platform 589 unit / 487 PostgreSQL integration / 68
Worker / 8 CLI tests, dashboard 296 tests, root 325 tests and complete type/build,
starter D1 and static/architecture/docs/configuration/convention checks.
The sandbox-permission attempt and fresh passing gate are separate results.

Disposition: test implementation, exact human hostname assertion and positive
hosted ready/open/rendered-inspect/JPEG proof are complete. **Do not close the task
or claim the full machine loop passed**: the subsequent ensure failure is preserved
for Task 384, which is next executable, with final closure after the unchanged
post-repair loop. Task 393 remains pending. No product changes or deployment here.

Docs impact: updated `docs/testing.md` for the independent hosted ready-preview
regression; task/queue evidence reconciled. Research references above remain the
checked official mechanism, not provider-success evidence for unreached assertions.
Debug residues: removed. Both exact `/tmp/task383-check*.log` logs removed after
bounded results were preserved; context copy already removed. No unresolved owned
cloud cleanup, source reset, configuration override, trace or generated artifact.
Final post-cleanup focused fixture/docs/diff checks recorded below.

Post-cleanup fixture regression 16/16 (1.16s), docs check, Biome on both changed
cloud tests and diff whitespace checks passed. Final tracked/untracked review
contains only the six intentional test/guidance/task files; no scratch artifacts.

## Post-repair closure — 2026-10-11

[Task 384](384-browser-run-open-failure-repair.md) repaired the confirmed private
lease-deadline clock comparison. Fresh full gate passed 32/32 tasks, zero cached;
unchanged browser-loop passed 1/1 (97.671s) and workspace-readiness passed 1/1
(74.601s), with all original assertions on corrected Platform version
`4859f7de-f506-4820-9393-19ca9cb76644`. Exact-owned cleanup receipts are recorded
there; both World teardowns settled. This satisfies the remaining rerun/closure
condition without changing these tests or erasing the earlier failed boundary.
Historical dogfood causes remain unverified. Next executable is 385 per queue.
