# Task 306 — App v1 Better Auth Login/Session and User-Owned Notes

**Status:** Next executable P0 — Tasks 303–305 complete.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Tasks 303–305 runtime contract.
**Successor:** [307 — App First-User Setup Flow](307-app-first-user-setup-flow.md)

## Goal
Mutate `templates/app` into the beta App authentication baseline using Better Auth email/password and protect the Notes reference feature per user.

## Dependency versions
Pin:
```text
better-auth 1.7.7
@better-auth/drizzle-adapter 1.7.6
```
Re-check official docs/source for exact imports/types before coding.

## Auth server
Create one `createAuth(env)` owner.
Configuration is exactly the parent Task 278 contract:
```text
Drizzle SQLite adapter over env.DB
emailAndPassword.enabled=true
disableSignUp = !PUBLIC_SIGNUP_ENABLED
requireEmailVerification=false
autoSignIn=true
baseURL=env.VIBEEASY_APP_ORIGIN
trustedOrigins=[env.VIBEEASY_APP_ORIGIN]
database-backed rate limiting
admin plugin enabled server-side
```

Mount `/api/auth/*` in Hono before application routes.

Mirror the Task-304 narrow Working binding contract: declare `BETTER_AUTH_SECRET`
in Wrangler `secrets.required`, require `process.env.VIBEEASY_APP_ORIGIN` in
the Vite config, and project only that public origin through Cloudflare
`config.vars`. Preserve the existing plugin/persistence composition. Never put
the secret in `vars`, write Platform-managed `.env`/`.dev.vars`, or enable
`CLOUDFLARE_INCLUDE_PROCESS_ENV`.

## Shared signup policy
Add one source-owned browser-safe constant:
```text
PUBLIC_SIGNUP_ENABLED = false
```
No environment override.

## Schema
Extend one Drizzle schema owner with Better Auth-required tables for the selected adapter/plugins, rate-limit storage if needed, plus Notes ownership.

Notes becomes:
```text
id
user_id not null → Better Auth user.id
text
```
with appropriate index/foreign-key semantics supported by D1/Drizzle.

Because App v1 has no users/Projects yet, regenerate the App v1 initial migration from scratch after schema changes. Do not append compatibility migration solely to preserve unused App v1.

## Server session helpers
Add small helpers:
```text
getSession(request/env)
requireUser(request/env)
```
using Better Auth server API.

Protect `/api/notes` reads/writes:
```text
unauthenticated → 401 fixed app-owned error
GET → current user's rows only
POST → server assigns current user_id
```
Never accept user_id from browser.

## Client auth
Add Better Auth React client owner and session-aware app shell.
Routes:
```text
/login
/signup
/setup reserved for Task 307
/ protected Notes
```

Login form:
```text
email
password
Sign in
Create account link only when PUBLIC_SIGNUP_ENABLED
```

Signup form:
```text
name
email
password
confirm password
```

When signup disabled, `/signup` renders closed-signup state and Better Auth sign-up API rejects direct requests.

Logout action visible for authenticated user.

Do not add Forgot password.

## Navigation protection
Use TanStack Router/session owner without leaking protected page content before session resolution.
Unauthenticated navigation to protected app redirects/replaces to `/login` while preserving a bounded same-origin post-login destination if current Router pattern supports it cleanly.

## Error/privacy
Never render raw Better Auth/provider/database errors.
Use fixed app-owned wording for invalid credentials, signup closed, rate limit, server failure.
Passwords must never enter logs/telemetry.

## Tests
Worker/D1:
```text
migrations apply
signup disabled direct API
login/session/logout
unauthenticated notes 401
user A creates/reads A notes
user B cannot read A
user B post cannot select A
rate-limit table/config path works
```

Client:
```text
login validation/pending/error
signup hidden/disabled by policy
protected route redirects
authenticated shell/logout
```

## Acceptance criteria
- [ ] Better Auth pinned and configured exactly;
- [ ] signup closed by default in source;
- [ ] login/logout/session work;
- [ ] signup API truly disabled when policy false;
- [ ] Notes are server-owned per user;
- [ ] two-user isolation proven;
- [ ] raw auth errors/passwords never leak;
- [ ] initial migration regenerated coherently;
- [ ] standalone App `pnpm check` passes;
- [ ] root gate passes.

## Stop condition
Stop when normal login/session/protected data work. Task 307 owns first-user setup.

## Completion report
```text
Versions:
Auth factory:
Signup policy:
Schema/migration:
Routes/UI:
Session protection:
User-owned Notes:
Isolation tests:
Privacy/error proof:
App check:
Root gate:
Deviations:
```
