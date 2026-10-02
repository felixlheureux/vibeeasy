# Task 172 — Gemini MCP Browser OAuth Recovery

**Priority:** P0 — ASAP, before unrelated feature work and Gemini launch acceptance.
**Working branch:** `fix-gemini-mcp-auth`.
**Next:** [173 — Canonical Auth UI and unified authentication entry](173-shared-dashboard-and-oauth-auth-ui.md). Do not delay the OAuth repair for that migration.

## Goal and task-size gate

Make the supported hosted-client authorization-code flow complete through a real browser without weakening OAuth, client-registration policy or browser-request validation.

One recovery outcome; two milestones across the existing Auth pages, registration guard and their tests. Apply [TEMPLATE.md](TEMPLATE.md) and [task authoring](../docs/task-authoring.md). Split newly discovered independent infrastructure/SDK work rather than turning this into an authentication rewrite. Task 173 separately owns canonical sign-in/signup UI and dashboard entry/session-handoff design.

## Required context

Read root [AGENTS.md](../AGENTS.md), the [documentation contract](../docs/README.md), [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), and Task 167's hosted-Gemini acceptance. Preserve completed task records, concurrent pushes and Task 173's scope. Inspect current code before editing; implement only remaining gaps.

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

Reuse Task 167/35's fixture discipline to verify actual consent/callback, authenticated MCP initialization, tool listing and a harmless authorized read. A reversible write/checkpoint requires an owned fixture and appropriate authorization through the existing product acceptance path. Record approved scope, safe failure stage and cleanup, never credentials. A synthetic callback does not establish hosted Gemini interoperability.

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

Update active Auth architecture, troubleshooting and relevant testing guidance only for verified behavior. Record supported hosted registration profile, browser header policy, failure classification and exact evidence. Leave completed Task 58 history intact. Link Task 173 for canonical authentication entry and Task 167 for hosted installation; do not claim those migrations are already implemented.

## Acceptance

- [ ] The rejecting stage is evidenced and the regression submits actual rendered Auth forms with browser-generated headers.
- [ ] Sign-in and consent progress with origin-only referrer privacy and unchanged strict Origin/CSRF protection; redirects/CSP and signed-query preservation are tested.
- [ ] Hosted and public registration profiles preserve SDK security controls; credential-shaped headers cannot bypass method policy.
- [ ] Secret-post exchange works through real Auth/DB and Platform resource validation, including applicable negative cases.
- [ ] Existing dashboard login and other supported OAuth clients remain correct; no UI/topology migration was folded in.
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
