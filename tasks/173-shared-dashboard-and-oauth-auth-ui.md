# Task 173 — Shared Dashboard and OAuth Auth Presentation

**Priority:** P0 follow-up after [172](172-gemini-mcp-browser-oauth-recovery.md); do not block the OAuth repair.

## Goal

Give dashboard sign-in and MCP OAuth sign-in/consent one coherent VibeEasy authentication experience while preserving Auth as the OAuth authorization-server origin and the dashboard as the human control-panel origin.

Follow [TEMPLATE.md](TEMPLATE.md), root/scoped AGENTS, [architecture](../docs/architecture.md), [control-panel frontend](../docs/control-panel-frontend.md), [testing](../docs/testing.md), and current Better Auth/MCP documentation. One presentation/ownership outcome; split any protocol change discovered during implementation back into an auth task.

## Why / current state

The dashboard already has the selected shadcn/Vega login presentation and native same-origin sign-in adapter. MCP authorization intentionally uses Better Auth's configured `loginPage: "/sign-in"` and `consentPage: "/consent"` on the Auth origin. The current Auth pages are standalone hand-written HTML/CSS. Task 172 owns browser correctness and hosted Gemini interoperability; this task starts only after that path is green.

A second-looking login is poor product UX, but redirecting OAuth to the generic dashboard login would couple two origins, cookie lifetimes and continuation protocols. The target is **one visual/authentication experience, two correct transport adapters**.

## Locked decisions

- Keep OAuth `/sign-in` and `/consent` on the configured Auth issuer/origin. Auth owns OAuth session cookies, signed continuation, client lookup, consent and callback. Do not share parent-domain cookies or put OAuth state/token material in dashboard storage/query state.
- Reuse the control panel's VibeEasy brand direction and login composition. Do not duplicate the entire dashboard application, Router/Query stack or authenticated shell in Auth merely for two authorization pages.
- Share presentation only where it is genuinely cross-runtime and dependency-safe. No browser-only imports, Worker/provider/DB imports, global singleton state or second design-system package.
- Keep the selected shadcn design language. Adapt source into the correct owner; no iframe, cross-origin form target, external redirect broker or hidden dashboard login.
- OAuth protocol fields remain SDK-owned and opaque. Presentation must not parse/reconstruct signed state, client secrets, PKCE or callback URLs.
- Consent is not a generic dashboard dialog: it must display the SDK-resolved client identity and exact approved/requested scopes truthfully, with explicit approve/deny actions.
- Task 172's origin/CSRF/CSP/no-store policy remains authoritative. Visual reuse must not weaken it.

## Ownership decision before coding

Inspect the actual current control-panel auth components, brand assets/tokens, Auth page renderer and build/dependency boundaries. Choose the smallest ownership model that avoids drift:

1. **Preferred when practical:** a tiny browser/Worker-safe shared auth-presentation module/package containing only deterministic markup/component composition, brand asset references/tokens and copy primitives needed by both surfaces; each app owns its transport/form behavior.
2. **Otherwise:** keep two thin adapters with one small shared brand/theme source and explicit source-level composition parity. Do not create a broad UI package solely for two screens.

Do not move TanStack Form into the Auth Worker unless Auth is intentionally rendered as the existing React frontend through a reviewed architecture change. Dashboard login keeps TanStack Form because it is an application form; Auth's OAuth native form may remain server-rendered if that is the smallest secure path. Shared presentation does not mean identical runtime implementation.

## Milestone 1 — Shared visual foundation

Map the dashboard login's actual structure, logo/wordmark, spacing, field/button treatments, typography, responsive behavior and error presentation to a minimal reusable auth-page design. Reuse the current brand assets and semantic tokens rather than copying gradient/font literals across apps.

If shared React/shadcn source would pull Vite/browser dependencies into Auth, do not force it. Extract only dependency-safe assets/tokens/markup helpers or render equivalent server-owned HTML from a single small style source. Preserve CSP: no remote fonts/scripts, inline script, unsafe cross-origin assets or broad style/network allowances merely to look identical.

Auth sign-in should visually match dashboard login while retaining its OAuth-specific continuation. Show a concise context such as “Sign in to continue to <client>” only when the client name is obtained through the SDK-validated flow; otherwise use generic VibeEasy wording. Never render raw client IDs, redirect URLs, state or signatures as user-facing identity.

Use the current UI guideline: coherent shadcn/Vega language, reusable decisions, normal contextual layout freedom, accessible labels/errors and mobile behavior. This is not a byte-for-byte CSS-copy requirement.

**Gate:** dashboard and Auth login are recognizably one VibeEasy product at desktop/mobile sizes, with no transport/security ownership moved.

## Milestone 2 — Consent presentation and drift proof

Bring consent into the same auth-page frame. Keep client name, requested scopes and approve/deny semantics server/SDK-owned. Translate known VibeEasy scopes into concise human descriptions through one allowlisted mapping; retain the exact scope value accessibly when useful for technical clarity. Unknown/disallowed scopes must follow existing fail-closed protocol behavior, not be prettified into approval.

Approve is the primary action; deny remains obvious and keyboard accessible. Preserve no-store, anti-framing, referrer/origin and callback policy from Task 172. Failed/expired authorization gives a safe restart message rather than a raw protocol dump.

Add focused presentation/contract tests for both adapters: shared brand/layout source is consumed where intended; dashboard login still uses its real TanStack Form/contract path; Auth forms still post to their own origin with opaque continuation; consent renders safe client/scope data; no OAuth secrets/state appear in logs or unrelated browser state. Avoid CSS snapshots and testing pristine shadcn primitives. Review actual browser screenshots manually at representative desktop/mobile widths.

## Verification

Run the actual current commands, at minimum affected Auth/control-panel tests/typechecks/build, architecture/docs checks and `corepack pnpm check`. Reuse Task 172's browser OAuth journey to prove presentation did not break protocol behavior; do not require live Gemini for every deterministic UI test. Run one hosted-client acceptance after deployment when credentials/access are available and report it separately.

## Acceptance

- [ ] Dashboard and MCP OAuth sign-in use one coherent VibeEasy visual language without redirecting OAuth authentication authority to the dashboard.
- [ ] Shared presentation has the smallest dependency-safe owner; no duplicated substantial style recipe or new broad design-system framework.
- [ ] Dashboard keeps TanStack Form/shared credential contracts; Auth keeps SDK continuation/consent/cookie ownership.
- [ ] Consent clearly identifies the validated client and requested VibeEasy permissions with accessible approve/deny actions.
- [ ] CSP/no-store/origin/referrer/cookie protections and hosted-client OAuth flow remain green.
- [ ] Focused tests plus desktop/mobile browser review prove the result; blocked hosted acceptance is reported, not treated as a pass.

Stop after auth presentation is coherent. No OAuth protocol redesign, signup/social-login implementation, dashboard-shell redesign, Project feature work or production cutover.
