# Task 307 — App First-User Setup Flow

**Status:** Superseded historical task — implementation commit d0778f12b393fc11a9bf1b3c1aae3085cdd9ad5e was intentionally reset out of main (2026-10-07). Never execute or restore. Replacement parent Task 313, first child Task 314.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** Task 306 Better Auth source.
**Replacement:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)


> Historical/superseded design below is preserved for context only. It is NOT the current beta contract. See [Task 313](313-dashboard-managed-app-accounts-plan.md).

## Goal
Add a safe generated-App first-user setup endpoint/UI for closed signup, consuming a short-lived signed setup code while keeping the password entirely inside the App.

## Setup endpoint
Create one App-owned route, e.g. `/api/setup/first-user`, outside Better Auth's public sign-up endpoint.

Input:
```text
name
email
setup_code
password
```

Password confirmation is client-only and never transmitted twice.

Bound JSON body and field lengths.

## Code verification
Implement exact Task 278 protocol:
```text
v1.<bucket>.<mac>
600 second bucket/TTL
HMAC-SHA-256 with env.BETTER_AUTH_SECRET
message binds normalized email + normalized name
constant-time MAC comparison
reject future/expired/malformed code
```

Do not persist setup codes.
Do not log setup codes.

## Availability
Setup works only when:
```text
PUBLIC_SIGNUP_ENABLED=false
Better Auth user count == 0
bootstrap not completed
```

Add read-only endpoint/state needed by login UI to know whether first setup is available without exposing user count/details.

## Race/fence
Add one singleton D1 bootstrap-state table with a bounded short lease.
Implement atomic lease acquisition using SQLite/D1 constraints/transaction semantics supported by the current adapter/runtime.

Flow:
```text
validate code
acquire lease
re-check zero Better Auth users
auth.api.createUser({name,email,password})
if result uncertain/fails, inspect exact email/user existence
mark completed when a user exists
sign in user via Better Auth email/password API
return Better Auth session cookie response
```

At most one first user may be created under concurrent attempts.

If another user wins, loser gets stable setup-unavailable response and no credential leak.

## Better Auth ownership
Use Better Auth `auth.api.createUser`; do not insert password/account rows manually.
Use Better Auth sign-in API for session creation; do not mint cookies manually.

## UI
`/setup` form:
```text
name
email
setup code
password
confirm password
Create first account
```

Login page shows `Set up first account` only when closed signup + setup available.

After successful setup, navigate to protected app.

## Errors
Stable wording:
```text
invalid or expired setup code
setup already completed
email/password validation
temporary server failure
```
No distinction that helps enumerate existing emails after setup.

## Tests
Prove valid setup, expiry, wrong target-secret code, malformed code, concurrent two-attempt race, lost/uncertain create response inspection, signup-open disables setup, existing user disables setup, password never appears in logs/errors.

## Acceptance criteria
- [ ] setup password never leaves generated App request path;
- [ ] signed code binds name/email/target secret and expires;
- [ ] codes are stateless/not persisted;
- [ ] Better Auth creates/hashes credential;
- [ ] at most one first account under race;
- [ ] successful setup signs user in;
- [ ] setup disappears permanently after first user;
- [ ] signup-open mode disables bootstrap;
- [ ] privacy/no-log tests pass;
- [ ] App check/root gate pass.

## Stop condition
Stop when generated App can safely consume a valid setup code. Task 308 owns issuing the code to agents.

## Completion report
```text
Code verification:
Bootstrap-state schema:
Lease/race model:
Better Auth createUser path:
Sign-in path:
UI:
Concurrency proof:
Unknown-response recovery:
Privacy proof:
Tests:
Deviations:
```