# Task 172 — Gemini MCP Browser OAuth Recovery

**Priority:** P0 — original OAuth recovery priority; retained historical record.
**Working branch:** `fix-gemini-mcp-auth`.
**Status:** Development Auth and Platform recovery changes deployed with operator authorization. Browser/Auth/DB/Platform proof passed; the full deterministic gate predates the final SDK compatibility correction, whose focused checks passed. Operator confirms Gemini connects after the compatibility fix. Hosted Project read and approved-scope evidence remain pending. This task is not complete.
**Next:** [173 — Canonical Auth UI and unified authentication entry](173-shared-dashboard-and-oauth-auth-ui.md). Do not delay the OAuth repair for that migration.

## Goal and task-size gate

Make the supported hosted-client authorization-code flow complete through a real browser without weakening OAuth, client-registration policy or browser-request validation.

One recovery outcome; two milestones across the existing Auth pages, registration guard and their tests. Apply [TEMPLATE.md](TEMPLATE.md) and [task authoring](../docs/task-authoring.md). Split newly discovered independent infrastructure/SDK work rather than turning this into an authentication rewrite. Task 173 separately owns canonical sign-in/signup UI and dashboard entry/session-handoff design.

## Required context

Gemini onboarding and its installation task have been removed by human direction. The pending Gemini-specific evidence below remains historical and is not a current launch prerequisite or a claimed pass. Current supported-host product acceptance belongs to [Task 35](35-closed-beta-product-golden-e2e.md); retain the OAuth security and protocol evidence recorded here.

Read root [AGENTS.md](../AGENTS.md), the [documentation contract](../docs/README.md), [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), and Task 35's current supported-host acceptance. Preserve completed task records, concurrent pushes and Task 173's scope. Inspect current code before editing; implement only remaining gaps.

## Review evidence and why now

The review compared `b196fedcd690883d471a11aac51617e14f626ff4` with parent `584fa36910d4a5519ae3a46c36c51993a8e9bd8d`. Its four-file patch permits explicit anonymous DCR `client_secret_post` alongside `none`, adds a registration/storage test and records the compatibility change. This accommodates the hosted-client profile reported in that branch; it does not establish a complete Gemini authorization flow. Registration creates a client, not user authorization. Better Auth remains the secret, PKCE, consent and token owner.

The user reached Auth `/sign-in` from Gemini and received `Forbidden` after submitting credentials. Do not commit or replay the supplied live URL: its client identifier, long state, challenge and signature are sensitive short-lived continuation data, not a test fixture.

| Inspected owner | Finding and implication |
| --- | --- |
| `apps/auth/src/pages.ts` | Interactive pages send `Referrer-Policy: no-referrer`. Both native POST handlers require Origin to equal the request origin and otherwise return literal `Forbidden`. The Fetch standard's non-CORS POST rule sets Origin to `null` for this policy. This is the leading browser-policy diagnosis, not a captured trace of the user's failed request. |
| `apps/auth/tests/oauth-pages.integration.test.ts` | Its helper manually sets `Origin: base` on `app.request`. It exercises real PostgreSQL but not browser-generated Origin, CSP, navigation or cookie behavior. |
| `apps/auth/tests/dcr.integration.test.ts` | The new hosted-profile test ends at registration/database assertions. The existing full code/token journey uses public `none`; secret-post exchange is not proven. Its Gemini-named callback is synthetic, not hosted acceptance. |
| `dcrPublicClientEnforcementPlugin` in `options.ts` | A pre-existing header-presence shortcut skips the method allowlist for any cookie containing `better-auth` or any Bearer-looking Authorization header. Presence is not verified identity. Better Auth still applies its own checks; this finding does not establish an account takeover. |
| Consent GET in `pages.ts` | Checking that `sig` exists is not signature verification. SDK validation must remain authoritative; validated consent presentation belongs in the subsequent canonical Auth work. Do not introduce a new signing implementation here. |

The inspected lockfile resolves Better Auth/MCP 1.7.5. Verify the current lockfile before implementation. Source/standards review supports the diagnosis; no browser reproduction, repository test run or hosted-Gemini acceptance was performed for this planning file.

## Authoritative path and applicable rules

```text
Gemini → Platform MCP discovery/challenge → Auth discovery / DCR
→ Better Auth authorize → Auth GET /sign-in
→ native same-origin POST /sign-in
→ Better Auth credentials + signed continuation
→ Auth consent → Better Auth consent
→ exact registered client callback
→ client-authenticated token exchange + PKCE
→ Platform resource authorization
```

| Rule | Existing owner and required proof |
| --- | --- |
| Browser form policy | Auth `pages.ts`; actual rendered form navigation without injected Origin/Referer |
| Registration/token policy | Auth `options.ts`, `auth.ts` and pinned Better Auth; real Auth/DB exchange plus negative secret/PKCE cases |
| Credentials versus OAuth | `packages/contracts/src/auth.ts` owns shared credential semantics; the SDK owns protocol fields, signature and expiry |
| Admission/resource security | Existing lifecycle hooks and Platform verifier; denied actors stay denied, tokens target the correct resource/scopes |
| Bounds/config/diagnostics | Existing typed configuration and safe diagnostics; fixed browser security policy is not a new environment knob |

Inspect `apps/auth/src/{pages,options,auth,index,lifecycle}.ts`, Auth OAuth/DCR tests, existing local browser/cloud auth fixtures and actual package scripts. Dashboard `/api/sign-in` currently sends credentials and returns to `/`; it is not an OAuth continuation adapter. Leave dashboard behavior unchanged in this task.

## Locked decisions and non-goals

- Retain explicit `none` and `client_secret_post` compatibility, mandatory S256 PKCE, exact registered redirects, consent, scope/resource ceilings and rejection of anonymous `client_credentials`. No Gemini-name, user-agent or domain bypass.
- Keep Auth as OAuth issuer/login/consent origin and Platform as MCP resource. Do not route OAuth through generic dashboard login or implement Task 173's session handoff here.
- Keep host-only HttpOnly cookies. No parent-domain cookie, browser token storage or copying dashboard credentials to Auth through client code.
- Reject missing, literal-null and foreign Origin at the native browser form boundary. Do not disable CSRF checks, trust arbitrary same-site siblings or synthesize an acceptable browser Origin to evade a rejection.
- Preserve opaque SDK continuation values and multiplicity, including repeated `ba_param`, state, PKCE and resource. Do not convert query parameters into a lossy object, truncate state, expose signing secrets or implement a second OAuth/signature engine.
- Registration/consent never bypass Project ownership or beta admission. Unknown token outcomes are not permission to replay a consumed code or widen scopes.
- No canonical-UI migration, signup/social provider work, generic observability rollout, D1/process work, production deployment or retroactive edits to completed acceptance records.

## Milestone 1 — Reproduce the browser-policy failure and correct it

### Establish the rejecting stage

Collect only safe evidence: request method, route without query, response status, Origin category (expected/null/missing/foreign), effective Referrer-Policy, CSP violation category and deployed release. Distinguish Auth's native-page rejection from Better Auth/admission rejection, Google's callback and Platform's subsequent authorization response. Never record password forms, signed URLs, cookies, raw authorization headers or OAuth bodies.

If the observed trace differs from the leading diagnosis, update the finding and fix the actual owner. Do not force the Referrer-Policy theory onto unrelated evidence.

### Real browser regression

Load actual Auth HTML in the existing Playwright/browser infrastructure and submit its form. Do not set Origin/Referer in test headers, use APIRequestContext POST as browser proof, or intercept requests to repair headers. Establish the pre-fix failure and the corrected progression. Retain direct request tests for missing, null and foreign Origin rejection.

The intended narrow header correction for interactive sign-in and consent pages, including error redisplays, is:

```ts
// Native form POSTs need an Origin; referrers must not disclose signed paths/queries.
"Referrer-Policy": "strict-origin",
```

This avoids `no-referrer`'s null-Origin behavior for non-downgrade navigation POSTs while restricting Referer to the origin. Preserve exact-Origin validation, no-store, anti-framing and base restrictions. Do not use `unsafe-url` or a policy that exposes the same-origin signed query. Test the resulting request and redirect headers, not just the response's configured string.

Follow the entire redirect chain. Verify whether `form-action 'self'` blocks the post-consent external callback in supported browsers; it is a behavior to test, not an established second cause. If reproduced, use the smallest validated continuation/navigation correction consistent with the SDK. Never broadly remove CSP or trust the callback from unvalidated input. Only an SDK-validated redirect may leave Auth.

Preserve Set-Cookie propagation and the signed-query transport. Use synthetic long state, repeated signed-parameter names and encoded characters to catch encoding or truncation failures. Credential-only request bounds do not automatically describe the larger OAuth envelope: reuse or define a justified bound at the correct owner if necessary. Do not widen all limits or silently trim values. Keep sign-in acceptance separate from signup password policy.

**Gate:** real browser login and consent POSTs progress with origin-only referrer privacy; missing/null/foreign Origin still fail. Resolve this gate before continuing.

## Milestone 2 — Close profile-policy gaps and prove hosted exchange

### Registration policy

Remove the custom guard's credential-header-presence shortcut without building another authentication system. Use SDK-verified session/context or apply the explicit method policy uniformly to the public registration endpoint while preserving supported managed-client creation. Inspect actual authenticated registration behavior before choosing, and document any intentional compatibility change.

Forged cookie/Bearer-looking headers must not broaden the accepted profile. Apply equivalent policy through both registration aliases. Preserve the SDK's restrictions on privilege fields, skip-consent, PKCE weakening, scope/resource escalation and anonymous client-credentials grants. Do not replace SDK metadata validation with a parallel schema.

### Complete code/token flow

Extend the existing Auth/DB fixtures. Register an owned synthetic HTTPS hosted callback using `client_secret_post`, authorization-code/refresh grants and required PKCE. Complete rendered-browser login and approve/deny consent, then exchange a fresh code with the issued secret and verifier. Prove the resulting token works through the actual Platform verifier for the intended resource and scopes; merely decoding a JWT is not resource acceptance.

Cover the relevant failure cases using existing tests where possible: wrong/missing client secret, incorrect verifier, reused code, altered redirect/resource, denied consent and forbidden registration fields. Keep the public `none` path working. Verify discovery advertises the applicable methods/endpoints; metadata and stored flags alone are not proof of enforcement.

Only require refresh tokens when registration grants and explicitly requested/approved scopes permit them. The reported Gemini authorization lacked `offline_access`; do not append it to the signed request or diagnose its absence as broken refresh. Test refresh with a separate eligible synthetic request when claiming that capability works.

Record effective rate-limit behavior: the reviewed development configuration disables the general limiter, so per-route numbers alone do not establish active enforcement. Reuse current policy; no new quota system in this task.

### Fresh hosted acceptance

After deterministic proof, use existing deployment procedures only with explicit operator authorization and verify Auth/Platform release/config alignment. Start a fresh Gemini connection rather than replay the old URL.

Reuse Task 35's fixture discipline to verify actual consent/callback, authenticated MCP initialization, tool listing and a harmless authorized read. A reversible write/checkpoint requires an owned fixture and appropriate authorization through the existing product acceptance path. Record approved scope, safe failure stage and cleanup, never credentials. A synthetic callback does not establish hosted Gemini interoperability. This original Gemini-specific proof requirement is retained as historical context, subject to the current support decision above.

Missing host access or unavailable deployment credentials must be reported as blocked. Do not mark this task complete while its required external acceptance remains unresolved.

## Verification and fixture discipline

Inspect current scripts, then run focused tests before broader gates:

```bash
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Add or extend the Auth browser fixture in the existing local/runtime tier and wire/document its actual command. `test:dashboard:local` does not by itself establish OAuth-form behavior. Reuse Playwright and owned local PostgreSQL users/clients; do not create another test framework.

Exercise Chromium and the browser used for the failure where available, including deployed HTTPS behavior. Clean only recorded fixture resources. Do not kill another developer's listeners or delete shared users/clients. Ordinary checks require no live Gemini credentials; hosted acceptance is separate. Keep screenshots/traces private and exclude credentials/continuation values from reported artifacts.

## Documentation impact

Update active Auth architecture, troubleshooting and relevant testing guidance only for verified behavior. Record supported hosted registration profile, browser header policy, failure classification and exact evidence. Leave completed Task 58 history intact. Link Task 173 for canonical authentication entry and Task 35 for current supported-host acceptance; do not claim those migrations are already implemented.

## Acceptance

- [x] The rejecting stage is evidenced and the regression submits actual rendered Auth forms with browser-generated headers.
- [x] Sign-in and consent progress with origin-only referrer privacy and unchanged strict Origin/CSRF protection; redirects/CSP and signed-query preservation are tested.
- [x] Hosted and public registration profiles preserve SDK security controls; credential-shaped headers cannot bypass method policy.
- [x] Secret-post exchange works through real Auth/DB and Platform resource validation, including applicable negative cases.
- [x] Existing dashboard login and other supported OAuth clients remain correct; no UI/topology migration was folded in.
- [ ] Exact deterministic checks and fresh hosted-Gemini acceptance are recorded; unavailable external proof remains explicitly blocked.

## Stop and completion report

Stop after this recovery outcome and its proof. Report reviewed/deployed SHAs, actual failure stage, reused owners, policy changes, browser/SDK/provider evidence, retry/cleanup behavior, documentation impact and intentionally deferred work. Do not continue into Task 173 automatically or combine canonical signup/session-handoff design with the emergency correction.

## Research references

Verify pinned behavior during implementation:

- [WHATWG Fetch — Origin header](https://fetch.spec.whatwg.org/#origin-header): non-CORS POST/referrer-policy interaction.
- [Referrer Policy — strict-origin](https://w3c.github.io/webappsec-referrer-policy/#referrer-policy-strict-origin): origin-only referrer handling.
- [Better Auth MCP](https://better-auth.com/docs/plugins/mcp) and [OAuth Provider](https://better-auth.com/docs/plugins/oauth-provider): supported registration, continuation, consent and token interfaces.
- [Reviewed 1.7.5 registration source](https://github.com/better-auth/better-auth/blob/v1.7.5/packages/oauth-provider/src/register.ts): real session resolution, default method and anonymous grant restrictions.
- [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization): client flow and authorization-server/resource boundaries.

Keep documented browser/SDK guarantees, reported Gemini behavior and assumptions awaiting live evidence distinct.

## Implementation evidence — 2026-10-01

Reviewed base: `41882f6` on `fix-gemini-mcp-auth`; this evidence describes the uncommitted working-tree change. No release was deployed or claimed aligned by this run.

Implemented: native-page `strict-origin` policy; bounded encoded OAuth forms using shared credential validation; SDK-result-only continuation documents for consent and direct returning-user callbacks; uniform public DCR method policy with the SDK-managed creation endpoint preserved.

Engineering evidence:

- Authoritative path reused: Auth pages → `createAuth`/Better Auth 1.7.5 → PostgreSQL grant/client/token state → actual Platform `/mcp` verifier, registry, scope runner and `ProjectsService`. The browser fixture reuses Platform's existing Testcontainers migrations and unused Sandbox-adapter substitution; business/auth/database paths are real.
- SDK owns signed continuation validation, secret hashing, PKCE, exact redirects, consent and token consumption. No new signer, token verifier, cookie topology or provider-specific bypass. Successful duplicate-code exchange is rejected; negative exchanges use fresh codes because failed validation can consume a code. Unknown exchanges still require inspection/fresh authorization, not automatic code replay.
- Fixed security policy stays in `pages.ts`: exact Origin and a separate 64 KiB encoded OAuth-form cap before parsing. Shared sign-in validation does not impose signup password rules. Ordinary credential-only limits are unchanged.
- Browser fixture records only method-stage path, Origin/Referer and status categories. No traces, screenshots, raw headers, signed URLs or credential/token bodies are logged. Anonymous clients and actor resources belong to disposable isolated databases; browser fixture cleanup deletes recorded client IDs, the owned user/personal Workspace, contexts and listener.

Research:

- [Fetch Origin algorithm](https://fetch.spec.whatwg.org/#origin-header) and [strict-origin policy](https://w3c.github.io/webappsec-referrer-policy/#referrer-policy-strict-origin) support the null-Origin diagnosis. Pinned Better Auth/MCP/OAuth Provider resolves to 1.7.5; [registration source](https://github.com/better-auth/better-auth/blob/v1.7.5/packages/oauth-provider/src/register.ts), installed registration/consent/signed-query/token source, [release notes](https://github.com/better-auth/better-auth/releases/tag/v1.7.5), [MCP plugin](https://better-auth.com/docs/plugins/mcp), [OAuth provider](https://better-auth.com/docs/plugins/oauth-provider) and [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) were inspected. Consequences: rely on SDK session/metadata checks, preserve repeated SDK-owned `ba_param` values, request `prompt=consent` only in synthetic cases requiring a fresh prompt, and test returning-user callbacks separately.
- Standards are documented guarantees; SDK mechanics are pinned implementation behavior. Browser results below are observed local behavior, not a captured production trace or hosted-client guarantee. No dependency upgrade was made.
- [Hono body-limit documentation](https://hono.dev/docs/middleware/builtin/body-limit) and installed middleware source were checked for the ingress cap: declared lengths are checked before parsing; requests without a length are counted while buffering. [Wrangler types documentation](https://developers.cloudflare.com/workers/wrangler/commands/#types) was checked for the repository's existing type gate. Local `pnpm config get workspace-concurrency` proved the pnpm 12 `pnpm_config_workspace_concurrency` override actually selects one workspace; the legacy npm-prefixed override did not, and that attempted run is not a serial-gate pass.

Tests / failure-recovery evidence:

| Boundary | Observed result |
| --- | --- |
| Pre-fix actual Chromium form | `/sign-in` POST sent literal-null Origin; native Auth returned 403. No Origin/Referer injection. |
| Header-corrected consent before navigation fix | `/consent` returned 303; Chromium reported a `form-action` violation and never reached the external callback. |
| `corepack pnpm test:auth:browser` | Passed: real rendered login/error redisplay/consent, origin-only referrers, encoded long state/repeated signed names, host-only HttpOnly cookies, approve/deny and returning-user callbacks without CSP violations. Synthetic HTTPS callback is fulfilled locally, not real TLS/Google. |
| Secret-post Auth/DB → Platform | Passed: correct secret/verifier issues a token accepted by Platform tool listing and an authorized Project read; missing `projects:write` blocks creation. Missing/wrong secret, missing/wrong verifier, wrong redirect/resource and reused code fail. No refresh without `offline_access`; separately approved eligible flow obtains and exchanges refresh. |
| Auth integration | 4 files / 23 tests passed: both registration aliases reject forged cookie/Bearer method bypasses, SDK privilege/PKCE/scope/resource controls, verified-session public policy, preserved authenticated managed creation, public `none`, tampered signed callback rejection and explicitly enabled DB-backed limiter. |
| Auth unit | 3 files / 11 tests passed: missing/null/foreign Origin rejection, strict-origin page header and oversized form rejection before Auth access. |
| Architecture / docs | Focused checks passed. |
| Full deterministic gate | `pnpm_config_workspace_concurrency=1 corepack pnpm check` passed: all typechecks, unit/DB/runtime/root suites, dashboard build, local live D1, conventions, architecture, lint, docs, configuration scan and Sandbox parity. Default parallel runs repeatedly failed two existing dashboard async waits; the dashboard suite passed alone (6 files / 53 tests) and within the serial gate. Assertions/timeouts and repository scheduling defaults remain unchanged. The initial sandboxed attempt could not access Docker and is not a pass. |

Provider/cloud/AX evidence: unavailable. No eligible hosted Gemini session is exposed to this agent, no old signed URL was replayed, and deployment was not explicitly authorized. Deployed HTTPS behavior, the user's original browser and fresh Gemini consent/callback → MCP initialization/list/read remain pending. Development's general Auth limiter remains disabled; an explicitly enabled PostgreSQL test proves enforcement only when enabled.

Docs impact: updated architecture, configuration, testing and local-development owners with the implemented policy, ingress bound, actual runner/substitutions and safe troubleshooting. Task 58/167 completion history and dashboard behavior remain unchanged.

Deviations from task: the reproduced CSP redirect failure required the allowed SDK-validated continuation-document correction. The Auth browser fixture lives in Platform's existing cross-Auth integration tier to exercise the actual verifier and service; its explicit runner is excluded from ordinary integration selection, while ordinary typechecking covers it. The full gate used pnpm 12's verified `pnpm_config_workspace_concurrency=1` setting to avoid the existing load-sensitive dashboard waits. Biome found one pre-existing formatting error in `apps/control-panel/src/app/app.test.tsx` (confirmed identical to HEAD before formatting); its formatting-only repair was necessary for the gate, and a TypeScript syntax-tree comparison proved no behavior/assertion changes. Existing lint warnings remain warnings, not new errors.

Follow-ups intentionally not done: Task 173's canonical UI/signup/session handoff and validated consent presentation; broader authentication redesign; provider deployment or hosted acceptance without operator authorization/access; independently mergeable stabilization of the existing dashboard waits under concurrent workspace load.

## Authorized development deployment — 2026-10-01

Operator explicitly requested deployment and an Auth tail while testing Gemini. Deployed only `auth-dev` from the tested working tree, using the canonical Auth configuration generator, development OpenTofu Hyperdrive output and sanitized Wrangler operator environment through Doppler `platform/dev_ops`. Existing remote secrets were retained; no secret synchronization, migration, production deployment or other Worker deployment was performed.

Cloudflare Auth version: `cd16f3da-a756-4ac4-b396-0a4e178e9c06`, tag `task172-oauth-recovery`, deployed at 21:23 America/Toronto. The release variable is the working-tree base `41882f6d7fa9ad76545a86583dca5daa6645d0b0`, not an exact committed representation of the uncommitted patch; the Cloudflare version identifies the actual upload. Previous Auth version: `36251037-9fbd-459c-aec2-3db7504f2de8`.

HTTPS `/sign-in` returns 200, `Referrer-Policy: strict-origin` and the retained restrictive CSP. Auth and Platform `/ready` both return 200 with development environment and contract version 1. Platform remains at version `ce5f4db8-f722-4974-868a-19a5e62dcb58`, release `b4f671c4b4143f22333b9d222d85f3f67e838921`; release SHAs differ and no identical-release claim is made. Auth advertises the canonical development Platform MCP resource.

Live Auth tail filters output to timestamp, Worker, method, route without query, response status, outcome and exception count. Hosted requests observed discovery 200, registration 201, authorization 302, sign-in GET 200, sign-in POST 302, consent GET/POST 200, token POST 200 and JWKS GET 200, all with outcome `ok` and zero exceptions. This demonstrates live Auth progression through token exchange; the tail does not establish the approved scopes or Gemini MCP initialization/list/read. Those remain pending; this is not yet a complete hosted acceptance pass.

## Hosted follow-up — MCP compatibility

The operator reported Gemini's generic connection failure after token exchange. A bounded development Workers Observability query established post-token Platform `/mcp` POST 400, with no Worker exception. Public probes also returned GET/HEAD 405 and unauthenticated POST 401. The request body and token were not captured, so the exact Gemini handshake is an inference rather than a logged payload.

Pinned `@modelcontextprotocol/server` 2.0.0 inspection found the Platform handler explicitly selecting `legacy: "reject"`. [Official compatibility documentation](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/legacy-clients.md), [HTTP entry source](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/packages/server/src/server/createMcpHandler.ts) and [release notes](https://github.com/modelcontextprotocol/typescript-sdk/releases) were reviewed. The supported `legacy: "stateless"` option serves 2025-era initialization and subsequent requests from the same factory; malformed modern claims still stay on the modern validation path. No dependency change, bespoke protocol adapter, session store or provider exception is needed.

The actual Auth/DB/browser/Platform fixture reproduced authenticated 2025-06-18 initialize returning 400 before the correction. The one-line Platform change to SDK stateless compatibility then passed initialize, tool listing, actual Project read, unauthenticated 401, missing write-scope denial and malformed modern framing 400, together with the original modern/OAuth tests. Fixture cleanup remains the existing isolated DB/client/user/browser/listener cleanup. No hosted token is replayed or logged.

Validation after the correction: `corepack pnpm test:auth:browser` passed; Platform unit suite 41 files / 318 tests passed; Platform and browser-fixture TypeScript checks, architecture, docs, Biome and diff whitespace checks passed. The earlier full serial deterministic gate predates this one-line transport compatibility change; it is not reported as rerun for this patch. Docs impact: architecture and testing now describe supported stateless legacy clients and both-era regression proof. Fresh hosted acceptance remains pending.

Operator-authorized development Platform deployment uploaded Cloudflare version `77e1b67f-6160-449b-98aa-3f28162a7ee3`, tag `task172-oauth-recovery`, from the working tree based on `41882f6d7fa9ad76545a86583dca5daa6645d0b0`. Canonical Platform configuration generation used OpenTofu development coordinates and retained existing secrets. `--containers-rollout none` preserved existing container versions because the only Platform runtime change is the MCP handler option; no Sandbox image changes were made. Auth remains at `cd16f3da-a756-4ac4-b396-0a4e178e9c06`. Filtered live tails are running for both Workers for the operator's next Gemini attempt.

After deployment both `/ready` endpoints returned 200, development, contract version 1 and the same base release variable. The next live connection produced multiple `/mcp` POST 200 and notification POST 202, with zero exceptions, replacing the prior post-token 400. This is observed protocol progression; the filter intentionally does not capture JSON-RPC bodies, so initialization/list/read method identity and approved scopes still need operator confirmation before full hosted acceptance.

The operator subsequently confirmed Gemini connected successfully ("it worked"), while reporting incorrect application display capitalization. Platform server metadata now supplies the canonical human display title `VibeEasy` alongside the stable machine name `vibeeasy`; the real initialization regression asserts both. This confirmation establishes hosted connection success, but does not yet establish a harmless Project read or approved-scope evidence, so the task remains unchecked.

Display metadata verification: browser/Auth/DB/Platform regression and Platform TypeScript passed. Deployed Platform version `fda3507c-3e1f-4083-9133-3edad26f41d9` supersedes `77e1b67f-6160-449b-98aa-3f28162a7ee3`; Auth and container versions are unchanged. Gemini's existing display may require refreshing or reconnecting to read the new server title; client rendering/caching behavior is not established by local metadata proof.

