# Task 347 — App-Owned Signup and Login Without Bootstrap Machinery

**Status:** Queued — next executable in the auth simplification sequence.
**Priority:** P0
**Parent:** [346](346-app-owned-authentication-simplification-plan.md).
**Depends on:** current completed Better Auth baseline; no new provider work.
**Successor:** [348](348-retire-dashboard-app-account-management.md); revised 310 stays blocked until 350.

## Task-size gate / goal

One generated-App-source outcome: ordinary App-owned registration/login and per-user data, without custom first-user/recovery state. At most three milestones within `templates/app` and its source-consuming fixtures. No Platform/dashboard implementation, catalog promotion, existing-Project migration, provider deployment or dependency upgrade. If a necessary fixture change crosses an independently shippable runtime domain, split it rather than expand this task.

## Required context and exact starting map

Read parent 346, App standard, testing/debugging guidance and the current template source. Inspect these verified source owners:

```text
templates/app/src/server/auth.ts
  createAuth(env, bootstrapToken?, recoveryUserId?), getSession, requireUser
templates/app/src/server/accounts/*
  signed protocol/admission/recovery and recovery-plugin
templates/app/src/server/routes/internal-accounts.ts
 templates/app/src/server/routes/auth.ts; src/server/index.ts
 templates/app/src/server/db/schema.ts; migrations/*
 templates/app/src/server/env.ts
 templates/app/src/shared/auth-policy.ts
 templates/app/src/client/features/auth/*; src/client/routes/*
 templates/app/docs/internal-accounts.md; AGENTS.md; README.md
```

Whitespace in the list is formatting, not a path prefix. `auth.ts` currently loads `admin()` plus `recoveryPlugin`, declares a private `bootstrapClaim` user field and user-create hooks. `schema.ts` owns `first_user_claim`, `first_user_recovery`, `internal_account_nonce`, bootstrap FK and admin-plugin fields. Inspect actual imports/callers before deleting.

Tests: App `tests/worker/auth.runtime.test.ts`, `notes.runtime.test.ts`, `first-user.runtime.test.ts`, `first-user-open-signup.runtime.test.ts`, client auth tests, the source-consuming `tests/app-live-d1.ts` and standalone verification. Retained registry-native/cloud fixtures are separate and must not be silently changed to authoring source.

## Engineering-quality preflight

**A/B — Authority/reuse:** retain the existing Hono raw Request/Response mount, Better Auth factory/Drizzle D1 adapter, TanStack Form/Router/Query and shadcn components. User/password/session writes remain Better Auth-owned. Do not replace the library client with a homegrown token/session layer.

**C — State/races:** each registering user is ordinary; no global first-user slot or exactly-one winner. Same-email uniqueness remains real DB/library behavior. Duplicate/unknown signup must not grant ownership or create automatic privileged retries. App auth state stays in its D1, independent from VibeEasy accounts and the other environment.

**D — Trust:** keep `vibeeasy-app` cookie prefix, supported Secure/HttpOnly/host-only cookies, exact baseURL/trustedOrigins and origin/CSRF protections, server-side per-user Notes authorization, safe error handling, rate limiting and no credential logs. Unverified email is not authority to claim a Project/admin. Passwords entered by the human stay in the App request path, never MCP or persistent UI caches.

**E — Research:** check pinned Better Auth 1.7.7/adapter 1.7.6 normal signup/signin/getSession/signout and `disableSignUp` APIs against official docs/source. Confirm schema needed without the admin plugin, default additional-field handling, request/body bounds and rate-limit/Retry-After behavior. Do not manually remove standard account/verification columns just because current email-password tests do not populate them. A shorter config must preserve repository-proven `advanced.database.joins`, safe onAPIError/logger behavior unless separately proven unnecessary.

**F — Configuration:** set the existing source-owned `PUBLIC_SIGNUP_ENABLED=true` for the new baseline; server enforcement still supports false. Keep secret/origin binding names and validation unchanged. No dashboard toggle, new env policy, reduced hashing cost or timeout change.

**G — Owner/proof:** registration/session -> real Worker+D1; Form and route state -> actual submission/validation plus browser; user isolation -> independent users/owner-filtered SQL; internal removal -> real negative HTTP route probe, not only import grep.

## Locked scope

Remove the custom endpoint, protocol, nonce/claim/recovery implementation and `bootstrapToken`/`recoveryUserId` factory plumbing. Remove `admin()` only from this generated App once its last legitimate dependency is gone; do not touch VibeEasy Auth administration. Remove plugin-specific schema fields only from the **new source baseline**. Keep the normal Better Auth user/session/account/verification/rate-limit and Notes tables/relations and real uniqueness/FKs.

Registration UI uses the existing `/signup` route and standard client. No special 'first user', automatic administrator, setup code, seed password or global initialization state. Keep login/logout/loading/error states and no protected-content flash; ensure signup link/direct API agree with source policy. Preserve ordinary supported errors and server validation, without recreating Better Auth's complete policy stack.

No forgot-password email or custom reset UI. Do not advertise a recovery action that has no configured delivery path. Document extensions and baseline email-verification limitation; do not mark newly registered emails verified.

## Milestone 1 — Simplify server and fresh schema

Map custom-only symbols and callers. Reduce `createAuth` to normal runtime input; remove hooks/additional bootstrap field/plugins and internal route registration. Delete now-unused source-only files/docs. Generate a clean fresh-database schema/migration baseline using the pinned App tooling in an isolated authoring context; keep old immutable catalog SQL/metadata byte-for-byte and do not apply this baseline to existing D1.

Retain deliberate request/error bounds and cookie/rate-limit behavior. Add real signup -> session -> Notes -> signout proof and anonymous/foreign-user rejection before touching client code. Direct requests to the retired internal route must not mutate/authenticate or reveal account state. No wildcard auth handler should accidentally expose former admin plugin endpoints.

**Gate:** focused Worker/D1 tests pass; old applied migrations and runtime roots unchanged.

## Milestone 2 — Reuse the current auth UI and guidance

Enable ordinary source-policy signup and reuse existing Form/Router/Query components. Human enters email/name/password in App UI; validate before submitting without logging/storing credentials. No auto-elevation for the first email. On logout/account changes, existing Query/session isolation remains.

Update generated README/AGENTS and App-standard source section with registration enabled for this new source, user-owned Notes, how to close signup intentionally, and optional verification/recovery extensions. Explicitly state this does not update existing Projects. No new form framework, dashboard settings or 'secure for every use' claim.

**Gate:** signup/signin/logout and invalid input work through actual handlers; two independent users remain isolated; closed-signup fixture still rejects direct registration.

## Milestone 3 — Remove obsolete tests with the feature, preserve retained proof

Classify each old first-user/reset test: delete only assertions exclusive to code removed here; retain/rehome ordinary auth/credential privacy/ownership/SQL error cases into current auth tests. Replace createUser-based test-only setup with supported normal signup/server fixture as appropriate. Keep a negative retired-route/admin-surface test. Adapt source-consuming App/D1 restart fixture without removing its real process-restart/migration proof; leave exact retained-source fixtures until 350.

Remove unused imports/dependencies/diagnostic probes and inspect tracked/untracked residue. Preserve assertion ledger and actual no-retry handling of 429; a genuine provider-directed backoff test may stay with its bounded declared behavior, not a blanket retry.

## Failure cases and verification

Prove malformed/weak/bounded input, duplicate same email, anonymous and other-user access, wrong origin, missing runtime config, safe D1 failure, retired route absence and intentional source-closed signup. Do not build a distributed signup-repair protocol for ordinary library outcomes; report a material pinned defect as a narrow blocker.

```bash
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/auth.runtime.test.ts tests/worker/notes.runtime.test.ts
corepack pnpm --filter vibeeasy-app test
corepack pnpm --filter vibeeasy-app check
corepack pnpm test:starter:live-d1
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

Select actual client test names after inspection; do not claim an empty match. Focused inner loop first; final fresh full gate after cleanup, not after every edit. No cloud run or catalog/deployment mutation here. Real Working/Live compatibility is 310 after 350.

## Acceptance criteria

- [ ] ordinary App signup/signin/session/logout works, with no first-user privilege;
- [ ] custom bootstrap/recovery endpoint, hooks and fresh-schema objects are absent;
- [ ] library security, cookie prefix, protected-data ownership and closed-policy option remain tested;
- [ ] no credential reaches MCP/control-plane APIs or persistent UI/log artifacts;
- [ ] old artifacts/applied D1 histories and real infrastructure regressions remain untouched;
- [ ] obsolete feature tests are mapped/retired while retained tests, standalone and fresh gates pass;
- [ ] active source guidance and debug-residue report are accurate.

## Stop condition / completion report

Stop at tested authoring source. Do not publish it, migrate existing users, remove Platform code or extend account management.

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
Debug residues: removed / retained with reason and owner / unresolved:
```
