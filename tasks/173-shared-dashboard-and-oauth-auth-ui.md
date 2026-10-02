# Task 173 — Canonical Auth UI and Unified VibeEasy Authentication Entry

**Priority:** P0 immediately after [172](172-gemini-mcp-browser-oauth-recovery.md). Do not mix this migration into an unresolved Gemini/OAuth failure.

**Prerequisite completed:** [174 — Auth-to-dashboard session handoff](174-auth-to-dashboard-session-handoff.md) implements server-mediated session establishment and proves it with real PostgreSQL and distinct-host browsers. Reuse its authoritative path for this UI migration. Task 173 is complete per human instruction, with local browser proof and a full serial repository-check pass; the completion report below records verification limits. The preflight below preserves the earlier starting state.

## Outcome

Make `auth.vibeeasy.dev` the canonical interactive VibeEasy authentication surface for **sign in, sign up, and OAuth consent**. Dashboard and MCP users see the same account experience, while dashboard continuation and OAuth continuation retain separate, correct security semantics.

```text
                           auth.vibeeasy.dev
                         ┌────────────────────┐
dashboard unauthenticated│ Sign in / Sign up  │
────────────────────────►│                    │
Gemini / Claude / clients│ Sign in / Sign up  │
────────────────────────►│ OAuth consent      │ ← OAuth only
                         └─────────┬──────────┘
                                   │
                              Better Auth
```

Apply [TEMPLATE.md](TEMPLATE.md), root/scoped AGENTS, architecture/code-architecture, [control-panel frontend](../docs/control-panel-frontend.md), configuration, testing and external-dependency-research. Re-read Task 172's landed browser/security behavior before editing.

If dashboard session establishment requires a new token-exchange protocol, durable handoff model, or unsupported Better Auth extension, **stop and split that protocol into a prerequisite** rather than improvising it in UI code.

## Product flows

```text
Dashboard
dash.vibeeasy.dev/<safe-path>
→ auth.vibeeasy.dev/sign-in?<dashboard-continuation>
→ sign in OR sign up
→ supported server-side dashboard-session establishment
→ exact validated dashboard destination

MCP/OAuth
external authorize
→ auth.vibeeasy.dev/sign-in?<SDK-signed-OAuth-continuation>
→ sign in OR sign up
→ auth.vibeeasy.dev/consent
→ Better Auth code
→ exact registered client callback
```

Same credentials/account/UI/Auth authority; **different continuation protocols**. Do not turn the dashboard into an OAuth client merely to authenticate VibeEasy's own frontend unless current architecture proves that is already the supported mechanism.

## Current state

The control panel owns the polished shadcn/Vega login, TanStack Form validation, same-origin `/api/sign-in` BFF and dashboard host-only cookie projection. Auth independently owns Better Auth and hand-written `/sign-in` + `/consent` pages. Better Auth MCP already points OAuth at Auth's pages.

This duplicates authentication UX and makes first-time MCP onboarding awkward. A user connecting VibeEasy from an LLM should be able to create an admitted account without leaving and restarting authorization.

## Locked decisions

1. **Auth owns interactive identity UI.** After migration, dashboard has no separate credential page.
2. **Auth remains OAuth authority.** Better Auth owns OAuth session, signed continuation, client validation, PKCE, consent, code/token exchange and callback.
3. **Dashboard keeps its own origin/session.** Keep dashboard cookies host-only HttpOnly. Never broaden to `.vibeeasy.dev`.
4. **No browser token bridge.** Never put session/bearer credentials in query, fragment, localStorage, postMessage or JS-readable cookies.
5. **Signup exists in both entry modes.** Sign-in ↔ signup preserves the validated original continuation.
6. **Closed-beta admission remains mandatory.** MCP signup cannot bypass admission, personal-workspace lifecycle or account limits.
7. **Do not preemptively create `packages/auth-ui` or `packages/ui`.** Auth owns pages. Extract only genuinely shared, dependency-safe brand assets/tokens/contracts with real consumers.
8. **Keep shadcn/Vega design language.** Adapt the dashboard login design to Auth's runtime; do not pull Router/Query/dashboard shell into Auth solely for three pages.
9. **OAuth state is opaque.** UI never reconstructs/re-signs state/resource/PKCE/signature or collapses repeated signed parameters.
10. **Dashboard return is VibeEasy-only.** External/protocol-relative/alternate-host/port/scheme/encoded-host destinations fail closed to dashboard root.
11. Social login, reset, email verification, organizations and production cutover are out of scope unless already required by the supported flow.
12. Better Auth/session facade remains identity authority; do not build a second auth state machine.

## Research gate

Inspect current:
`apps/auth/src/{pages,options,auth,lifecycle,index}.ts`,
`apps/control-panel/src/worker.ts`,
control-panel auth/routes,
`packages/contracts/src/auth.ts`,
Platform session sign-in/sign-out/identity facade,
pinned Better Auth 1.7.5 source,
and Task 172 final implementation.

Record, from code/source rather than assumption:

- authoritative Auth cookie/session after sign-in/signup;
- whether Platform already safely establishes/projects a dashboard host-only session after Auth authentication;
- supported Better Auth mechanism for preserving OAuth continuation across sign-in ↔ signup;
- lifecycle hook enforcing beta admission;
- current cross-origin sign-out semantics;
- behavior when Auth and dashboard session states disagree;
- exact Task-172 Origin/referrer/CSP/no-store rules;
- dependency-safe current brand/token owners.

Separate documented guarantee, pinned-library behavior, repository behavior and inference.

## Trust model

| Value | Owner/treatment |
| --- | --- |
| email/password | transient shared-contract input; never URL/storage/log/Query |
| Auth cookie | Auth-origin HttpOnly; Better Auth |
| dashboard cookie | dashboard-origin HttpOnly; existing facade |
| OAuth continuation | opaque SDK control data |
| client/scopes | SDK-validated context; safe resolved values only |
| dashboard return | untrusted until canonical validation |
| admission/account/workspace | existing durable server authority |
| errors | safe mapped copy; raw protocol/provider detail stays server-side |

## Milestone 1 — Canonical Auth sign-in + signup

Create one Auth-owned presentation:

```text
AuthPageFrame
├── VibeEasy brand
├── context heading
├── credential form
├── safe inline errors
└── Sign in ↔ Sign up
```

Use the existing control-panel login as the visual reference: logo/wordmark, hierarchy, typography, field/button language, spacing, responsive and accessible states. If Auth is server-rendered, keep it server-rendered unless a real requirement justifies another runtime. Do not add React/Vite/TanStack merely for these pages.

**Sign in:** email + password, shared credential semantics, exact password bytes, safe errors, duplicate-submit protection where applicable, Task-172 browser headers/security intact. Existing valid Auth session should continue without redundant credentials when safely supported. OAuth copy may identify only an SDK-validated client display name—never raw client ID/redirect/state/signature/resource.

**Sign up:** email + password, **no name and no password confirmation in UI**. If Better Auth internally requires name, resolve it at the authoritative server boundary with a documented deterministic policy, not an unwanted user field. Reuse/add canonical `@vibeeasy/contracts` signup schema; no copied email/password rules.

Prove admitted signup creates expected account/personal workspace; non-admitted signup fails from dashboard and MCP; existing-email behavior follows current non-enumeration policy; credentials never leak.

**Continuation switching:** dashboard mode retains only validated internal destination. OAuth mode retains Better Auth's signed transaction through a supported mechanism. Do not create a parallel VibeEasy OAuth-signature protocol.

**Gate:** direct Auth sign-in/signup works and switching pages preserves the correct continuation.

## Milestone 2 — Dashboard authenticates through Auth

Unauthenticated private dashboard entry becomes:

```text
dash deep link
→ canonical Auth sign-in/signup
→ supported server-side session establishment
→ same validated dash deep link
```

No redirect loops during identity refresh, Auth outage, stale or mismatched cookies. Auth outage yields recoverable UI.

Return destination must be relative/canonical or a server-side opaque intent. Validate at creation and consumption. Reject absolute external URLs, `//host`, alternate schemes/hosts/ports, backslash/encoding tricks and unsupported fragments.

**Do not assume Auth cookie works on dashboard.** Research the current facade first. If handoff is needed, desired shape is:

```text
Auth proves identity server-side
→ narrow one-time server-mediated handoff / existing facade
→ dashboard/Platform validates server-side
→ dashboard sets its own host-only HttpOnly cookie
→ handoff consumed/expires
→ validated redirect
```

Reuse an existing equivalent. If a new protocol/model is required, split it. Any handoff must be audience/account-bound, short-lived under a canonical security constant, replay-resistant/atomically consumed, server-generated, absent from client-readable persistence/logs/referrers, and safe on lost response/retry. Wrong audience/account, expiry, replay or modified destination fails closed. A plain `?token=<session-token>` is prohibited.

After browser proof, remove the duplicate dashboard credential page/form and dead presentation. Remove `/api/sign-in` only when no supported caller/rollback need remains. Preserve identity, private-cache isolation, account-switch fencing and auth-unavailable recovery. TanStack Form remains the frontend form standard even if the old login form disappears.

Define sign-out truthfully. Dashboard sign-out must remove private dashboard access without redirect loops. Reuse supported Auth/Platform invalidation; if truly global logout needs another protocol, split it rather than claiming it solved.

**Gate:** fresh browser deep-link → Auth sign-in/signup → exact safe dashboard return with valid dashboard session → sign-out.

## Milestone 3 — MCP signup + consent continuity

Prove a fresh hosted-client path:

```text
hosted authorize
→ Auth sign-in
→ Sign up
→ admitted account
→ original signed OAuth transaction
→ consent
→ approve
→ exact callback
→ token exchange
→ MCP initialize/list tools
→ harmless authorized read
```

Also prove sign-up ↔ sign-in switching preserves OAuth transaction; denied admission never reaches consent; failures do not mutate authorization input; deny follows SDK behavior; expired/replayed continuation fails safely; valid Auth session avoids redundant credentials when supported.

Signup success never implies consent. MCP client never receives VibeEasy credentials.

Consent uses the same Auth frame and shows validated client display name plus requested permissions from one allowlisted scope-description mapping. Unknown/disallowed scopes fail closed. Approve and Deny are explicit, keyboard accessible. Preserve Task-172 no-store, anti-frame, Origin/referrer/CSP/callback policy.

## Race/recovery

Document before coding:

- server session/account state is authoritative, never UI booleans;
- signup concurrency follows existing Auth/DB uniqueness/lifecycle semantics;
- OAuth expiry/replay stays SDK-owned;
- any dashboard handoff has explicit atomic/replay semantics;
- lost response after account/session creation is inspected via authoritative session state, not blind duplicate signup;
- navigation/cancellation is not rollback;
- cross-origin session mismatch fails closed and can restart;
- no remote call inside DB transaction.

## Proof

Use existing runners and finish with `corepack pnpm check`. Reuse real Playwright/browser infrastructure; request-only tests are insufficient for redirects/cookies/forms. Do not inject Origin/Referer.

Required deterministic journeys:

1. dashboard deep link → Auth sign-in → exact return;
2. dashboard deep link → Auth signup → exact return;
3. sign-in ↔ signup retains safe dashboard return;
4. malicious external return fails closed;
5. OAuth sign-in → consent → callback;
6. OAuth sign-in → signup → consent → callback;
7. OAuth signup/sign-in switching retains signed continuation;
8. denied admission reaches neither private dashboard nor consent;
9. session mismatch/expiry recovers safely;
10. sign-out removes dashboard private access.

Use synthetic OAuth clients in deterministic tests; never commit live state/challenge/secrets. Run fresh hosted Gemini acceptance after deployment when available and report separately; unavailable external acceptance is not a pass. Review Auth sign-in/signup/consent and dashboard transition at desktop/mobile widths with keyboard accessibility.

## Migration order

```text
1. canonical Auth sign-in/signup proven
2. dashboard safe return/session establishment proven
3. OAuth signup continuation proven
4. switch dashboard entry to Auth
5. remove obsolete dashboard credential UI/BFF path
```

Replacement precedes deletion. No hidden dual-login steady state or runtime toggle unless operations genuinely require one. Update active architecture, auth/control-panel/local-development/onboarding/testing docs; preserve completed-task history.

## Acceptance

- [x] Auth origin is the sole user-facing sign-in/signup surface for dashboard and MCP/OAuth.
- [x] Sign-in/signup use established VibeEasy design; signup has only email/password.
- [x] Dashboard and OAuth continuations cannot be confused or abused as open redirects.
- [x] Dashboard/Auth cookies remain host-only HttpOnly; no browser-visible token bridge.
- [x] Any dashboard handoff reuses a supported owner or is split before implementation; replay/expiry/audience behavior is proven.
- [x] Beta admission/personal-workspace lifecycle is identical regardless of entry source.
- [x] OAuth signup resumes the original signed transaction and still requires explicit consent.
- [x] Consent renders only validated client/scope context and retains Task-172 security policy.
- [x] Duplicate dashboard credential UI/path is removed only after replacement proof.
- [x] Deep-link, signup, OAuth, denial, mismatch, logout and malicious-return browser journeys pass.
- [x] Full repository checks pass with workspace concurrency one; hosted Gemini evidence is recorded separately as not performed. Default parallel reliability remains Task 175.

Stop after canonical auth entry is complete. No social auth/reset, dashboard redesign, Project work or production cutover.

## Pre-implementation research gate — 2026-10-01

Reviewed `30d42ef` on `fix-gemini-mcp-auth`. Preserved the operator's existing Task-172 completion mark in the queue; its hosted read/scope evidence remains pending. No runtime code or completed-task record changed.

- Repository behavior: dashboard `/api/sign-in` → Platform `/session/sign-in` → Better Auth `/api/auth/sign-in/email` projects returned Set-Cookie headers onto the dashboard origin. `/session/current` and `BetterAuthSessionVerifier` forward only credentials already present on the requesting origin. Neither can retrieve the browser's Auth-origin host-only cookie. There is no handoff intent, issue/redeem endpoint or configured one-time-token plugin. An Auth-page sign-in therefore cannot establish a fresh dashboard cookie through the current facade.
- Admission/personal Workspace authority remains `createAdmissionLifecycleHooks`; session creation checks admission and converges the Workspace. Current dashboard sign-out revokes its forwarded Better Auth session and clears its local cookie; it does not clear the separate Auth-origin browser cookie. Shared-session versus separate-session behavior must be proven by the prerequisite, not inferred from host-only cookie scope.
- Documented upstream mechanism: [Better Auth one-time-token](https://better-auth.com/docs/plugins/one-time-token) supports cross-domain session verification. [Cookie documentation](https://better-auth.com/docs/concepts/cookies) explains cookie scope; parent-domain sharing remains prohibited here. [Release 1.7.5](https://github.com/better-auth/better-auth/releases/tag/v1.7.5) and installed 1.7.5 source were checked.
- Pinned implementation: the optional plugin stores a reference to the existing session, consumes a verification value, finds that session and calls `setSessionCookie` unless disabled. Its bare input is only a token; it supplies no dashboard destination/audience/browser-intent binding. The internal adapter uses `consumeOne` within its verification-consumption transaction; real PostgreSQL concurrency proof is still required. This is a candidate SDK building block, not an already implemented VibeEasy handoff or observed browser pass.
- Task consequence: the explicit instruction to stop and split a new handoff protocol applies. Task 174 owns the missing prerequisite. No UI milestone was started and no unsafe cookie/token bridge was added. Task 173's full checks and browser/provider acceptance have not run for this preflight-only queue change.

Docs impact: task sequencing/research only; active runtime architecture remains accurate and unchanged.

## Completion report — 2026-10-01

Marked complete at the human’s explicit request after the full serial repository check and real local browser proof. Default parallel reliability remains assigned to Task 175; no hosted acceptance is claimed.

Implemented:
- Auth owns native sign-in/signup and consent presentation. Signup asks only for email/password. Sign-in/signup switching preserves either the server-owned dashboard intent or the exact opaque SDK-signed OAuth query.
- Per the human's explicit request, Auth renders the actual dashboard React/shadcn Vega components. `packages/ui` owns the existing primitives, layout, theme, Inter font and exact branding, with real Auth/dashboard consumers and a presentation-only architecture check. Auth uses React server rendering with no hydration or credential JavaScript.
- Unauthenticated dashboard visits automatically submit the same-origin handoff POST, without an intermediary login button. `/signup` automatically opens Auth signup. The duplicate dashboard credential components and `/api/sign-in` are removed after replacement browser proof.

Engineering evidence:
- authoritative path reused: canonical contracts → native Auth routes → existing Better Auth lifecycle/session APIs; dashboard → existing Platform session facade → Task-174 `DashboardHandoffService`. No new handoff protocol or authentication authority.
- invariants/atomicity/concurrency model: PostgreSQL account/session state remains authoritative. Existing lifecycle constraints converge personal Workspaces; SDK owns OAuth signatures/expiry/consent. Task-174's atomic intent consumption, browser/account/audience binding and expiry are retained. React StrictMode starts one native handoff per mount; outages remain recoverable without automatic retries. Navigation is not rollback.
- config/constant ownership: existing canonical handoff constants and form limits are reused. The local environment's Auth origin changes to `127.0.0.1:8788`, aligning local Auth/dashboard cookies while isolating them from the cloud-backed `localhost` profile. Hosted cookie scope is unchanged. No new secrets or runtime knobs.
- applicable contract/frontend/developer rules and proof: shared credential schemas, native same-origin forms, private Query/account fencing, server-owned safe returns, keyboard/mobile browser proof, stale-asset build verification and shared-package architecture checks. Auth imports no dashboard Router/Query/business state.
- shortcuts explicitly avoided: no approximate CSS reimplementation, copied semantic validation, parent-domain cookies, browser token bridge, reconstructed OAuth state, direct provider calls from UI, parallel-test timeout increases or weakened assertions.

Research:
- Checked [Better Auth email/password](https://www.better-auth.com/docs/authentication/email-password), [OAuth provider](https://www.better-auth.com/docs/plugins/oauth-provider), [cookies](https://www.better-auth.com/docs/concepts/cookies), [1.7.5 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.5) and installed MCP/OAuth/lifecycle source. The supported prelogin client endpoint verifies signature/expiry; `allowPublicClientPrelogin` enables it. Sign-up receives the unchanged `oauth_query`; SDK post-login behavior continues authorization and still requires consent. Better Auth internally requires a name, so the server supplies the fixed non-identifying default “VibeEasy user”. Admission and Workspace creation remain existing lifecycle behavior.
- Checked [React static rendering](https://react.dev/reference/react-dom/server/renderToStaticMarkup), [Base UI quickstart](https://base-ui.com/react/overview/quick-start), [Tailwind source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files), Cloudflare Workers best practices and Wrangler documentation against installed types/source. Actual shared components work with server rendering; explicit Tailwind sources and deterministic asset ordering allow a checked static stylesheet/font bundle without browser scripts. These are pinned-source/local-runtime observations, not hosted interoperability evidence.

Tests:
- Real Auth/OAuth/dashboard browser runner: 2 files, 7 tests passed, including admitted MCP signup → explicit consent → callback/token exchange → modern/legacy MCP initialization/tool discovery/authorized Project read and write-scope denial.
- Real local workerd Auth/Platform/React dashboard smoke passed at desktop/mobile widths after automatic navigation and local host isolation changes. Auth desktop/mobile screenshots were reviewed after fonts/transitions settled.
- Focused dashboard suite: 6 files, 50 tests passed after automatic entry; added cookie-rejection regression and StrictMode single-submission assertion subsequently passed in the focused 2-file/21-test run.
- Final `pnpm_config_workspace_concurrency=1 corepack pnpm check` passed (exit 0), including typecheck, all deterministic suites, dashboard build, live D1, conventions, architecture, lint, docs, configuration scan and Sandbox reproducibility. Earlier default parallel checks reproduced short async UI wait failures under workspace load; Task 175 owns diagnosis. Permission for another final default-parallel rerun was declined, so no new default result is claimed. An earlier serial attempt collided with this session's local Auth server on port 8788; servers were stopped before the final rerun. No assertions or timeouts were weakened.

Failure/recovery evidence:
- Distinct-host browsers with real PostgreSQL prove denied signup, safe error redisplay, exact dashboard destination, malicious returns, foreign browsers, account mismatch, expired intent, replay, Auth outage, deliberately dropped committed redemption response and logout.
- OAuth browser/source tests preserve long state and repeated signed parameters across sign-in/signup. Tampered and expired SDK envelopes fail closed; invalid/denied signup produces no authenticated account path. Native browser requests retain real Origin/Referer behavior.
- Worker tests retain fail-closed rejection of broad/non-HttpOnly/insecure projected cookies at the new redemption boundary. Existing identity refresh/cache cancellation/account-switch isolation remains tested. No automatic retry of committed signup/redemption was added.

Provider/cloud/AX evidence:
- Local PostgreSQL, actual Better Auth, Chromium and workerd paths passed. Only the unused Sandbox adapter is substituted in the isolated browser runner. At implementation completion no hosted deployment or fresh hosted Gemini acceptance had been performed. The later authorized rollout is recorded below; fresh hosted Gemini acceptance remains unperformed. The synthetic OAuth journey reaches actual authorized MCP reads locally.

Docs impact:
- Updated active architecture/code-architecture, frontend, configuration, testing and local-development docs for Auth ownership, actual shared Vega source, automatic dashboard entry, deterministic UI assets and local cookie host isolation. Completed Tasks 172/174 remain historical records.

Deviations from task:
- The human explicitly requested React/shadcn and exact existing UI reuse, overriding the task's default against adding React/shared UI. The extraction is limited to existing presentation with two real consumers; Auth remains server-rendered.
- The human requested automatic dashboard navigation, replacing the initially explicit fieldless Continue action. Server failure pages and identity-outage recovery retain explicit restart behavior.
- Local Auth host alignment was required by the unchanged local browser cookie-isolation invariant; no hosted authentication topology change.

Follow-ups intentionally not done:
- Task 175's default parallel-check reliability diagnosis, fresh hosted Gemini acceptance, social login/reset/email verification, production cutover and unrelated Project work.

## Authorized development rollout — 2026-10-01

The human requested deployment after completion. Committed Drizzle migrations were applied to the development database using its OpenTofu-owned connection output without printing credentials. `corepack pnpm deploy:development` succeeded for Auth, Platform, preview ingress and the beta dashboard.

Deployed Cloudflare version IDs:
- Auth `auth-dev`: `11e3fb35-bb27-42d9-ae36-f62462f06c37`.
- Platform `api-dev`: `73d6e687-d0a8-4720-b158-caddafe33e9d`.
- Preview `sandbox-dev`: `7cc9d371-6f93-4bd3-94f3-0d0d7e854274`.
- Dashboard `dash-dev`: `af063f23-1443-4326-94be-5219ded192f6`.

Deployment used the verified working-tree implementation. Auth/Platform generated release metadata retained `7d8c4ee01b337def55c0318e83a3cc57b2f99e85`; the deployed version IDs above identify the actual artifacts. The implementation was subsequently observed committed as `84c49c0`; no deployment claim is inferred from the release metadata alone.

A fresh Chromium browser against `https://dash.vibeeasy.dev` and `https://auth-dev.vibeeasy.dev` passed automatic dashboard deep-link → Auth, sign-in/signup switching with the same intent, admitted signup/personal Workspace, exact `/getting-started?assistant=gemini` return, Secure HttpOnly host-only cookies on both HTTPS hosts, logout/revoked dashboard identity, subsequent sign-in and another logout. The temporary admitted account, admission and owned Workspace were removed. No credentials, cookies or signed continuation URLs were reported. Fresh hosted Gemini OAuth/MCP acceptance remains separate and unperformed.
