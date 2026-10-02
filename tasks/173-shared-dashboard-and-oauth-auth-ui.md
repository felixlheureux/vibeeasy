# Task 173 — Canonical Auth UI and Unified VibeEasy Authentication Entry

**Priority:** P0 immediately after [172](172-gemini-mcp-browser-oauth-recovery.md). Do not mix this migration into unresolved Gemini/OAuth correctness work.

## Outcome

Make `auth.vibeeasy.dev` the **single interactive VibeEasy authentication surface** for dashboard and MCP/OAuth entry:

```text
                           auth.vibeeasy.dev
                         ┌────────────────────┐
dashboard unauthenticated│ Sign in / Sign up  │
────────────────────────►│                    │
hosted MCP client ───────►│ Sign in / Sign up  │
                         │ OAuth consent      │ ← OAuth only
                         └─────────┬──────────┘
                                   │
                              Better Auth
```

There is one account experience, but two continuation semantics:

```text
Dashboard:
dash/<safe-path> → auth/sign-in or sign-up
→ supported server-side dashboard-session handoff
→ exact validated dash/<safe-path>

MCP/OAuth:
client authorize → auth/sign-in or sign-up
→ original Better Auth signed continuation → consent
→ authorization code → exact registered client callback
```

Same credentials/account/UI/Auth authority. **Do not turn the dashboard into an OAuth client merely to unify login.**

Apply [TEMPLATE.md](TEMPLATE.md), root/scoped AGENTS, [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [control-panel frontend](../docs/control-panel-frontend.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), and [external dependency research](../docs/external-dependency-research.md). Re-read the branch before editing.

## Current state / motivation

The dashboard currently owns the polished shadcn/Vega credential UI plus same-origin `/api/sign-in` BFF/session projection. Auth separately owns Better Auth and hand-rendered `/sign-in` + `/consent`. Better Auth MCP already points OAuth to Auth's pages. This creates two apparent login products and forces a new MCP user to leave the authorization flow to create an account.

Task 172 owns browser Origin/referrer/CSP correctness, DCR policy and hosted Gemini proof. Preserve its final invariants exactly.

## Locked decisions

- **Auth owns interactive sign-in, signup and OAuth consent.** After migration, dashboard does not advertise a second credential form.
- Auth remains OAuth issuer/authorization server. Better Auth owns OAuth cookies, signed continuation, client validation, PKCE, consent, code/token exchange and callback.
- Dashboard keeps its own host-only HttpOnly session. **Never broaden cookies to `.vibeeasy.dev`**, expose session/bearer tokens to JS, or copy Auth cookies client-side.
- Signup is available from dashboard and OAuth entry. Switching Sign in ↔ Sign up preserves the original validated continuation; signup resumes that flow rather than dumping the user at dashboard root.
- Closed-beta admission/personal-workspace lifecycle remains authoritative. MCP signup cannot bypass admission.
- Keep shadcn/Vega/VibeEasy brand direction, but do not import the whole dashboard runtime into Auth. Server-rendered Auth may remain server-rendered.
- Do **not** preemptively create `packages/auth-ui` or a broad `packages/ui`. Auth owns pages. Extract only genuinely shared, dependency-safe brand assets/tokens/contracts when there is a real second consumer.
- OAuth continuation is opaque SDK-owned control data. Do not decode/rebuild/re-sign state, PKCE, resource, expiry, callback or repeated signed parameters in presentation code.
- Dashboard return destinations are VibeEasy-internal only and fail closed. No external/open redirect.
- No social login/password-reset/email-verification expansion, auth rewrite, parent-domain SSO cookie, iframe broker, localStorage token, or new generic auth framework.

## Research gate before coding

Inspect current owners: `apps/auth/src/{pages,options,auth,lifecycle,index}.ts`, Auth OAuth/DCR tests, `apps/control-panel/src/worker.ts`, control-panel auth routes/components, `packages/contracts/src/auth.ts`, Platform session facade/sign-in/sign-out/identity, and Better Auth **pinned 1.7.5** source.

Record answers before choosing mechanics:

1. Which Auth cookie/session is authoritative after email/password sign-in/signup?
2. What exactly enforces beta admission during signup?
3. Can Better Auth preserve its signed OAuth transaction when switching `/sign-in ↔ /sign-up`?
4. Does the current Platform/session facade already provide a safe way to establish the dashboard host-only session after Auth proves identity?
5. What happens when Auth has a session but dashboard does not, and vice versa?
6. What does sign-out invalidate today?
7. Which Task-172 Origin/referrer/CSP/no-store decisions must remain?
8. Which current logo/wordmark/tokens can Auth consume without browser/backend dependency leakage?

Distinguish documented guarantee, pinned Better Auth behavior, repository behavior and inference. If dashboard handoff needs a **new security protocol/durable model**, stop and split that as a prerequisite rather than improvising it here.

## Trust model

| Data | Owner / rule |
| --- | --- |
| Email/password | transient shared-contract input; never URL/storage/Query/logs |
| Auth session cookie | Auth-origin HttpOnly credential; Better Auth |
| Dashboard session cookie | dashboard-origin HttpOnly credential; existing Platform/BFF ownership |
| OAuth continuation | opaque Better Auth signed control data; preserve exactly |
| OAuth client/scopes | SDK-validated context; safe consent rendering only |
| Dashboard return | untrusted until canonical internal-path validation |
| Admission/account/workspace | existing server-side lifecycle/domain authority |
| Brand assets/tokens | public-safe presentation |
| Errors | mapped safe UI copy; no raw protocol/provider internals |

## Milestone 1 — Canonical Auth sign-in + signup

### Presentation

Adapt the current dashboard login design into an Auth-owned page frame:

```text
VibeEasy brand
context heading
email/password form
inline safe error
primary action
Sign in ↔ Sign up link
```

Match the established logo/wordmark, hierarchy, typography, field/button language, spacing, accessibility and responsive behavior. Reuse semantic brand assets/tokens; do not copy substantial style recipes into multiple apps.

If Auth remains server-rendered, prefer a small Auth-owned renderer/style source. Do not add React/Vite/TanStack Router/Query/Form merely for these pages. If shared code is justified, keep it tiny and browser/Worker-safe (for example brand assets/tokens only).

### Sign-in

Use the same semantic credential contract as dashboard sign-in: email + password, password bytes unchanged, safe field/non-field errors, duplicate-submit protection where applicable, and Task-172 browser security. An already-valid Auth session should continue without redundant credentials when the pinned flow supports it.

OAuth context may say “Sign in to continue to <client>” only from SDK-validated client metadata. Never present raw client ID, callback, state, signature or resource as identity.

### Signup

Implement real Auth-owned signup with:

```text
Email
Password
Create account
Already have an account? Sign in
```

No name and no password confirmation in product UI. If Better Auth internally requires a name, solve that at the authoritative server boundary with a documented deterministic policy rather than inventing a user field.

Reuse/add the canonical signup schema in `@vibeeasy/contracts`; no duplicated email/password policy in page code. Prove admitted signup creates the expected account/personal workspace, unadmitted signup remains denied, existing-email behavior follows current safe policy, and secrets never leak.

### Continuation

Sign in ↔ Sign up must preserve the exact continuation mode.

- Dashboard: preserve only a validated internal return intent.
- OAuth: preserve Better Auth's signed transaction through its supported mechanism. Do not turn it into a generic return URL or custom-sign it.

**Gate:** direct Auth sign-in/signup works; admission is preserved; switching pages retains the correct continuation.

## Milestone 2 — Route dashboard authentication through Auth

Unauthenticated private dashboard entry becomes:

```text
GET dash.vibeeasy.dev/projects/<id>
→ canonical Auth entry
→ sign in OR signup
→ safe server-mediated dashboard-session establishment
→ dash.vibeeasy.dev/projects/<id>
```

No redirect loops during identity refresh, stale cookies or Auth outage. Validate return intent at creation and consumption. Reject absolute/external URLs, `//host`, alternate schemes/hosts/ports, backslash/encoding tricks and fragments unless explicitly supported; fallback to dashboard root.

### Session handoff

Do **not** assume Auth's cookie works on dashboard. Prefer the existing server-side session facade if it already supplies equivalent safe semantics. Otherwise the required design is a narrow server-mediated handoff with these invariants:

- opaque and server generated;
- dashboard-only audience;
- short security-owned lifetime;
- atomic one-time consumption or equivalent replay resistance;
- bound to authenticated account and intended return;
- never browser-readable storage;
- never logs/analytics/referrer;
- expiry/replay/wrong audience/wrong account/tampered return fail closed;
- lost response has safe restart;
- no DB transaction across network calls.

A plain `?token=<session-token>` is prohibited. If these semantics require a new public/durable protocol, **split it into a prerequisite task**.

### Remove duplicate dashboard login

Only after replacement proof:

- remove dashboard credential UI;
- remove `/api/sign-in` BFF only if no supported caller/rollback need remains;
- remove dead auth presentation/tests; retain TanStack Form because other product forms still require it;
- preserve identity checks, private-cache isolation/account fencing and safe auth-unavailable state.

Do not run two advertised login systems indefinitely.

### Sign-out

Define/prove coherent logout. Dashboard sign-out must leave dashboard private state inaccessible and must not create a redirect loop or falsely claim all Auth sessions were revoked. Reuse supported Better Auth/Platform invalidation. If global cross-origin logout needs a new protocol, split it rather than adding iframe/cookie hacks.

**Gate:** fresh browser deep-links to dashboard, authenticates/signs up on Auth, returns to exact safe destination with valid dashboard session, then signs out safely.

## Milestone 3 — New-user MCP flow + consent

Prove in a fresh browser profile:

```text
hosted client authorize
→ Auth sign-in
→ Sign up
→ admitted account creation
→ original signed OAuth transaction resumes
→ consent
→ approve
→ exact registered callback
→ token exchange
→ MCP initialize/list + harmless authorized read
```

Also prove signup ↔ sign-in switching, denied admission, failed credentials/signup, deny/cancel, expired/replayed continuation and already-authenticated Auth user behavior.

Consent uses the same Auth frame but remains an explicit authorization decision. Display validated client name and requested VibeEasy permissions with concise allowlisted descriptions. Unknown/disallowed scopes follow existing fail-closed protocol behavior. Approve is primary; deny is clear and keyboard accessible. Signup/login success never implies consent.

Preserve Task-172 exact redirect, PKCE, resource, scope, Origin/referrer/CSP/no-store and secret exclusions.

## Tests / proof

Use lowest-cost proof plus real browser boundaries:

- Auth integration: signup/sign-in, beta admission, session, OAuth continuation, consent, safe failures.
- Browser: actual rendered Auth forms; no manually injected Origin/Referer as browser proof.
- Dashboard browser: unauthenticated deep link → Auth → return; malformed return rejection; stale/expired/replayed handoff where applicable; logout.
- OAuth browser: sign-in and signup variants through consent.
- Hosted acceptance: fresh Gemini flow after deployment; reuse Task 172/167/35 fixture discipline and record release/config alignment.
- UI: desktop/mobile and keyboard/focus review; no CSS snapshots or pristine-shadcn tests.
- Security: no password, session token, OAuth state/signature/code/verifier or handoff capability in logs, telemetry, storage or Referer.

Run actual current commands after inspection, at minimum affected Auth/control-panel unit/integration/typechecks/builds, architecture/docs checks, then:

```bash
corepack pnpm check
```

Cloud/hosted tests unavailable or skipped are **not** passes.

## Acceptance

- [ ] `auth.vibeeasy.dev` is the canonical interactive sign-in/signup UI for dashboard and OAuth.
- [ ] Auth signup uses email/password only, preserves beta admission and resumes the originating dashboard/OAuth flow.
- [ ] Sign-in ↔ signup preserves a safe dashboard intent or the exact SDK-owned OAuth continuation without leaking protocol state.
- [ ] Dashboard deep links authenticate through Auth and return with a valid host-only dashboard session using a proven server-side handoff; no parent-domain cookie or browser token bridge.
- [ ] Duplicate dashboard credential UI/obsolete sign-in path is removed only after replacement proof.
- [ ] OAuth new-user flow reaches explicit consent and exact client callback; account creation never implies consent.
- [ ] Consent renders only validated client/scope information and remains accessible.
- [ ] Logout behavior is explicitly defined/proven; no redirect loop or false global-session claim.
- [ ] Task-172 OAuth/browser security invariants remain green.
- [ ] Deterministic checks and fresh hosted-client acceptance are recorded; unavailable external proof remains blocked.

## Stop / report

Stop after canonical authentication entry is established. No social providers, password reset, email verification, organization UI, dashboard-shell redesign, Project feature work or production cutover.

Report current/deployed SHAs, chosen session-handoff mechanism and why it is supported, Better Auth pinned-source findings, continuation/replay/expiry model, admission proof, removed duplicate code, browser/hosted evidence, cleanup, docs impact and any split prerequisite/follow-up.
