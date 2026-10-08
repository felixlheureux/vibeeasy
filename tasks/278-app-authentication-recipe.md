# Task 278 — App Authentication Beta Plan

**Type:** Parent Plan / Architecture + Acceptance — assign children, not this file.

**Status:** Complete for the current App-owned scope on 2026-10-08 — runtime/source foundations, Tasks 347–350 and revised [310](310-app-authentication-acceptance.md#final-acceptance-evidence--2026-10-08) passed. [346](346-app-owned-authentication-simplification-plan.md) supersedes the historical managed-first-user scope below. Task 311 follows. Historical waived gates remain waived, not retroactive passes.

**Priority:** P0

## Current product contract

New App v1 Projects use ordinary application-owned Better Auth signup/login,
logout and protected per-user Notes. Signup is enabled by default; first
registration grants no privileged role, Project ownership or verified-email
claim. Source can close future signup while retaining existing users' signin.
VibeEasy retains runtime binding/secret/origin isolation, exact source/D1 recovery
and Live releases. Dashboard/Platform App-user creation/reset and internal
privileged provisioning are retired, with deployed absence proof owned by 310.

Tasks 347–350 implemented and published this scope. Task 310 proved Working ordinary
signup/signin, two-user isolation, physical source/D1 recovery, independent Live
registration and compatible release continuity with exact cleanup. Task 350's
explicit development-only v1 replacement/old-Project cleanup authorization does
not authorize broad resets in acceptance. Existing completed child evidence and
waived gates remain historical facts, never retroactive passes.

## Historical managed-account plan — superseded by 346

The remainder records the original plan and earlier blocker history. Its closed
signup, singleton first-user, dashboard password protocol and sequence are not
current implementation instructions. Use the current contract above, 346 and
revised 310 for remaining work.

## Outcome

App v1 ships a real application-user authentication baseline in beta.

Locked product definition:
```text
App
= database
+ Better Auth accounts
+ email/password login
+ closed public signup by default
+ dashboard-managed first-user credentials and reset
+ protected user-owned reference data
```

Authentication is required for App. It is not a dashboard toggle.

Basic, Website and Game do not gain Accounts in this workstream.

## No App v2 / no compatibility layer

Human direction explicitly allows mutating App v1 because no retained Project uses it and production infrastructure is not deployed.

Therefore:
```text
mutate templates/app
replace retained app-v1.json bytes/digest/initial SHA
keep the existing App v1 template/version identity
update development catalog source_ref through an additive migration
no App v2
no fallback
no dual old/new App source
```

Task 309 must verify zero Projects reference APP_VERSION_ID before mutating the retained artifact. If that assertion is false, stop instead of inventing compatibility.

Do not rewrite already-applied platform migration 0012; add a new migration for the changed source_ref/capability metadata.

## Children

1. [x] [303 — App Accounts capability and auth-secret derivation](303-app-accounts-capability-secret-derivation.md)
2. [x] [304 — Working App auth runtime bindings](304-working-app-auth-runtime.md)
3. [x] [305 — Live App auth runtime bindings](305-live-app-auth-runtime.md)
4. [x] [306 — App v1 Better Auth login/session and user-owned Notes](306-app-v1-better-auth-source.md)
5. [307 — historical first-user setup (reset/superseded)](307-app-first-user-setup-flow.md)
6. [308 — cancelled agent bootstrap tool](308-agent-first-user-bootstrap.md)
7. [313 — Dashboard-managed Accounts parent](313-dashboard-managed-app-accounts-plan.md)
8. [314 — App trusted first-user provisioning](314-app-first-user-internal-provisioning.md)
9. [315 — App password recovery](315-app-first-user-password-recovery.md)
10. [316 — Platform account provisioning](316-platform-app-account-provisioning.md)
11. [317 — Dashboard Accounts BFF and contracts](317-dashboard-app-account-api.md)
12. [318 — Dashboard Accounts UX](318-dashboard-project-accounts-ui.md)
13. [309 — Mutate retained App v1 artifact and active catalog](309-app-v1-auth-artifact-cutover.md)
14. [310 — App authentication Working/Live acceptance](310-app-authentication-acceptance.md)

## Better Auth dependency — locked

Pin the current stable Better Auth release discovered during planning:
```text
better-auth = 1.7.7
@better-auth/drizzle-adapter = 1.7.6
```

Do not use floating latest tags in the committed App package.

Official references to re-check during implementation:
- https://better-auth.com/changelog
- https://better-auth.com/docs/authentication/email-password
- https://better-auth.com/docs/integrations/hono
- https://better-auth.com/docs/adapters/drizzle
- https://better-auth.com/docs/plugins/admin
- https://better-auth.com/docs/reference/options
- https://better-auth.com/docs/reference/security
- https://better-auth.com/docs/concepts/rate-limit

Current Better Auth 1.7.7 + Drizzle adapter 1.7.6 + Cloudflare facts locked into this plan:
```text
emailAndPassword.enabled=true
disableSignUp supported
Hono mounts auth.handler on /api/auth/*
Drizzle SQLite adapter is supported
Admin plugin exposes server-side auth.api.createUser
Better Auth uses AsyncLocalStorage
Better Auth secret must be high-entropy and >=32 characters
host-only HttpOnly cookies are the default; Secure on HTTPS/production
database-backed rate-limit storage is supported
```

App compatibility_date is already 2026-09-18. Cloudflare documents Node compatibility/AsyncLocalStorage as enabled by compatibility dates after 2026-08-04, so do not add redundant nodejs_compat flags unless pinned runtime proof requires one.

## Auth configuration — locked

App source owns one server factory using Worker bindings:
```text
createAuth(env)
```

Configuration:
```text
database = existing D1 through Drizzle adapter
emailAndPassword.enabled = true
emailAndPassword.disableSignUp = !PUBLIC_SIGNUP_ENABLED
emailAndPassword.requireEmailVerification = false
emailAndPassword.autoSignIn = true
baseURL = exact env.VIBEEASY_APP_ORIGIN
trustedOrigins = [exact env.VIBEEASY_APP_ORIGIN]
crossSubDomainCookies = disabled/default
rateLimit.enabled = true
rateLimit.storage = database
admin plugin = server-side bootstrap primitive only
```

No social providers.
No magic links.
No password reset.
No email verification.
No 2FA.
No organizations/roles product model.
No application admin UI.

The Admin plugin's schema may exist because Better Auth's server-side createUser is used for safe first-user creation. App code does not expose or teach an admin product.

## Public signup policy — source-owned

Add one browser-safe shared source constant:
```text
PUBLIC_SIGNUP_ENABLED = false
```

Default beta App behavior:
```text
login available
public signup closed
signup link hidden
direct Better Auth sign-up request rejected
first user created through bootstrap flow
```

An agent may later enable signup by editing this source constant and releasing the change.

Do not store signup policy in Project PostgreSQL.
Do not add a dashboard signup toggle.
Do not inject signup policy as an environment variable.

This keeps signup behavior checkpoint/release exact.

## Accounts capability truth

Add durable capability state because platform runtime must know whether to inject App auth bindings:
```text
project_template_versions.accounts_enabled
projects.accounts_enabled
```

Locked defaults:
```text
App v1      true
starter v1  false
starter v2  false
Basic       false
Website     false
Game        false
```

Accounts is required/included for App and unavailable for the other beta starters.

Do not build an Accounts enable tool in this workstream.

## Better Auth secret ownership — locked

Add one platform-only root secret:
```text
VIBEEASY_APP_AUTH_ROOT_SECRET
```

It lives in the existing platform secret/configuration system and is never passed to dashboard/Auth/MCP clients.

Derive per-Project secrets deterministically with HKDF-SHA-256:
```text
IKM  = UTF-8 bytes of VIBEEASY_APP_AUTH_ROOT_SECRET
salt = UTF-8 "vibeeasy-app-auth-v1"
info = UTF-8 "working\0<internal-project-id>"
or
info = UTF-8 "live\0<internal-project-id>"
output = 32 bytes, base64url without padding
```

Working and Live secrets are therefore stable and cryptographically distinct.

Do not persist per-Project Better Auth secrets in PostgreSQL.
Do not reuse VibeEasy human-login BETTER_AUTH_SECRET.

Beta does not implement root-secret rotation. Changing the root would invalidate generated-app sessions and requires a future explicit rotation task using Better Auth versioned-secret support.

## Runtime origin — locked

Generated App auth also receives:
```text
VIBEEASY_APP_ORIGIN
```

Working:
```text
exact canonical prj-<payload>.preview.vibeeasy.dev origin
```

Live:
```text
exact canonical prj-<payload>.apps.<environment-domain> origin
```

Better Auth must not trust arbitrary Host/X-Forwarded-Host for App auth.

Cookies remain host-only. Working sessions do not work on Live and Live sessions do not work on Working.

## First-user provisioning and recovery — superseding decision (2026-10-07)

Human direction replaces Tasks 307/308 with [313 — Dashboard-Managed App Accounts Beta Plan](313-dashboard-managed-app-accounts-plan.md) and executable Tasks 314–318. Task 307 is historical only: its implementation was intentionally reset out of main. Task 308 is cancelled. **None of the discarded setup-code rules below are active.**

Human dashboard session → same-origin BFF → authorized Platform service → cryptographically verified target App internal endpoint → Better Auth. Browser Web Crypto generates a unique 24-byte password, retained in memory and shown once. Working and Live each require an independent first user after their real runtime/DB exists. Status inspection never creates Live infrastructure. Pinned Better Auth owns hashing and password resets. PUBLIC_SIGNUP_ENABLED=false remains source-owned. Do not create MCP projects.accounts.bootstrap, /setup UI, codes, public App administration, default passwords or automatic user creation.

See [313](313-dashboard-managed-app-accounts-plan.md) for atomic first-user, target trust, lost-response, password recovery, and acceptance invariants. The App runtime Better Auth secret alone is not sufficient proof of a Platform-only caller. Explicit trusted invocation and App D1 atomicity must be verified before implementation.

### Historical superseded first-user design (record retained, not executable)

### First-user bootstrap — locked

When public signup is closed, an agent must be able to help the user create the first application account without seeing the password.

MCP operation:
```text
projects.accounts.bootstrap
inputs:
  project_id
  target = working | live
  email
  name
outputs:
  setup_code
  expires_at
  target
  concise instructions
```

Never accept password.

The setup code protocol is deterministic and stateless on the platform:
```text
bucket = floor(unix_time_seconds / 600)
normalized_email = trim(email).toLowerCase()
normalized_name = trim(name)
message = "v1\n<bucket>\n<normalized_email>\n<normalized_name>"
mac = HMAC-SHA-256(environment-specific BETTER_AUTH_SECRET, message)
setup_code = "v1.<bucket>.<base64url(mac)>"
```

App validates:
```text
version exactly v1
bucket not in future
age < 600 seconds
constant-time HMAC equality
email/name exactly normalize to signed values
PUBLIC_SIGNUP_ENABLED == false
no existing Better Auth user
```

Repeated tool calls with same inputs in the same bucket return the same code.

The setup code is a short-lived credential capability. Never place it in telemetry/logs/errors.

### First-user race/recovery — locked

App owns one small D1 singleton bootstrap-state row.

Completion flow:
```text
validate code
acquire short D1 lease for first-user initialization
re-check that Better Auth user count is zero
call Better Auth auth.api.createUser with user-entered password
inspect by email if createUser returns uncertain/failure after possible commit
mark bootstrap completed when a user exists
sign the new user in through Better Auth and return its cookie response
```

If createUser definitely fails with no user created, release/expire the lease so a later attempt can recover.

Concurrent setup attempts must result in at most one first account.

After any user exists, setup is permanently unavailable regardless of future signup policy.

### App UI — locked

App v1 includes:
```text
/login
/signup
/setup
logout action
session-aware protected application shell
```

Login:
```text
email
password
Sign in
Create account link only when PUBLIC_SIGNUP_ENABLED=true
Set up first account link only when closed signup + server reports bootstrap available
```

Signup:
```text
name
email
password
confirm password
Create account
```

When signup is disabled, direct /signup shows a simple disabled state/back-to-login, and Better Auth sign-up API remains disabled.

Setup:
```text
name
email
setup code
password
confirm password
Create first account
```

No Forgot password link.
No fake email verification UI.


## Protected data example — locked

Notes becomes user-owned:
```text
notes.user_id → Better Auth user.id
GET /api/notes → current user's notes only
POST /api/notes → current user_id only
unauthenticated → 401
```

Two authenticated users must not read/write each other's notes.

## Migration policy for App v1

Because no Project uses App v1, Tasks 306/309 may regenerate the App v1 initial Drizzle migration from scratch to include Better Auth tables, database-backed rate-limit table, bootstrap-state table, and user-owned Notes.

This exception applies only to App v1 before beta usage.

Do not change historical starter migrations.

## Required sequence

Completed 303 → 304 → 305 → 306 → **314 → 315 → 316 → 317 → 318 → 309 → 310** → starter/creation plans. Parent 313 defines the replacement. 307/308 are not executable. Task 311 remains after 310.

## Parent acceptance

Task 310 proves Working and Live dashboard-created first users, browser-generated one-time credentials, authoritative concurrent first-user safety, lost-response inspection, reset, login/logout, user-owned Notes, source-owned closed signup, preserved D1 checkpoint and later release, strict separate secrets/DBs, and no credential/MCP leaks. Task 309 retains its zero-reference cutover check.

## Non-goals

No App v2, compatibility layer, MCP bootstrap, /setup flow, default passwords, managed email, public signup toggle, general account admin, social providers or root-secret rotation. Dashboard supports only initial-user create/reset per target.

## Completion report

Close only after Tasks 303–310 complete.

Report:
```text
Better Auth version:
Accounts capability:
Root-secret derivation:
Working binding:
Live secret binding:
App source/login/signup:
Dashboard first-user internal protocol:
Dashboard first-user/reset journey:
App v1 artifact/source_ref/SHA:
Working auth proof:
Live auth proof:
Isolation proof:
No-secret-leak proof:
Next task:
```

## Historical hosted acceptance blocker — 2026-10-07

Task 310 implemented its hosted dashboard/App journey and published matching
development code, including the required Platform-only App root. The local
27-task/1,811-test gate passed. Two fresh retained App Projects failed at
`workspace.ensure` near the existing 120-second startup deadline, before any App
password was generated. Both cleanup barriers passed; downstream hosted auth,
recovery and Live acceptance remain unproven. Preserve Task 310's phase/error
records. [Task 319](319-app-cold-start-acceptance-blocker.md) is now complete: both images cache the exact retained App, offline native and
fresh hosted readiness passed, and the human-requested 180-second operation
clock is deployed. Task 310 is running its corrected full hosted acceptance.
Parent 278 remains open until that journey passes.
