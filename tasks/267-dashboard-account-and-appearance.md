# Task 267 — Dashboard Account and Appearance Foundation

**Status:** Queued — execute after Task 266.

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

- [ ] Account uses a separate minimal authenticated resource exposing email only;
- [ ] global identity contract remains PII-minimal;
- [ ] /account and /account/appearance are accessible from the account menu;
- [ ] no fake profile/name/email-change functionality is introduced;
- [ ] Light/Dark/System uses the existing theme owner;
- [ ] private account state is isolated across logout/account replacement;
- [ ] desktop/mobile/accessibility/browser proof passes;
- [ ] full gate passes.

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