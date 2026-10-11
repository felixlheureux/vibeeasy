# Task 388 — Keep Working Preview URLs out of Agent-Facing Results

**Status:** Queued — 2026-10-11
**Priority:** P0 — human-only Working preview, agent-only internal browser verification.
**Depends on:** [387 — Dashboard-only preview capability issuance](387-dashboard-only-preview-capability-issuance.md).
**Successor:** [383 — Hosted Browser Run proof](383-hosted-browser-open-positive-proof.md), then 384–386 and late Task 37. **Do not publish a partial "fixed" migration before this task's complete acceptance.**

## Task-size gate — before implementation

[x] One outcome: VibeEasy's agent-facing MCP/general REST results never issue or present a Working-preview signed URL or absolute preview origin; internal browser testing still works.
[x] One public-output contract migration through the existing IDE/browser application service and canonical schemas, ≤3 milestones.
[x] No new provider service, capability protocol, preview transport or extra production workflow.
[ ] Inventory existing tests/cloud consumers of `workspace.ensure.preview_url` before coding. If >8–10 core implementation touch points or independent test families are required, split a small consumer-migration/proof task; never retain the leaking field as a compatibility alias simply to keep tests green.

## Engineering-quality gate

**A — current authoritative paths.**
- Public `workspace.ensure`: `packages/contracts/src/workspace.ts` (`WorkspaceEnsureResultSchema.preview_url`) → `AdmittedIdeOperations.ensure` → `HeadlessIdeService.ensure` → `apps/platform/src/ide/http.ts` and `ide/mcp.ts`; MCP includes signed URL in text **and** structured result.
- `browser.open` currently calls `ide.ensure` and consumes `ensured.preview_url` inside `BrowserService.open` to open a `CloudflareBrowserRuntime` session. Keep a *private* issuer/result for this internal caller, not a new public agent URL.
- `browser.inspect`/`browser.interact` project preview origins as `url` in `BrowserObservation`, `BrowserInspectResultSchema`, `BrowserInteractResultSchema` and MCP summaries. Remove platform-authored absolute preview origins while retaining private host restriction.
- `POST /v1/projects/:id/workspace/preview-url` becomes human-cookie-only under 387; `WorkspacePreviewResultSchema` remains an intentional **dashboard-private** output. `production.inspect` continues to expose a **confirmed current Live** `production_url`.

**B — known-good path.** Reuse `HeadlessIdeService`, `AdmittedIdeOperations`, `PreviewUrlIssuer`, `BrowserService`, `BrowserRuntime` and `ProjectCoordinator`'s lease/quota fencing. Public schemas/results are owned by `@vibeeasy/contracts`. MCP/REST are adapters, not independent business implementations. A Zod result schema alone is not sufficient if the serializer leaks the original object or text.

**C — races/retry/recovery.** `workspace.ensure` still prepares dependencies/dev server, reports truthful `workspace/development_process/preview` readiness, and preserves `workspace.outcome_unknown` inspection-first behavior. `browser.open` still ensures then privately mints/navigates a Project-scoped signed capability without asking the agent for it, extra round-trip to a human-only route, duplicate ensure, or widening guardrails. Existing quota acquire/publish/close, stale sessions, wrong origin, observer cleanup, preview health races and Project admission remain unchanged.

**D — trust/public data.** Signed `/s/<token>` is a bearer credential; even unsigned absolute Project preview origin is an unintended platform-authored link. Never expose either via `content`/`structuredContent`, generic REST JSON, MCP descriptions/instructions, browser observation/error, dashboard prompt, or status tool. **Do not** install a global text scrubber for arbitrary untrusted user-written source, stdout, DOM or logs: users can legitimately write code containing URLs. Keep only platform-issued navigation fields private. Do not log signed URLs or provider session identities.

**E — verified current upstream direction (recheck pinned code):** Cloudflare Browser Run `@cloudflare/playwright@1.3.6` supports server-bound sessions, exact-host guardrails and persistent observation without publishing browser coordinates to an agent. Cloudflare Sandbox `@cloudflare/sandbox@1.0.0` forwards private dev-server ports behind authenticated Worker ingress, using separate preview origins and private signed navigation capabilities. `frame-ancestors` controls embedding only, not top-level navigation, and signed share-link possession grants access until expiry. No new Cloudflare API or infrastructure change is justified.
- https://developers.cloudflare.com/browser-run/reference/browser-binding-api/
- https://developers.cloudflare.com/browser-run/features/guardrails/
- https://developers.cloudflare.com/sandbox/previews/
- https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors

**F — owner of config and constants.** `@vibeeasy/contracts` owns shared result shape/limits; existing `@vibeeasy/config` owns preview hostname, token TTL, browser quota/timing. No new timeout, TTL, magic string, publicly selectable URL, per-agent config switch, token rotation or generic response-sanitizer policy.

**G — applicable rule → exact owner → observable proof.**
- Canonical schemas → `packages/contracts/src/workspace.ts` / `browser.ts` → safe REST/MCP typed output, serializations tested for no preview host/signed token.
- Shared application service → `AdmittedIdeOperations`/`HeadlessIdeService` and `BrowserService` → one authorized ensure and private navigation capability, with unchanged session/host controls.
- Browser trust → `CloudflareBrowserRuntime`/`BrowserObserver` → internal exact-host filtering, screenshot/HMR/interaction still works even though external `url` result fields are absent.
- Agent guidance → `apps/platform/src/ide/mcp.ts` / `browser/mcp.ts` / `docs/agent-interface.md` → "View Working in dashboard; verify via browser tools; share only confirmed Live URL from production.inspect."
- Dashboard human → existing cookie-only 387 `WorkspacePreviewResultSchema` and cross-origin iframe → exact selected Project, no caching/share affordance.
- Tests → `docs/testing.md`, `docs/debugging.md` → real MCP text/structured and REST checks, focused browser service + cloud tests with real authenticated dashboard source when a navigation capability is genuinely needed.
- No Form redesign, new state owner, prototype handler, extra hosting/production feature.

## Goal

Make the preview URL **server-internal to browser verification and transient to the human dashboard**, never returned to an agent, while allowing agents to share only the confirmed Live application's public URL.

## Why now / preserved predecessor evidence

The live Pew Pew agent shared a `workspace.ensure.preview_url` directly with the user, because Task 248 intentionally exposed it. That previously approved convenience is superseded by the human's new dashboard-only policy. The separate generic REST minting route is fixed first by 387. Task 383 currently includes outdated test assumptions that rely on `ensure.preview_url`; update those tests to use dashboard-human fixtures rather than restoring this leak. Do not rewrite completed Task 248, 258 or 261 acceptance history.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, Task 387 and this task. Inspect:
- `packages/contracts/src/workspace.ts`, `browser.ts` and canonical modern/legacy MCP tests.
- `apps/platform/src/ide/admitted-operations.ts`, `service.ts`, `mcp.ts`, `http.ts`, `preview-token.ts`.
- `apps/platform/src/browser/service.ts`, `observer.ts`, `mcp.ts`, `cloudflare-runtime.ts` and service/adapter tests.
- `apps/platform/src/sandbox/preview-readiness.ts` — internal HEAD probe needs private capability, not an agent URL.
- `apps/control-panel/src/worker.ts` / `preview-open.tsx` — human-only signed capability flow, preserve.
- `tests/cloud/workspace-readiness.cloud.test.ts`, `browser-loop.cloud.test.ts`, `preview-hmr.cloud.test.ts` — direct result consumers to inventory/migrate.

## Locked decisions and open implementation choices

- No `preview_url` on `WorkspaceEnsureResultSchema`, MCP readable summary, general REST ensure output or tool discovery. Return existing workspace/development-process/preview status and safe reason; no misleading claim that browser was opened.
- No platform-authored preview `url` or origin in `browser.inspect` or `browser.interact` structured/MCP text/general REST results. Keep internal actual navigation origin for enforcement. Prefer removing redundant URL outputs to replacing them with a fabricated product address; if relative path observation is necessary, bound and scrub token/query fields at the owning browser boundary.
- Preserve `WorkspacePreviewResultSchema` for **authorized dashboard human only**, per 387. Never use it from agent tools or internal `browser.open` as if it were public.
- Preserve `browser.open`'s seamless cold-source startup/verification and exact-host Browser Run guardrail, without agent-supplied URL, raw provider identity, additional user credential or separate status tool. Choose the smallest private server-side issuer/capability seam under current Project authorization.
- Keep real source/dev process logs and agent-authored app text unsanitized; prohibit **platform** from issuing/transmitting preview link fields.
- `production.inspect`/`deployments.inspect` remain truthful: only the confirmed current Live app URL is intentionally agent-shareable; queued build, candidate or absent Live state must not invent a URL.
- Do not change Cloudflare preview proxy/TLS/DNS, token format/TTL, preview iframe layout/CSP, OAuth providers, deployment state, error taxonomy (Task 385), or introduce a universal provider framework.
- Historical links may remain valid until they expire; this is not retroactive revocation. Avoid false security guarantees about user DevTools extracting a signed iframe URL.

## Implementation playbook

### Milestone 1 — safe public response contract

Remove preview URL/origin from the canonical general workspace/browser schemas and every Platform-authored MCP result, structured output, summary, REST result and agent guide. Ensure the raw service object cannot bypass output validation. Add negative text+structured+REST serialization assertions and confirm `workspace.status` is still accurate.

**Gate:** no raw signed capability or preview origin in any standard agent tool response, even with a mocked internal issuer returning one.

### Milestone 2 — private Browser Run compatibility

Preserve a private signed capability acquisition used by `BrowserService.open` after authoritative Project authorization/readiness. Do not call a human-only HTTP route, return URL to an agent or duplicate mutation. Preserve unchanged `browser.inspect`/`interact`/`screenshot` behavior besides removing the absolute result URL. Prove observer lease/quota/cleanup, expired session, host mismatch and unknown acquire cases.

**Gate:** focused browser and IDE service tests, old negative cases and architecture checks pass.

### Milestone 3 — real hosted proof plus fixture migration

Inventory and migrate test consumers of `workspace.ensure.preview_url` to either Browser Run tools (agent path) or a **human-cookie-authorized dashboard/BFF fixture** for actual HTML/HMR/iframe navigation. On a matching development deployment prove: agent `ensure` output contains statuses but no URL; browser `open/inspect/interact/screenshot` works; human dashboard iframe and HMR work; direct bearer/mixed mint requests rejected under 387; `production.inspect` only gives a confirmed Live URL. Task 383's following browser acceptance must retain this contract without adding a URL back.

## Failure/recovery cases and tests

Agent bearer with valid scopes cannot mint signed preview through generic REST and cannot obtain a platform preview absolute URL from any tool. Cold/ready/unknown state retains original behavior; browser opens privately and respects authorization, guardrail, quotas and unknown outcomes. A current dashboard session still opens the frame without a share link; an expired/revoked session or foreign Project cannot. A deployment merely queued does not become a shareable Live URL. No file/log/DOM content scrubbed globally to fake absence.

Focused (choose the exact real test selectors before running):
~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
~~~
Run the full `check` once the final clean candidate is ready, plus the real local/hosted Browser Run + dashboard iframe/HMR/security journey with explicit Cloudflare development preflight, deployed matching revision and owned cleanup. Missing hosted proof remains pending, never a pass. Do not weaken old tests, add blind retries or increase timeouts.

## Documentation impact

Update active `docs/agent-interface.md`, `docs/architecture.md`/`docs/control-panel-frontend.md` as necessary and model-visible tool descriptions/instructions. Preserve completed 248/258/261 records, supersede their previous `ensure.preview_url` recommendation in current docs. Existing unstarted Tasks 383–385 must consume the new result contract.

## Acceptance criteria

- [ ] No signed `preview_url` or absolute Project-preview origin appears in any agent MCP text/structured result, ordinary REST ensure/browser response or advertised tool instruction.
- [ ] Direct general REST minting is human-cookie-only per 387; no OAuth bearer/mixed/auth bypass, and dashboard still gets one fresh warm-only capability.
- [ ] `browser.open/inspect/interact/screenshot` still verify real Working app with private navigation, retained exact-host/Project/session/lease safety and no public URL.
- [ ] Human Working iframe, cross-origin CSP/cookies, account switch, HMR and no-store/no-visible-link protections pass actual browser/backend and selected development-hosted tests.
- [ ] Only confirmed current Live URL from `production.inspect` is offered by agents; no pending/candidate/preview URL substitution.
- [ ] Relevant previous cloud test consumers are migrated without dropped assertions, fresh deterministic gate and scoped cloud proof completed with exact resource cleanup and no debug residue.

## Stop condition / non-goals

Stop only when both human-only issuance and agent result non-disclosure are **proven** on the real code path, with preview/Browser Run working. Do not mistake `frame-ancestors` for top-level navigation protection; a dashboard-authorized user can still inspect a currently valid iframe capability. No extra share/revocation system, global token rotation, provider redesign, transport-wide string sanitizer or standalone preview URL product.

## Completion report

~~~text
Actual public/private paths inventoried:
Human-only gate (387) and current Cloudflare pin/source:
MCP text + structured + REST negative tests:
Private Browser Run/observer/session/guardrail proof:
Dashboard iframe and authorized BFF/CSP/HMR proof:
Confirmed Live URL agent guidance:
Existing fixture/test migration and rejected shortcuts:
Focused tests / fresh deterministic / matched development cloud:
Owned cleanup, retained debug evidence, docs and deviations:
~~~
