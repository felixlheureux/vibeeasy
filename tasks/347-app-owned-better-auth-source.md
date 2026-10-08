# Task 347 — App-Owned Signup and Login Without Bootstrap Machinery

**Status:** Complete — 2026-10-08. Tested authoring source only; immutable catalog and existing Projects unchanged.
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

- [x] ordinary App signup/signin/session/logout works, with no first-user privilege;
- [x] custom bootstrap/recovery endpoint, hooks and fresh-schema objects are absent;
- [x] library security, cookie prefix, protected-data ownership and closed-policy option remain tested;
- [x] no credential reaches MCP/control-plane APIs or persistent UI/log artifacts;
- [x] old artifacts/applied D1 histories and real infrastructure regressions remain untouched;
- [x] obsolete feature tests are mapped/retired while retained tests, standalone and fresh gates pass;
- [x] active source guidance and debug-residue report are accurate.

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

## Execution evidence — 2026-10-08

Authoritative path: existing Hono raw Request/Response → Better Auth 1.7.7 →
Drizzle adapter 1.7.6 → App D1. No Platform/dashboard/catalog/runtime-provider
implementation is changed. Normal users have no bootstrap field/admin role;
D1 email uniqueness and Better Auth hashing/session writes remain authoritative.
Unknown signup responses are not automatically replayed. Request bounds, cookie
namespace, exact origin/secret, native joins, disabled logging and safe error mapping
are retained. PUBLIC_SIGNUP_ENABLED remains the sole source-owned admission policy.

| Feature/path | Classification and proof owner |
| --- | --- |
| Signed first-user admission, nonce, claim FK, expiry/stale writer, recovery/version/settlement | Remove with feature: source accounts modules, internal route and both first-user test files removed; no privileged replacement. |
| Exact password bytes/hash privacy and ordinary credential writes from old first-user proof | Migrate: normal-signup auth Worker test checks non-plaintext stored hash, exact versus trimmed sign-in and same-email uniqueness. |
| Signature trust/privileged body rejection | Remove signed protocol; retain HTTP absence probes and signup ignoring role/bootstrap/emailVerified elevation. |
| Raw D1 errors/credential logging, auth cookie namespace, per-user SQL ownership, origin, rate limits, session/logout | Retain in real Worker/D1 auth/Notes tests; independent browser sessions prove user isolation. |
| Closed source-policy signup | Migrate from the obsolete open-signup admission fixture to real closed-policy signup HTTP and client tests. |
| Account creation in live-D1 and standalone fixtures | Migrate from admin createUser/test-only endpoint to normal signup; retain real migrations, process restart, session/data persistence and browser form/Notes failure proofs. |
| Retained registry App v1/native/cloud source and applied histories | Retain untouched; this fresh authoring SQL is not applied to an existing D1. |

Research: checked official Better Auth email/password, database, rate-limit and
1.7.7 release notes; inspected installed signup and rate-limiter source
(disableSignUp, additional-field parsing, X-Retry-After). Standard auth columns,
relations and rate-limit schema retained; plugin-only columns removed. Checked
Cloudflare Worker-test migration APIs. Fresh SQL generated with pinned Drizzle Kit
in an isolated authoring directory. No dependency/hash cost/timeout upgrades.

Focused evidence: 3 Worker/D1 files initially passed (10 tests). The expanded auth
fixture first hit the genuine 3-attempt signup rate limit: four invalid requests
inside one test yielded 429. Hypothesis confirmed by pinned rate-limiter behavior;
invalid cases now run as independent cases with the existing beforeEach fresh
rate-limit state. Focused auth passed (11 tests) without retry, sleep, disabled
rate limiting or timeout change. Sandbox's first run failed before any test at
loopback EPERM; the permitted local test run passed.

Final acceptance plan: App check plus a separate frozen-install standalone
Chromium journey, live-D1 restart/migration fixture, architecture/docs checks and
fresh uncached full repository check. Cheaper unit tests cannot prove actual
browser cookie/form behavior, independent lockfile installation, process restart
or all retained repository owners. Targets are isolated local source/D1 and
loopback servers; no cloud/deployment/catalog mutation. Fixtures own and tear down
browser, Vite, temporary source, SQL and images; full gate owns disposable test
containers. Required gates are run after residue review, not per edit.

Standalone first run: frozen install and App check passed; Chromium reached the
real signup form. The empty-form assertion expected name first but the shared
SignupInputSchema extends LoginInputSchema and reports email first. Corrected only
the expected UI message; no product code, bounds or clock changed. Owned fixture
cleanup completed. Rerun question: does the corrected normal registration continue
through real session/Notes/restart/two-user boundaries? New evidence is the confirmed
validation order. Same isolated standalone target and cleanup; full standalone
fixture retained to certify frozen-lockfile/browser behavior.

Full gate first failure: Platform Worker suite could not import the removed
authoring `accounts/protocol.js` from project-accounts-signing.runtime.test.ts;
12 other Platform Worker files/66 tests passed. Last good boundary: current App
and retained starter tests, contracts/config/DB/dashboard/dispatch and typechecks.
The test's authoritative target is still-serving immutable App v1. A narrow Vite
fixture loads its exact protocol and auth-contract strings from retained app-v1.json
(with only dependency import relocation), preserving every signing/trust assertion.
No copied verifier, dynamic eval, artifact edits or Platform product behavior changes.
Focused experiment: run the signing workerd test alone; expected supported signature
and all existing target/body/expiry rejection assertions pass. Then a fresh full
gate is required because the first gate stopped before remaining owners.

Retained compatibility fixture: focused workerd signing test passed (1 test), with
all original exact-target/body/expiry/signature assertions. Virtual modules need
explicit TypeScript compilation; the Platform's already-declared esbuild compiles
the exact retained source strings. An attempted Vite-helper import was unavailable
under pnpm's declared dependency boundary and was removed; no dependency was added.
The narrow fixture produces no files or eval. Existing native/cloud fixtures and
immutable artifact bytes remain untouched. Official Vite virtual-module docs were
checked; the pinned plugin/runtime behavior was verified by this actual workerd run.
Second full-gate question: does the final candidate satisfy every deterministic
owner after the confirmed import correction? New evidence: focused retained
compatibility pass and tooling validation; same local disposable targets, no cloud
access, fixture/container teardown unchanged.

Second gate: all App/Platform/Auth/package owners passed; root had one structural
assertion failure (27 files/307 tests passed). test-lanes expected exactly one
Platform Worker plugin, while the explicit retained-source loader adds a second.
Replace that count with an exact ordered plugin-name assertion: only the retained
App v1 loader and @cloudflare/vitest-plugin are admitted. Isolation, maxWorkers=2,
fileParallelism, no Node pool, retry=0 and every lane/discovery assertion remain.
Focused root lane test verifies this guard, then full fresh acceptance is required
because the prior gate stopped before final static/live-D1 checks. Each gate exposed
a distinct confirmed fixture boundary; no unexplained repeat or timeout change.

Final preflight: root resource-lane test passed (7 tests); full static gate passed
(test conventions, architecture, Biome, docs, config scan, Sandbox parity). Existing
Biome warnings remain outside this change. Base checkout is
3853cdf1a3fb213b867308029e5fdea637dba7f5 plus this Task-347 worktree diff.
No new debugging probes/config overrides remain. Third full-gate question is the
complete clean candidate after the exact plugin-inventory assertion; focused
lane and static passes are new evidence. All test owners still execute uncached;
no test, lane, prerequisite, timeout, retry or coverage threshold was dropped.

## Completion report

Implemented: ordinary App-owned signup/login/session/logout, enabled source signup,
per-user Notes, no special first user, no custom internal admission/recovery/admin
implementation, and a generated fresh schema for new databases only.

Engineering evidence:
- Authoritative path reused: existing Hono mount, Better Auth/Drizzle D1 and the
  existing TanStack Form/Router/Query client. No custom credentials/session layer.
- Invariants/atomicity/concurrency: ordinary Better Auth writes with D1 unique email
  and owner FKs; two unrelated registrants succeed with private Notes. No singleton,
  privilege or custom repair/retry protocol. Unknown UI mutations never auto-replay.
- Config/constant ownership: source PUBLIC_SIGNUP_ENABLED=true; runtime secret/origin
  names and validation unchanged. Hash cost, body bounds, rate limits, retry and
  timeout policy unchanged; public verifier input removed only from new App source.
- Frontend/developer proof: actual browser form validation, registration, independent
  sessions, protected-content gating, logout/relogin, Notes, mobile theme reflow and
  D1 restart. Client tests prove safe errors, pending admission and no storage of
  credentials. Both intentionally closed-policy form and HTTP fixtures pass.
- Shortcuts avoided: no createUser fixture endpoint, copied legacy verifier,
  mock D1, skipped retained tests, credential logs, dependency upgrade or deployment.

Research: [Better Auth email/password](https://better-auth.com/docs/authentication/email-password),
[database](https://better-auth.com/docs/concepts/database),
[rate limits](https://better-auth.com/docs/concepts/rate-limit) and
[1.7.7 release notes](https://github.com/better-auth/better-auth/releases/tag/v1.7.7)
checked against pinned installed source. Standard fields/relations, library signup,
signin/session/signout and existing error/Retry-After behavior retained. Cloudflare
[Worker test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/)
and [Vite virtual modules](https://vite.dev/guide/api-plugin#importing-a-virtual-file)
checked; actual workerd proves the retained source loader and crypto compatibility.

Tests:
- Focused real App Worker/D1 authentication/Notes/closed-policy checks: passed.
- App `test`/`check`: passed, 7 files / 33 tests, TypeScript and production build.
- Standalone frozen install plus `check` and actual Chromium reference journey: passed.
- `test:starter:live-d1`: passed independently and again inside final full gate.
- Focused retained App v1 workerd signing test: passed (1 test).
- Focused resource-lane guard: passed (7 tests); tooling TypeScript: passed.
- `check:architecture`, `docs:check`, `check:static`: passed.
- Fresh final `corepack pnpm check`: passed; 27/27 tasks, 0 cache hits,
  2m44.636s. Root 28 files / 308 tests; Platform 38 integration files / 463 tests,
  13 Worker files / 67 tests, 64 unit files / 593 tests, 2 CLI files / 8 tests.
  Existing Biome warnings and expected fault-test runtime diagnostics remain;
  neither was suppressed. Prior failed gates and corrections are recorded above.

Failure/recovery evidence: malformed/weak/oversized signup, duplicate same email,
exact password bytes/hash privacy, unverified/nonprivileged user, anonymous/foreign
Notes access, wrong origin, missing config, safe D1 errors, rate limiting with
Retry-After, retired route 404/no session, intentional closed signup, uncertain
Notes acknowledgement without replay, and real session/data restart persistence.
No provider-internal lost signup response or hosted behavior is claimed.

Provider/cloud/AX evidence: local real workerd/D1/Chromium executed. Cloud, catalog,
rollout and Working/Live acceptance intentionally belong to 350/310; no cloud run.

Docs impact: updated App README/AGENTS, app-standard, testing, local-development
and configuration for current source versus retained v1 and shared responsibilities.
The deleted generated protocol guide is archived byte-for-byte; Task 314 receives
only a historical-link repair, with completion evidence unchanged.

Deviations from task: discovered the still-active Platform signing fixture consumed
mutable authoring source. Migrated only its fixture loading and exact plugin guard
to retained App v1; no Platform/domain implementation or immutable bytes changed.

Follow-ups intentionally not done: 348 dashboard retirement, 349 Platform retirement,
350 immutable publication/eligible rollout and revised 310 hosted acceptance. No
existing Project source, users, data, secrets, applied SQL or selection was changed.

Debug residues: temporary schema directory/scripts and full-check log removed;
standalone/browser/live-D1 fixtures cleaned their owned processes, source, DB and
images. No temporary probes or overrides remain. Standard ignored build/test
outputs and routine tooling logs remain normal verification artifacts. Redacted
first-failure evidence is retained above under this task; no unresolved owned
cloud resources or cleanup.
