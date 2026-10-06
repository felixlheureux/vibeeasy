# Task 268 — Dashboard Security Basics

**Status:** Queued — execute after Task 267.

**Priority:** P0 — closed-beta account security.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** [267 — Dashboard Account and Appearance Foundation](267-dashboard-account-and-appearance.md), existing Better Auth email/password sessions, and the Platform session facade.

**Successor:** [269 — Closed-Beta Dashboard UX Acceptance](269-closed-beta-dashboard-ux-acceptance.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: give beta users two truthful account-security controls: change password and sign out other sessions
[x] one auth/session facade boundary
[x] one Security route
[x] one password Form
[x] one convergent session-revocation action
[x] <=3 milestones
[x] no 2FA/email-change expansion
~~~

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current browser credential mutations already use:

~~~text
dashboard same-origin BFF
→ Platform session facade
→ Auth service binding
→ Better Auth
→ HttpOnly host-scoped session cookie
~~~

Current session facade owns sign-in, sign-up, sign-out and get-session/current.

Current Better Auth configuration has email/password enabled, database-backed sessions, no 2FA plugin and no change-email feature.

Primary files:

~~~text
packages/contracts/src/auth.ts
apps/platform/src/http/session-facade.ts
apps/platform/src/http/session-facade.test.ts
apps/auth/src/auth.ts
apps/auth/src/options.ts
apps/control-panel/src/worker.ts
apps/control-panel/src/features/auth/**
Task-267 account/settings layout
~~~

## B. Upstream capability — verified current behavior

Current Better Auth supports:

~~~text
changePassword({
  currentPassword,
  newPassword,
  revokeOtherSessions
})

revokeOtherSessions()
~~~

Official references:

- https://better-auth.com/docs/concepts/users-accounts
- https://better-auth.com/docs/concepts/session-management

Do not change Better Auth version unless the pinned version lacks the verified API and a narrow upgrade is separately justified.

## C. Public contract

Add canonical bounded inputs at the existing auth contract owner.

Conceptual schemas:

~~~text
ControlPanelChangePasswordInput
{
  current_password: non-empty bounded string
  new_password: current signup password policy
}

ControlPanelRevokeOtherSessionsInput
{}
~~~

Do not expose Better Auth transport shape directly to the browser.

The confirm-new-password field is UI-only Form state and is not sent to the server.

Reuse current canonical signup password policy where semantically correct; do not duplicate the minimum-length literal in React.

## D. Server routes / authority

Preferred VibeEasy routes:

~~~text
Platform:
POST /session/change-password
POST /session/revoke-other-sessions

Dashboard:
POST /api/account/change-password
POST /api/account/revoke-other-sessions
~~~

Both require same-origin browser mutation checks and a current authenticated session.

Platform translates to Better Auth through the existing Auth service binding. The browser never calls Auth directly.

Password change sends revokeOtherSessions=true. Successful change signs out other sessions while preserving the current session.

User-facing copy must say this before submission.

Sign out other sessions uses Better Auth revokeOtherSessions and leaves the current session active.

Do not expose/revoke arbitrary session tokens in this beta task.

## E. Mutation / unknown-outcome model

### Change password

A lost response can happen after the password changed. The platform cannot inspect the current password afterward.

Therefore:

~~~text
single submission
→ no automatic retry

known success
→ inline success
→ authoritative identity/account refetch

known validation/auth failure
→ safe field/action feedback

transport/outcome unknown
→ do not report success
→ do not replay automatically
→ keep current shell if session remains valid
→ explain that the password change could not be confirmed
→ advise the user not to keep retrying blindly
~~~

Do not invent a password inspection operation that does not exist.

### Revoke other sessions

Revocation is naturally convergent.

~~~text
known success
→ Other sessions signed out

unknown response
→ inspect/refetch current session
→ no auto replay
→ user may explicitly try again
~~~

No optimistic session count or device list.

## F. Security route / UX

Add:

~~~text
/account/security
~~~

Task 268 may now add Security to the account menu and account-local navigation.

Page design:

~~~text
Security

Password
Change your password.
Changing it also signs out your other sessions.

[current password]
[new password]
[confirm new password]
[Change password]

Sessions
Signed in somewhere else?
[Sign out other sessions]
~~~

Keep compact settings density.

Do not add device cards, approximate locations, IP addresses or session counts without a safe real session-list product.

## G. Form ownership

Password form uses TanStack Form.

~~~text
current password → transient Form value
new password → transient Form value
confirm password → UI-only Form value
validation → shared Zod + local equality validation
submission → one mutation
pending → duplicate submission disabled
success → clear password fields
error/unknown → values never leave Form lifecycle
~~~

Use appropriate autocomplete values: current-password and new-password.

Never store passwords in Query, Zustand, localStorage, URL/search state, logs, telemetry or Sentry.

## H. Feedback / affordance

Password success/failure/unknown feedback stays inline near the form.

Session-revocation feedback stays inline near the action.

Do not rely only on toast notifications.

## I. Authorization / CSRF / privacy

Preserve:

~~~text
same-origin Origin + Sec-Fetch-Site checks
HttpOnly host-scoped session
Auth service as credential authority
Platform as explicit facade
dashboard BFF as route/method allowlist
~~~

Never forward browser Authorization/X-Actor headers, raw Better Auth error bodies, session tokens to JS, or password data to diagnostics.

## J. Explicitly deferred

Do not add:

~~~text
2FA/TOTP
email OTP
backup codes
trusted devices
change email
forgot/reset password
delete account
session/device list
~~~

# Prohibited shortcuts

~~~text
Do not call Better Auth directly from React
Do not add a raw /api/auth proxy
Do not auto-retry password change
Do not claim unknown password mutation succeeded
Do not store passwords outside TanStack Form
Do not log credential request bodies
Do not add 2FA plugin
Do not add session/device metadata
Do not duplicate password policy
Do not use optimistic security state
~~~

## Goal

Give closed-beta users safe, understandable controls to change their password and sign out all other sessions through the existing authenticated VibeEasy session boundary.

## Why now

A beta account surface without basic password/session controls is incomplete. Better Auth already supplies the required primitives, so VibeEasy can expose them narrowly without building a general identity-management product.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
docs/configuration.md
discussions/dashboard-ui-ux-foundation.md
tasks/CLOSED_BETA.md
tasks/267-dashboard-account-and-appearance.md
packages/contracts/src/auth.ts
apps/platform/src/http/session-facade.ts
apps/auth/src/options.ts
apps/control-panel/src/worker.ts
apps/control-panel/src/features/auth/**
current compact settings layout
~~~

Re-check current Better Auth docs and the pinned package before coding.

## Locked decisions

~~~text
Security route = /account/security
beta controls = change password + revoke other sessions only
password change uses revokeOtherSessions=true
current session remains active on known success
no automatic password retry
unknown password outcome remains explicitly unknown
no session-list/device UI
no 2FA/email-change/account-delete
~~~

## Scope

### Expected to change

~~~text
canonical security input schemas
Platform session facade exact mutations
dashboard explicit BFF mappings
account/security route
TanStack Form password UI
revoke-other-sessions action
account menu/local navigation integration
focused auth/security tests
~~~

### May change if required

~~~text
safe auth error mapping
compact settings action-row component
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
Better Auth database schema/plugins
MCP OAuth flows
sign-in/sign-up architecture
email identity
Account profile resource
Project features
~~~

# Engineering proof obligations

~~~text
valid password change → exact Better Auth request with revokeOtherSessions=true → current session remains usable
invalid current password → safe error and no credential leakage
duplicate click → one request
lost/unknown password response → no replay and no fabricated success
revoke other sessions → exact Better Auth operation → current session remains
repeated explicit revoke action → converges
foreign Origin or preview same-site Origin → rejected before Auth
logout/account replacement → form values and feedback disappear
logs/telemetry → no password/session-token content
~~~

## Implementation playbook

### Milestone 1 — contracts/session facade

Add bounded canonical inputs and exact Platform-to-Auth operations with security tests.

### Milestone 2 — Security page

Build the compact TanStack Form password flow and revoke-other-sessions action with truthful feedback.

### Milestone 3 — browser/auth acceptance

Prove password change, second-session revocation, unknown/error handling, logout isolation and mobile/keyboard behavior against the real local auth/database path.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

# Acceptance criteria

- [ ] /account/security exists and is discoverable from Account navigation;
- [ ] password change uses TanStack Form and canonical validation;
- [ ] known password success revokes other sessions and preserves current session;
- [ ] unknown password outcome is never auto-retried or reported as success;
- [ ] explicit sign-out-other-sessions works and is convergent;
- [ ] same-origin/session security boundaries remain intact;
- [ ] credentials/session tokens never enter logs/browser state/telemetry;
- [ ] 2FA/email-change/session-list/account-delete remain absent;
- [ ] real local browser/auth proof and full gates pass.

# Stop condition

Stop when password/session basics are safe and understandable. Do not expand into general identity/security management.

# Non-goals

~~~text
No 2FA
No backup codes
No email change
No password reset
No session/device list
No account deletion
No social-login management
~~~

# Completion report

Append:

~~~text
Implemented:
Better Auth version/API research:
Contracts:
Password behavior:
Unknown-outcome behavior:
Session revocation:
Origin/session security:
Credential privacy evidence:
Browser/auth evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- 2FA
- email change
- session list
~~~