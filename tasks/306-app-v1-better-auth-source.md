# Task 306 — App v1 Better Auth Login/Session and User-Owned Notes

**Status:** Complete — 2026-10-07. App source, standalone/browser and final deterministic repository gates passed; no deployment.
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
the Vite config during serve, and project only that public origin through
Cloudflare `config.vars` when serving. Production builds require neither auth
runtime input; Live publication supplies its own exact runtime bindings. Preserve the existing plugin/persistence composition. Never put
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
- [x] Better Auth pinned and configured exactly;
- [x] signup closed by default in source;
- [x] login/logout/session work;
- [x] signup API truly disabled when policy false;
- [x] Notes are server-owned per user;
- [x] two-user isolation proven;
- [x] raw auth errors/passwords never leak;
- [x] initial migration regenerated coherently;
- [x] standalone App `pnpm check` passes;
- [x] root gate passes.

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


## Execution evidence — 2026-10-07

Implementation:
- **Versions:** Better Auth `1.7.7`, the explicitly imported Drizzle adapter `1.7.6`, and Drizzle ORM `0.45.3`. The adapter declares `^0.45.2` as its stable peer range, so App's previous `0.44.7` pin was updated to the repository's existing supported version. Root and standalone lockfiles are synchronized; no framework/provider replacement.
- **Auth factory:** `src/server/auth.ts` owns exact binding validation, Drizzle SQLite/D1, email/password admission, exact base/trusted origin, database-backed rate limiting and the server admin plugin. Missing/non-origin inputs and missing/short secrets fail closed before provider inference. Hono mounts `/api/auth/*` first and closes `/admin/*` HTTP paths; trusted server `auth.api.createUser` remains available for the later setup task.
- **Signup policy:** `src/shared/auth-policy.ts` owns source-only `PUBLIC_SIGNUP_ENABLED=false`. The API rejects direct signup; the link is absent and `/signup` renders the closed state for guests and authenticated visitors. The enabled-source form includes name/email/password/confirmation. There is no environment override or Forgot password link.
- **Schema/migration:** one schema owns user/session/account/verification, required admin fields, indexed unique rate-limit keys, native Drizzle relations and Notes ownership. `notes.user_id` is required, indexed and references `user.id` with cascade semantics. The unused authoring initial migration was regenerated as `0000_minor_firebrand.sql` with matching metadata; a subsequent generation reported no schema changes. Historical starter and Platform migrations/artifacts are unchanged.
- **Routes/UI:** `/login`, `/signup`, reserved `/setup` and protected `/` use TanStack Router. One React session provider gates Notes before initial resolution, fails closed on session errors and replaces unauthenticated navigation. Login awaits session refresh before navigating; authenticated login visitors return home. Existing-source only has one protected destination, so no new return-URL contract is needed. Normal background session refresh retains the current user's draft. Logout cancels private reads, clears cache and refreshes session; Notes query keys include user identity.
- **User-owned Notes:** server helpers resolve Better Auth sessions before reads/writes. Reads filter at D1 and writes assign the current user internally. Strict browser inputs reject ownership selectors, and deliberate response selection excludes internal ownership fields. Existing validation, SQL parameterization, bounded reads, safe transport and inspect-before-resubmission behavior are preserved.
- **Privacy/error proof:** passwords remain transient Form/client requests, outside Query mutations, logs and telemetry. Auth ingress has one named 4 KiB cap. Provider failures map to fixed app-owned codes/wording. The pinned rate limiter emits `X-Retry-After`, mapped to standard `Retry-After`. Better Auth logging/telemetry are disabled; `onAPIError.throw` avoids Better Call's unconditional non-API exception logger. Supported native Drizzle joins avoid core's separate unconditional fallback-join logger. All Hono composition boundaries reuse one fixed safe error handler. A real D1 query-failure test asserts zero console error/warning calls and a fixed 500 response.
- **Runtime inputs:** Wrangler declares only `BETTER_AUTH_SECRET` in `secrets.required`; Vite serve requires and explicitly projects the public origin through `config.vars`, preserving bridge/plugins/persistence. No managed env files, broad environment import or secret vars. Build requires neither origin nor secret and generated config has empty vars, preserving Task-305's secret/origin-free build boundary and publisher-owned Live inputs.

Validation:
- App `pnpm check` passed typecheck, all **25 tests** (9 Worker/D1, 16 client) and production build. Log: `/tmp/task306-app-check-verified.log`. The final authenticated closed-signup branch additionally passed the four focused client auth tests.
- Fresh standalone frozen install plus actual standalone `pnpm check` passed through `tests/app-reference-flow.ts`, followed by real Chromium guest redirect, closed signup for both guest/existing user, Enter-key login, session resolution, authenticated Notes, safe errors, pending/duplicate writes, lost-response inspection, logout/relogin and session/data persistence across Vite restart. Light/dark 375px login screenshots were inspected and have no horizontal overflow. Log: `/tmp/task306-standalone-accepted.log`; screenshots: `/tmp/task306-login-light.png`, `/tmp/task306-login-dark.png`. Browser, Vite and temporary source/D1 cleanup completed.
- Real workerd/D1 proof covers migrations, direct signup rejection, admin HTTP closure, unauthenticated 401, two independent accounts/cookies, server-assigned ownership, inability to select another owner, login/session/logout/revocation, host-only Secure HttpOnly cookies, exact-origin refusal, database rate limits, missing binding refusal and non-logging safe DB failures.
- The first complete repository gate passed **27/27 uncached tasks, 1,752 tests**, in **2m34.071s**, including 450 Platform integration tests and authenticated live-D1 coherence/restart. Log: `/tmp/task306-root-check-verified.log`. The final closeout gate after the authenticated-signup branch correction also passed **27/27 uncached tasks, 1,752 tests**. Log: `/tmp/task306-root-check-closeout.log`.
- Documentation checks and diff whitespace passed; migration generation is stable. No timeout, retry, worker cap or provider test was weakened/increased.

First-failure evidence:
- Restricted package execution could not reach registry DNS and triggered package preflight installs; identified task-owned processes were stopped, approved package installation completed, and both lockfiles/fresh frozen install were verified. An `--ignore-workspace` add also reported ignored build scripts; the supported normal frozen installation succeeded without changing build policy.
- Initial client subscription fixtures mutated a snapshot without notifying React; the narrow owned client fake now exposes subscription updates. An introduced misplaced session guard was caught by typecheck and fixed. Logs: `/tmp/task306-app-check.log`, `/tmp/task306-app-check-final.log`.
- Actual Chromium's unchanged 5-second assertion found successful login returning to `/login` before session resolution. Login now awaits refetch and authenticated login redirects; the fresh journey passed without increasing that clock. Log: `/tmp/task306-browser.log`.
- The first rate-limit assertion exposed the pinned `X-Retry-After` header. The strict logging test then exposed core's unconditional fallback-join exception logging even after router logging was disabled; native relations remove that path. Logs: `/tmp/task306-worker-privacy.log`, `/tmp/task306-worker-privacy-final.log`, `/tmp/task306-worker-privacy-native-joins.log`. Unknown-user queries during a missing-table fault correctly return 500 with native joins; healthy invalid-credential/unauthenticated cases retain explicit 401 assertions. An overbroad test edit temporarily changed those healthy assertions and was corrected; their original semantics remain required.
- The first broad gate stopped on the misplaced client guard; a subsequent gate caught the fixture cookie's possibly undefined indexed string under root's stricter tooling configuration. The fixture now explicitly requires its session cookie; focused tooling typecheck and the complete gate passed. Logs: `/tmp/task306-root-check.log`, `/tmp/task306-root-check-final.log`.

Research:
- Checked current official [Better Auth Drizzle](https://better-auth.com/docs/adapters/drizzle), [Hono](https://better-auth.com/docs/integrations/hono), [email/password](https://better-auth.com/docs/authentication/email-password), [admin](https://better-auth.com/docs/plugins/admin), [rate limiting](https://better-auth.com/docs/concepts/rate-limit), [security](https://better-auth.com/docs/reference/security) and [changelog](https://better-auth.com/changelog) against the pinned packages. Inspected core table/admin definitions, rate-limit conditional increments/defaults, router and fallback-join logging, and adapter peer/native-relation types/source.
- Checked [Cloudflare Vite API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/), [Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/), [AsyncLocalStorage](https://developers.cloudflare.com/workers/runtime-apis/nodejs/asynclocalstorage/) and [Worker best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) against the existing compatibility date and pinned configuration. Actual workerd proves the chosen mechanisms; no extra compatibility flags were needed.
- **Deviations:** the Vite origin requirement applies to serve, preserving the stronger parent/Task-305 build-isolation invariant. Native relations/error propagation and the supported Drizzle peer update address observed pinned implementation constraints without changing product authentication semantics.

Docs impact: updated `docs/app-standard.md`, `docs/architecture.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md`, `docs/local-development.md` and App README/AGENTS for generated-application identity, runtime/build separation, ownership, privacy, source policy and source verification. The retained artifact remains explicitly distinguished from authoring source.

Provider tests: actual local workerd/D1 and Chromium executed; hosted Working/Live and physical checkpoint recovery were not executed in this source-only task and remain Task 310. No deployment, retained artifact/catalog promotion, production resource or Platform database migration/reset. Task 307 owns first-user setup; `/setup` is a truthful placeholder and no setup link is advertised.

## Historical successor note (2026-10-07)

The completed Task 306 code and tests remain accepted, but its reserved `/setup` placeholder is no longer a target feature. Human direction discarded Task 307's implementation and cancelled Task 308. Next executable is [314](314-app-first-user-internal-provisioning.md) under [313](313-dashboard-managed-app-accounts-plan.md). Do not modify the recorded 306 completion evidence; Task 314 removes the placeholder.
