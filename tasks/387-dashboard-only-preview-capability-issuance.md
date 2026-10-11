# Task 387 — Dashboard-Only Working Preview Capability Issuance

**Status:** Complete — 2026-10-11. Local implementation, focused/real-browser acceptance and fresh full deterministic gate passed. Not deployed; Task 388 remains required.
**Priority:** P0 — an agent must not be able to mint a signed Working-preview URL.
**Predecessors:** Completed 248 (warm-only preview), 261 (dashboard iframe), 270 (preview hostname), existing Better Auth human-session boundary.
**Successor:** [388 — Agent preview URL nondisclosure](388-agent-preview-url-nondisclosure.md). **Both are required before claiming the new policy or deploying a complete cutover.**

## Task-size gate — before implementation

[x] One dominant result: only an independently authenticated dashboard **human session** can request a signed Working-preview navigation capability.
[x] One Platform HTTP authorization/issuer boundary and the existing dashboard BFF, ≤3 implementation milestones, one credential-failure model.
[x] Narrow change without new service, token format, auth framework, runtime provider, URL scheme or duplicated business logic.
[x] Recheck real file/fixture owners at assignment; split if the implementation unexpectedly crosses unrelated domains.

## Engineering-quality gate

**A — current authoritative path.** Dashboard `requestPreviewUrl` → `apps/control-panel/src/worker.ts` explicit BFF forwarding → `POST /v1/projects/:id/workspace/preview-url` (`apps/platform/src/ide/http.ts`) → general `withActorIdentity` (not cookie-only) → `HeadlessIdeService.previewUrl` → `AdmittedIdeOperations.previewUrl` → active-Project authorization + non-waking `WorkspaceRuntime.inspect` → `PreviewUrlIssuer.issuePreviewUrl`. The BFF's human-only presentation is insufficient while the **direct Platform route** uses generic principal verification.

**B — established pattern.** `apps/platform/src/http/control-panel-project-creation.ts` is the current cookie-only human authority: cookie required, `Authorization` absent including mixed credentials, same-origin request checks, `createSessionVerifier` authenticates, and domain service authorizes. Reuse rather than trusting a forged `Origin`/`Sec-Fetch-Site` header or inventing an agent-controlled `dashboard=true` field. Preserve existing issuer/service semantics; REST remains authoritative.

**C — states/concurrency/retry.** A valid dashboard session and active Project membership are required before issuer or Sandbox inspection. `ready` is a point-in-time runtime observation; a cold/stopped workspace or stale ready view cannot wake compute or acquire a mutation lease through this route. Do not issue on revoked/rotated session or archived/other user's Project. A lost HTTP response never authorizes a workspace startup/release; explicit user navigation may request another fresh capability only after current authorization/readiness.

**D — trust/data.** `https://prj-<payload>.preview.vibeeasy.dev/s/<signed-token>` is a **bearer navigation credential**, not a shareable product URL. Accept the human-session-only response transiently at the dashboard iframe, with `Cache-Control: no-store` and no logs/storage/clipboard. Reject direct agent bearer, mixed cookie+bearer, absent Cookie, invalid Cookie and forged-origin bearer **before token issuance**. Cookie presence alone is not authentication; verify via Better Auth. This is an authorization rule, not merely obscuring a route.

**E — external facts vs repo behavior.** Cloudflare Sandbox SDK 1.0 previews are proxied by a Worker that must authenticate callers; separate hostnames provide origin isolation but not user-level authorization. Worker Service Bindings allow internal HTTP/RPC traffic, not automatic authorization of a human. Browser Run can continue using an internal signed capability independently of human BFF. Re-check exact pinned `@cloudflare/sandbox@1.0.0`, `@cloudflare/playwright@1.3.6`, Wrangler `4.147.0` / compatibility date `2026-09-21` and current official docs before code changes:
- https://developers.cloudflare.com/sandbox/previews/
- https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
- https://developers.cloudflare.com/browser-run/reference/browser-binding-api/

**F — config/constant ownership.** Existing `EnvironmentConfig` owns dashboard/Platform origins; `RuntimeConfig.preview` owns token TTL; `@vibeeasy/contracts` owns `WorkspacePreviewInputSchema/WorkspacePreviewResultSchema`. No new environment flag, cookie, TTL, timeout, retry interval, security option or redundant value.

**G — applicable rule → existing owner → proof.**
- Human-only authorization → `createSessionVerifier` and `createControlPanelProjectCreation` pattern → real request with bearer or mixed credentials denied even with forged Origin, before issuer.
- Project/runtime authority → `HeadlessIdeService.previewUrl`/`AdmittedIdeOperations.previewUrl` → real PostgreSQL membership/archived denial and ready-only/non-waking success.
- Dashboard request/response → `apps/control-panel/src/worker.ts` and `features/projects/api.ts` → same-origin BFF, single fresh no-store capability exclusively in human iframe, no raw link UI.
- Shared contract → existing `WorkspacePreviewResultSchema` → one schema, same validated dashboard response; no parallel agent preview URL endpoint.
- Tests → `docs/testing.md` / `docs/debugging.md` → focused real PostgreSQL Platform checks, BFF tests, real local Chromium/Auth/iframe evidence, selective hosted evidence where provider behavior is material.
- No new Form, Query cache, public production URL, Cloudflare resource or unrelated UI design change.

## Goal

Close every general-purpose Platform REST route that can mint a Working-preview navigation credential to agent bearer authority, while preserving authorized human dashboard iframe navigation.

## Why now / concrete gap

The Pew Pew agent gave a user a direct preview link. Task 248 explicitly favored MCP sharing and `workspace.ensure` still returns a URL; Task 388 removes those agent outputs. This task fixes the independent **direct REST minting** gap first. Existing `/v1/projects/:id/workspace/preview-url` uses `withActorIdentity`, which does not require a human cookie session. Do not claim a bearer exploit was reproduced until tested, but close the authorization boundary irrespective of whether this host's OAuth bearer is accepted by Better Auth today.

## Required context / starting map

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, completed 248/261 and this task. Inspect:
- `apps/platform/src/ide/http.ts`, `http/api.ts` and `http/context.ts` — actual route and principal construction.
- `apps/platform/src/http/control-panel-project-creation.ts`, `session-verifier.ts` — existing cookie-only authorization.
- `apps/control-panel/src/worker.ts` and `worker.test.ts` — human same-origin BFF forwarding.
- `apps/platform/tests/integration/ide-preview.integration.test.ts` — real PostgreSQL preview issuer/readiness regression.
- `apps/control-panel/src/features/projects/components/preview-open.tsx` — ephemeral iframe and account/Project lifetime.

## Locked decisions / scope

- Platform must **independently** require a valid cookie-backed Better Auth human session and reject any `Authorization` header, including mixed credentials, prior to minting a URL.
- Keep current Project authorization, `WorkspaceRuntime.inspect`, warm-only response, no-start/no-mutation/no retry, issued token signature, host-only cookie and dashboard iframe CSP.
- Either harden the current `/v1/projects/:id/workspace/preview-url` route or move it under the existing human-only `/v1/control-panel` route family if that is smaller/clearer. **No old authenticated-bearer mint alias may survive.** Update BFF request routing/Origin framing only as required.
- Agent `workspace.ensure`/`browser.inspect` output is Task 388, not this task. Do **not** deploy a partially changed contract and call the new access policy complete.
- No preview proxy redesign, Cloudflare certificate/DNS changes, standalone sharing/revocation system, external auth provider, new user role, Browser Run session refactor, or production deployment changes.
- Previously leaked signed links may remain usable until normal expiry; do not rotate the shared signing secret or claim retroactive revocation.

## Implementation decisions still open

Exact code owner for the cookie-only route assertion and whether the existing path or `/v1/control-panel` best preserves one real issuer. Reuse the current same-origin human-session pattern rather than adding a separate BFF identity system.

## Implementation playbook

### Milestone 1 — enforce human authority at Platform

Gate the **server** capability endpoint with cookie-only/Authorization-absent independent session verification and Project ownership. Ensure unauthorized responses never invoke issuer or Sandbox. Verify forged Origin with bearer remains forbidden; do not rely on headers as authentication. Preserve fresh ready-only issuance.

**Gate:** selected PostgreSQL integration and Platform route tests pass on authorized/denied paths.

### Milestone 2 — keep dashboard BFF working

Adjust BFF framing if needed and exercise authenticated dashboard iframe with real local Auth/Platform/PostgreSQL/Chromium. Preserve stale-ready rejection, cross-Project isolation, account switch, iframe cookie/CSP/HMR, no-store and no share-link treatment.

**Gate:** browser-backed result and server-enforced negative bearer tests, then fresh repository gate.

## Failure / recovery cases to implement

Valid human Cookie+same-origin+ready Project → fresh capability and no runtime startup. Missing/invalid Cookie, bearer-only, mixed Bearer+Cookie (even for the same authorized user), forged-origin Bearer → deny before mint. Foreign/archived Project → deny before runtime/issuer. Cold/stopped/stale ready → safe non-waking rejection; dashboard status refresh without automatic ensure. Transport outcome unknown → no blind replay of a mutation, no capability logged.

## Tests and verification ladder

Use narrow existing selectors rather than adding a new auth testing framework:
~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
~~~
The full `check` is for the cleaned final candidate, not every edit. Name the actual local-browser and cloud test commands after inspecting current test configuration. Hosted checks must use only authorized development/disposable Projects, preserve first-failure evidence and verify owned cleanup; no production deployment.

## Documentation impact

Update active `docs/agent-interface.md`/`docs/architecture.md` if route/authority changes. Task 388 will update the final agent-facing output guidance. Do not reopen completed 248/261 evidence or silently change their historical acceptance checkboxes.

## Acceptance criteria

- [x] Direct Platform REST minting rejects agent bearer, mixed credentials, anonymous/stale session, forged-origin bearer and unauthorized/archived Projects **before issuer/provider work**.
- [x] Dashboard session still obtains an authorized fresh capability for a ready Project with no startup/mutation lease, keeping iframe and isolation functional.
- [x] No fallback alias/endpoint circumvents the cookie-only human authority; BFF does not forward untrusted bearer credentials.
- [x] Real PostgreSQL/session authorization, BFF/Chromium behavior, focused tests and fresh deterministic gate pass; provider evidence and exact cleanup correctly recorded.

## Stop condition / non-goals

Stop at the **human-only capability-issuance boundary**. Task 388 is still required to prevent the agent from receiving the URL through `workspace.ensure` or browser observations. Cloudflare `frame-ancestors` restricts embedding, not direct top-level navigation: a human who already has a valid credential from dashboard browser developer tools may copy it; this task does not promise an impossible iframe-only cryptographic URL.

## Completion report

~~~text
Implemented route and independent human authority:
Current Cloudflare/pinned security research:
Bearer/mixed/forged and real PostgreSQL negative proof:
Dashboard iframe/CSP/cookie/no-store proof:
Focus/full gate and real hosted results:
Unknown outcomes, owned cleanup, debug residues:
Docs and follow-up Task 388:
~~~


## Implementation and verification record — 2026-10-11

The existing IDE REST adapter remains the single capability route. Its cookie-only
session check runs independently of cached principals; the verified principal is
then reused by the existing identity/application-service path. The BFF checks the
human origin, forwards only Cookie, and supplies Platform-origin framing. No
issuer/runtime/token/iframe/provider configuration changes are needed.

Research: pinned Sandbox 1.0.0, Playwright 1.3.6, Better Auth 1.7.7,
Platform Wrangler 4.147.0 (Auth tooling 4.136.2) and compatibility date 2026-09-21 inspected. Current official
Sandbox preview security/hostname, Worker Service Binding and Browser Run docs
confirm host isolation/internal bindings do not confer human authority. Better Auth
session management and the pinned Auth configuration use get-session with cookie
caching disabled by default; live session revocation remains Auth-owned.

Verification question: do real PostgreSQL membership and the real Auth/BFF/browser
path enforce the new credential gate while preserving warm-only iframe behavior?
Focused tests cover real database semantics with narrow owned Auth/runtime ports;
the existing local Chromium smoke is required for actual Better Auth revocation,
BFF framing and iframe scheduling/CSP/cookie behavior. The cheaper port tests cannot
prove the real cookie/session/browser boundary. Target is local PostgreSQL and
loopback Auth/Platform/dashboard; existing smoke owns synthetic users/Projects and
cleans exact rows. Launcher shutdown owns only its children. The fresh full check
will prove cross-repository contracts on the clean candidate. No hosted rollout is
appropriate: provider behavior is unchanged and Task 388 must precede deployment.

First local preflight failure: launcher correctly refused an incomplete development
migration sequence (27 applied / 28 expected; pending committed
`0027_closed_darwin`). Metadata inspection isolated this from authorization code;
standard Drizzle migration applied only to the fixed local development database.
No reset or timeout/retry change. The restarted launcher passed preflight.

First browser acceptance failure: direct Platform denial returned 401 correctly
but omitted `Cache-Control: no-store` (`control-panel-smoke.ts:1639`). Actual
`createApiApp.onError` returns a replacement Response; the prior integration
fixture used `c.json` and preserved context headers. Hypothesis: response replacement
loses headers set before throwing. Correction: apply no-store after `next()` in
capability-route middleware and use a replacement Response in the integration
fixture. The smallest real-loopback anonymous POST plus the focused integration
suite will test this before another browser acceptance run. No auth or timeout
requirements are weakened; smoke finally cleaned its owned database rows.

Focused final correction passed: 23/23 real PostgreSQL preview integration cases
and actual loopback denial returned 401 + no-store. The full real-local Chromium
smoke subsequently passed, including actual Auth Cookie acceptance, bearer/mixed/
anonymous/invalid denial, saved-cookie rejection after sign-out, BFF framing,
stale-ready safe 503, account isolation and existing controlled iframe/CSP/cookie
presentation proof. Warm issuer/readiness uses narrow owned runtime ports in the
real PostgreSQL integration suite; the browser's available iframe transitions
use existing controlled HTTP fixtures, not hosted Sandbox evidence. No provider
configuration changed; no hosted test or deploy was performed.

Fresh full-gate question: does the cleaned cookie-only endpoint change preserve
all shared contracts, Worker behavior and application builds? New evidence is
passing focused PostgreSQL/BFF/types/architecture/docs and real-local browser
acceptance after the error-response-header correction. `corepack pnpm check`
runs all deterministic owners on local/disposable resources; focused tests cannot
prove cross-owner acceptance. Owned browser/launcher/log/screenshot cleanup
precedes the full run; Testcontainers and native local fixtures own their cleanup.

First full gate stopped at Platform unit tests after 23 successful/30 scheduled
tasks, zero cached: two existing `db-lifecycle.test.ts` cases expected a verified
principal but got `auth.required`. Inspection showed their `get()` fixture always
returns telemetry, and the previous resolver read optional `c.var?.actor`.
The typing change had unnecessarily switched to `get("actor")`. Restore the
established optional variable access with the new explicit actor type; do not
weaken the lifecycle tests. A focused attempt without optional chaining exposed
the fixtures' absent `var`; restoring the original optional access is the exact
correction. Selected lifecycle/session and real PostgreSQL preview tests precede
a fresh full gate. Browser Cookie/BFF/iframe acceptance is unchanged by this
restoration of equivalent real Hono context access. Gate target remains local;
no deploy or timeout changes. Executing base revision:
`09729b7e08cd4f89887c6d2fd7bbbbac5f37755e` plus this task's uncommitted diff.

Selected lifecycle/session regression passed 11/11 after restoring the established
optional `c.var?.actor` lookup. This only removes the unsafe cast; the verified
human principal still replaces any cached actor before entering the service.
Upstream session-cache research: [Better Auth session management](https://better-auth.com/docs/concepts/session-management)
and installed 1.7.7 `dist/api/routes/session.mjs` require explicit
`session.cookieCache.enabled === true`; the Platform Auth configuration does not
enable it. No external API/configuration upgrade was introduced.

Fresh full gate passed: `corepack pnpm check`, 32/32 tasks, zero cached,
3m16.264s. All deterministic tests/types/builds/static checks completed.
Final browser verification repeats `corepack pnpm test:dashboard:local` against
real local Auth/Platform/PostgreSQL/Chromium after the context lookup restoration;
the earlier passing browser run predates that small identity-adapter change.
Focused Hono/PostgreSQL and lifecycle checks prove the correction, but this fresh
browser run confirms actual Cookie/revocation/BFF handling on the final code.
Same owned fixtures/launcher cleanup, no hosted resources or deployment.


## Completion report

Implemented route and independent human authority: existing
`POST /v1/projects/:id/workspace/preview-url` independently verifies Better Auth
Cookie, rejects every Authorization header before session/runtime/issuer access,
checks same-origin framing, and overwrites a cached actor with the verified human.
Post-response middleware preserves no-store through the canonical error mapper.
The BFF forwards only Cookie and trusted Platform-origin framing. Warm-only
inspection and the application-service authorization/issuer path remain intact.

Current Cloudflare/pinned security research: official preview authentication,
hostname isolation, Service Binding and Browser Run docs plus pinned SDK/config
and Better Auth session implementation inspected as recorded above. No provider
API, token format, TTL, signing key, cookie, CSP or runtime configuration changed.

Bearer/mixed/forged and real PostgreSQL negative proof: 23/23 selected preview
integration cases passed; credential denial occurs before inspect/issuer/ensure/
lease, including pre-resolved actor bypass attempts and empty Authorization.
Current membership revocation, foreign/archived Project, cold/stopped and Auth
unavailability paths passed. Lifecycle/session selected regression passed 11/11.

Dashboard iframe/CSP/cookie/no-store proof: final
`corepack pnpm test:dashboard:local` passed on real local Auth, Platform,
PostgreSQL and Chromium after the final context correction. Actual direct
bearer/mixed/anonymous/invalid Cookie denial, Cookie acceptance, saved-cookie
revocation after sign-out, real BFF cold/stale-ready rejection and no-store passed.
Existing controlled HTTP iframe/account/Project isolation, CSP/cookie and
light/dark/desktop/mobile/reflow proof passed. These controlled ready-frame
fixtures do not claim hosted Sandbox/provider HMR acceptance.

Focus/full gate and real hosted results: BFF 42/42; selected PostgreSQL 23/23;
lifecycle/session 11/11; affected types, architecture and documentation passed.
Fresh `corepack pnpm check`: 32/32 tasks, zero cached, 3m16.264s. Initial failures
and their focused corrections are preserved above. Hosted suites/deployments not
run: provider behavior is unchanged and deployment must wait for Task 388.
Historical Tasks 248/261 acceptance remains unchanged.

Unknown outcomes, owned cleanup, debug residues: no provider mutations or unknown
remote effects. Capability POSTs retain explicit navigation/no automatic mutation
replay. Browser finally removed exact synthetic users/workspaces/Projects and
closed Chromium. Owned launcher children/ports, screenshots, run logs, scratch
manifest and gate log cleaned; selected regression rerun after cleanup. Debug
residues: removed; no unresolved owned resources. Existing local developer
PostgreSQL and the committed migration applied for preflight are retained;
normal generated local configs remain under their existing tooling owner.
Unrelated `tasks/_notes.md` changes were preserved.

Docs and follow-up Task 388: active architecture, agent-interface and frontend
contracts updated; queue now points to 388. `workspace.ensure.preview_url` and
browser-output nondisclosure remain Task 388. This is local Task-387 completion,
not the complete dashboard-only security cutover or retroactive link revocation.
