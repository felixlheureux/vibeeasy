# Task 267 — Dashboard Account and Appearance Foundation

**Status:** Complete — email-only Account, existing-theme Appearance, real local Chromium and the 26-task/1,641-test deterministic gate passed (2026-10-06). No deployment.

**Priority:** P0 — closed-beta account foundation.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** [266 — Ongoing Guide and Prompt Recipes](266-dashboard-guide-and-prompt-recipes.md), current Better Auth session facade, and existing next-themes appearance support.

**Successor:** [268 — Dashboard Security Basics](268-dashboard-security-basics.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: give beta users a real Account area with truthful account identity and move Appearance into that account-owned model
[x] one minimal read-only account contract
[x] one Account/Appearance Router surface
[x] existing theme owner reused
[x] <=3 milestones
[x] no security mutation work
~~~

# Engineering-quality gate — mandatory before coding

## A. Current authoritative paths

Better Auth session already contains the authenticated user email server-side.

Current dashboard identity is intentionally minimal:

~~~text
/api/identity
→ Platform /v1/control-panel/identity
→ ControlPanelIdentitySchema
→ authenticated + opaque accountScope only
~~~

Do not widen the global identity resource with email/name merely to build Account UI.

Appearance currently uses next-themes through ThemeChoice with Light / Dark / System.

## B. Account contract — locked

Add one separate minimal canonical resource:

~~~text
ControlPanelAccount
{
  email: string
}
~~~

Preferred path:

~~~text
Platform GET /v1/control-panel/account
Dashboard GET /api/account
~~~

Derive it through the existing authenticated Better Auth session boundary. Do not query auth tables directly from the dashboard Worker.

Never expose Better Auth user ID, session ID/token, accountScope or provider account data.

## C. Why email only

Current signup stores a fixed placeholder name: VibeEasy user. That is not meaningful profile data.

Do not invent editable display name, avatar, bio, username, company, phone or timezone fields.

Email is read-only in this task. Changing email requires a verified auth flow and is post-beta unless separately requested.

## D. Routes and information architecture

Add:

~~~text
/account
/account/appearance
~~~

Task 267 account menu may show the signed-in email plus Account, Appearance and Sign out. Do not add Security until Task 268 exists.

/account shows a compact read-only email setting and concise explanation. No internal IDs.

/account/appearance moves/reuses the existing Light / Dark / System choice. Do not create a second theme store or server-persisted theme.

## E. Visual direction

Use a compact settings layout: readable width, setting rows, subtle separators, small supporting copy. Avoid giant cards, hero headings, fake avatar/profile chrome, and Coming soon placeholders.

Preserve Vega/shadcn visual language.

## F. State ownership

~~~text
account email → scoped TanStack Query
theme → existing next-themes
account subsection → TanStack Router
sign-out → existing auth mutation
~~~

No email copy in Zustand/localStorage.

Account Query must obey existing authenticated private-cache teardown on logout/account replacement.

## G. Trust/privacy boundary

Email is PII.

~~~text
no shared/public caching
no logs/telemetry
no Sentry user context later
no anonymous exposure
no provider forwarding beyond existing auth/session boundary
~~~

Dashboard BFF forwards only the required host-scoped session credential to the exact Platform account read.

## H. Loading/error UX

~~~text
pending → compact skeleton
401 → existing expired-session flow
5xx → inline safe retry
success → email
~~~

Appearance changes have immediate visible selected state; no toast is required.

# Prohibited shortcuts

~~~text
Do not extend ControlPanelIdentitySchema with email/name
Do not read Better Auth database tables from dashboard Worker
Do not expose Better Auth user/session IDs
Do not add editable fake display name
Do not add email-change UI
Do not add Security dead link
Do not create server-persisted theme setting
Do not create a second theme owner
Do not store email in localStorage/Zustand
~~~

## Goal

Give beta users a compact Account area that truthfully shows their signed-in email and owns the existing Light/Dark/System appearance preference without exposing internal identity data.

## Why now

After Task 265 removes the sidebar, account utilities need a durable product home. Account identity and appearance are expected basics and can be implemented without expanding auth semantics.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
discussions/dashboard-ui-ux-foundation.md
tasks/CLOSED_BETA.md
tasks/265-compact-top-navigation-dashboard-shell.md
packages/contracts/src/auth.ts
apps/platform/src/http/control-panel-identity.ts
apps/platform/src/http/session-facade.ts
apps/control-panel/src/features/auth/**
apps/control-panel/src/components/shell/theme-choice.tsx
apps/control-panel/src/lib/query/isolation.ts
~~~

## Locked decisions

~~~text
separate Account resource; do not widen identity cache resource
Account exposes email only
email read-only
no meaningful profile name yet
appearance reuses next-themes
routes = /account and /account/appearance
no Security route until Task 268
~~~

## Scope

### Expected to change

~~~text
canonical account response schema
Platform authenticated account read
dashboard explicit /api/account BFF mapping
Account query/route/page
Appearance route/page
Task-265 account menu integration
focused account/cache/UI tests
~~~

### May change if required

~~~text
one account feature folder
shared compact settings layout
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
Better Auth configuration
password/session mutation behavior
email-change behavior
2FA
MCP/OAuth authorization
Project features
~~~

# Engineering proof obligations

~~~text
authenticated account → /api/account returns email only and no internal identity
anonymous/expired session → account read fails closed
account replacement → prior email never paints into new account
logout → account query removed with private cache
Account/Appearance routes → reachable from account menu
Appearance → reuses existing Light/Dark/System preference
mobile/desktop → settings remain compact and readable
~~~

## Implementation playbook

### Milestone 1 — minimal account read

Add canonical account schema and exact Platform/BFF path with private-cache tests.

### Milestone 2 — Account/Appearance routes

Build compact settings layout and move existing appearance choice into its permanent route.

### Milestone 3 — shell/browser proof

Integrate account-menu destinations and verify logout/account switch/light-dark/mobile behavior.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

# Acceptance criteria

- [x] Account uses a separate minimal authenticated resource exposing email only;
- [x] global identity contract remains PII-minimal;
- [x] /account and /account/appearance are accessible from the account menu;
- [x] no fake profile/name/email-change functionality is introduced;
- [x] Light/Dark/System uses the existing theme owner;
- [x] private account state is isolated across logout/account replacement;
- [x] desktop/mobile/accessibility/browser proof passes;
- [x] full gate passes.

# Stop condition

Stop when Account and Appearance are real, compact beta surfaces. Task 268 owns password/session security.

# Non-goals

~~~text
No editable profile
No avatar
No email change
No password/session mutations
No 2FA
No account deletion
~~~

# Completion report

Append:

~~~text
Implemented:
Account contract:
PII/trust evidence:
Account route:
Appearance route:
Cache/session isolation:
Browser/accessibility evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 268 Security
~~~

## Completion — 2026-10-06

Implemented: Separate read-only Account resource, compact Account/Appearance routes, account-menu destinations and shared settings navigation. No profile editor, placeholder name, email mutation or Security destination.

Account contract: `ControlPanelAccountSchema` projects `{ email }` only. Platform `GET /v1/control-panel/account` uses the existing Better Auth session capability; dashboard `GET /api/account` explicitly maps that read. The global identity resource remains unchanged and PII-minimal. No schema migration or Auth configuration change.

PII/trust evidence: Auth remains identity truth. The BFF forwards only the session cookie to the exact Platform resource, propagates cancellation, ignores caller authorization/control headers and query parameters, and strips internal fields/provider headers/cookies. Successful and failed BFF responses are no-store. The shared Auth decoder bounds bytes before JSON parsing and replaces malformed-response causes with fixed safe errors. Email is not stored in browser storage or telemetry. Anonymous, expired, invalid, malformed, oversized and unavailable responses fail closed.

Account route: `/account` displays read-only email, compact loading skeleton, safe inline retry and the existing expired-session flow. There are no editable identity fields or internal IDs.

Appearance route: `/account/appearance` reuses `ThemeChoice`, the existing next-themes provider and `vibeeasy-appearance` preference. Native labelled Light/Dark/System radios immediately show selection. The Account link matches exactly so only the selected settings destination has `aria-current=page`.

Cache/session isolation: Account uses a canonical private key containing the verified account scope, consumes its AbortSignal and inherits established freshness/retention. Existing teardown cancels/removes Account with all private queries. DOM tests prove delayed old-account reads cannot paint into the replacement account; Query teardown proves removed old-scope results cannot reappear. Real sessions prove logout rejection and A→logout→B isolation.

Browser/accessibility evidence: The actual local dashboard→BFF→Platform→Auth→PostgreSQL journey passed with owned fixture cleanup. Account and Appearance work at 1280×720, 375×812 and 640×360 reflow widths. Keyboard menu navigation, content focus, labelled radios, selected-route semantics, no horizontal overflow and settings text contrast ≥4.5:1 passed in Chromium. System preference, reload persistence and cross-tab theme updates passed through the real theme owner. Resting screenshots were reviewed after observing actual theme/route CSS settlement; no arbitrary sleep or timeout increase. Session artifacts: `/tmp/task267-account-{1280,375,640}.png`, `/tmp/task267-appearance-{1280,375,640}.png`, `/tmp/task267-browser5.log`.

Research: Checked current official [Better Auth session usage](https://better-auth.com/docs/basic-usage), [next-themes documentation](https://github.com/pacocoursey/next-themes) and [Cloudflare Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) against existing code/configuration and pinned Better Auth 1.7.7 session source. The supported session and theme mechanisms remain valid; no new identity/theme owner or provider behavior was invented. Local browser/workerd proof is observed behavior, not hosted acceptance.

Tests: Contracts 53/53; Platform unit 557/557, PostgreSQL integration 420/420, workerd 63/63 and CLI runtime 8/8; dashboard 148/148, typecheck and production build passed. Final `corepack pnpm check` passed all 26 tasks and 1,641 tests with cache disabled (`/tmp/task267-check4.log`). Architecture, documentation, lint, configuration, starter live-D1 and Sandbox parity checks passed. `git diff --check` passed. No deployment or external-provider suite was required or performed.

Evidence corrections: Initial sandboxed local networking/Docker access failed preflight; validation subsequently used authorized local runtime access. Initial implementation checks caught a missing schema export, Worker decoder options, unsupported DOM matchers and two test callback lint errors; all were corrected. The added browser contrast evaluator initially failed because serialized nested-function instrumentation referenced `__name`; the evaluator now uses directly serialized map callbacks. Its first resting-color assertion observed the selected link’s intentional hover color, so final measurement moves the pointer outside the setting and observes the actual requested theme and resting CSS. All original clocks remain unchanged. An earlier full gate’s starter proof reached the running dashboard on its fixed port 5173 (health 200, seed 404); after the browser journey, only the owned launcher was stopped and the unchanged starter/full gate passed. Earlier evidence remains in `/tmp/task267-check{,2,3}.log` and `/tmp/task267-browser{2,4}.log`; no unrelated runtime root-cause claim.

Docs impact: Updated `docs/architecture.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/control-panel-frontend.md` and `docs/testing.md` for the separate Account boundary, email privacy/cache lifetime, decoder bounds, settings routes and browser/listener ownership proof.

Deviations: None. Email is displayed on Account only; the optional email label in the menu was unnecessary.

Follow-ups intentionally not done:
- Task 268 Security: password change and sign-out-other-sessions.
- Editable profile, avatar, email change, 2FA, session inventory and account deletion.
