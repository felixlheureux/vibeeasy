# Task 314 — Generated App Trusted First-User Provisioning

**Status:** Complete.
**Priority:** P0
**Parent:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)
**Depends on:** completed Task 306.
**Successor:** [315 — App Initial-User Password Recovery](315-app-first-user-password-recovery.md)

## Task-size gate

One dominant App-owned outcome: a trusted internal first-user creation/status primitive. Limit the implementation to the generated App's auth/router/D1 seam and focused tests, <=3 milestones. If the signer/protocol or D1 invariant requires a separate mergeable subsystem, stop and split before implementation; do not resurrect Task 307 as the shortcut.

## Engineering-quality gate — preflight

**Authoritative path:** templates/app/src/server/index.ts → server/routes/auth.ts (public admin routes closed) → server/auth.ts createAuth(env) → server/db/schema.ts/migrations → Better Auth. Existing App Worker/D1 tests and safe Hono errors are the reference. PUBLIC_SIGNUP_ENABLED in src/shared/auth-policy.ts remains authoritative.

**State/race/retry:** Target D1 is the sole account/bootstrap truth. A read of zero users followed by createUser is not atomic. Specify the smallest SQLite/D1 atomic admission/fencing mechanism and prove stale/delayed owners cannot each create a user, even across failure and lease expiry. A crash after Better Auth insertion but before acknowledgement must be reconcilable; a failed claim with no user must be recoverable. Preserve first-user identity in a tiny App-owned durable record where necessary, never in control-plane PostgreSQL. No generic lock service.

**Trust:** The internal endpoint is addressable on App origins and must reject unsigned/replayed/mismatched requests. Do not treat env.BETTER_AUTH_SECRET (readable to generated server code) as a private-only Platform calling credential. Define a signed, versioned body or prove an existing trusted ingress isolates it. Prefer verification-only material at the App; Platform private signing authority must not enter generated/browser/customer code. Reject caller-provided internal/admin flags. Constant-time comparisons where applicable.

**Guarantees/config:** Verify pinned Better Auth 1.7.7 server createUser signature/hash behavior, actual Workerd Web Crypto and D1 atomic guarantees, relevant TTL/replay semantics. Classify protocol/size/expiry bounds in contracts/owning code and any key projection in canonical configuration, not random env flags. Record official docs/source, actual pinned runtime and consequences.

**Contract/frontend applicability:** This is internal App HTTP, **not** public MCP/REST. App-specific strict input/status contract is server-validated; do not import @vibeeasy private monorepo packages into generated App. Safe errors and no logging; frontend/dashboard belongs to later tasks.

## Goal

Expose a narrow internally authenticated App first-user API (illustrative route: POST /api/internal/accounts/first-user) and signed/read-only status inspection. It is never public signup or a human /setup ceremony. Better Auth creates and hashes the user.

## Locked behavior

- Preconditions **at the App**: verified target identity/runtime/origin, Accounts-capable App deployment, PUBLIC_SIGNUP_ENABLED=false, no pre-existing Better Auth user and no completed first-user record. Verify all after serial admission, not just in the Platform.
- Input: bounded normalized email/name and exact browser-provided password; no password confirmation, role, selectors, arbitrary user IDs or admin flags. Do not trim/transform password. Create with auth.api.createUser using role=user/default, never manual SQL account/password insertion.
- Status returns only a safe bounded state for a trusted caller: available, created (with recorded first user/email), unavailable/unknown. No public user enumeration, account listing or raw provider objects.
- Signed request binds protocol version, exact canonical App origin/Project and Working or Live target, method/path/operation, identity, timestamp/expiry, replay value and canonical body digest. Ensure bytes/projection match the later Platform signer; no query string credentials. The App must reject expired, future, replayed, wrong-target and cross-Project requests. Handle replay and uncertain nonce writes safely under D1.
- No /setup credential UI, setup code, HMAC bucket, setup link, self-service register path, auto-sign-in for internal provisioning or Set-Cookie forwarding.
- Existing /login, /signup closed policy, sessions/Notes and /health must continue working. Remove Task 306's reserved /setup placeholder and ensure generated route tree/build matches.

## Implementation milestones

1. **Pinned protocol and authenticated endpoint**: trace actual runtime bindings; choose/record verifier-only signature or proof of non-public trusted ingress; define canonical internal shape, strict framing, safe errors and negative signature proofs. No public admin/plugin route exposure.
2. **Atomic App-owned first-user operation and inspection**: one minimal D1 claim/first-user identity mechanism with proven multi-request, crash and stale-owner safety. Better Auth performs all credential writes; return only non-secret authoritative status. No local-only in-memory guard.
3. **Focused proof and cleanup**: remove reserved placeholder, prove with actual App Worker/D1 and standalone check; document the narrow App internal API for Platform Task 316.

## Failure/recovery cases

- two different/same first-user submissions simultaneously, incl delayed prior owner;
- existing Better Auth user or changed signup source;
- createUser commits then handler/transport response is lost; inspect claimed email/identity and attempt equivalence before declaring success;
- claim held after crash with no created user; recover without overlapping in-flight creator;
- corrupted/inconsistent marker, D1 error, missing verifier: fail closed/unknown;
- expired/wrong-target/replayed signature or forged body: no mutation.

## Verification

Run focused App workerd/D1 tests, standalone App frozen install/check and root corepack pnpm check. Real D1 races must exercise the actual SQLite constraints, not mocked counts. Keep cloud/provider proof for Task 310; do not falsely claim that standalone proof establishes production ingress.

## Acceptance criteria

- [x] pinned Better Auth server API creates/hashes one first user;
- [x] App enforces closed signup and verified control request, without public admin API;
- [x] real concurrent/recovery tests prove at most one first-user account;
- [x] first-user identity/status survives restart/lost acknowledgement;
- [x] cross-target, replay, malformed and unauthenticated calls cannot mutate;
- [x] no /setup UI/code or password/log/metadata leakage;
- [x] existing auth/Notes, focused, standalone and root gates pass.

## Stop condition and non-goals

Stop at the App trusted create/status primitive; do not add password reset (315), Platform transport (316), BFF (317), UI (318), artifact cutover (309), generic admin interface or hosted provider work.

## Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariant/atomicity/concurrency:
- key/signature/replay trust model:
- config/constant owner:
- schema/contract and no-secret proof:
Research (pinned Better Auth / D1 / Workerd):
Tests (focused, standalone, root):
Failure/recovery evidence:
Provider/cloud evidence not claimed:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~


## Execution evidence — 2026-10-07

Implemented:
- Reused App Hono composition → strict internal accounts route → App-owned first-user service → existing `createAuth(env).api.createUser` and Drizzle/D1 schema. Public admin and signup routes remain closed; `/setup` is removed and Vite regenerated the route tree.
- Ed25519 v1 signed create/status envelopes bind canonical Project/Working-or-Live/origin, fixed POST/path/operation, exact pre-normalization identity/password projection digest, timestamps and UUID nonce. Only raw public verification material enters App runtime; no private key/session-secret caller authentication. Missing projection fails closed. Platform signer/runtime projection remains Task 316.
- D1 transactional singleton admission checks zero users, and a unique restricted user→claim-token FK invalidates delayed owners after expired empty-claim replacement. A user insertion blocks replacement indefinitely. Better Auth's post-user hook preserves completed admission; credentials use its own hash/write API and a unique provider/user index. No credential SQL, generic lock or in-memory guard.
- Signed primary-snapshot status returns bounded available/created/unavailable/unknown. Create reconciliation additionally matches normalized email/name and verifies the submitted password with Better Auth, without password-derived operation metadata. Partial user-before-credential insertion stays unknown. Empty failed claims recover after expiry; uncertain nonce writes admit no work.
- App-owned fixed protocol bounds: 4 KiB envelope, 60-second signature and empty-claim lifetimes, canonical base64url encodings, no future-clock allowance and 512-byte stored-hash verification input. D1 rechecks expiry at nonce admission. SQL bounds identity projection before collecting corrupt rows. No cookies, sign-in, raw provider errors or logs.
- Unpublished authoring initial migration and Drizzle metadata regenerated in place, following Task 306's initial-schema precedent. A second generation reports no changes. This avoids an unsupported production ALTER migration; no retained artifact, existing Project, control-plane migration/reset or hosted resource changed.
- The two obsolete untracked Platform setup-code files present at session start were removed with explicit human approval. Existing concurrent task-index edits were preserved.

Research:
- Inspected pinned Better Auth 1.7.7 admin `createUser`: no HTTP/headers are supplied to the trusted server call, default role is user, and the provider inserts the user, then hashes and links credentials. The Drizzle adapter 1.7.6 does not enable transactions by default. D1 cannot make that entire sequence atomic; the implementation fences admission and preserves partial-write uncertainty instead.
- Checked official [Better Auth admin API](https://better-auth.com/docs/plugins/admin) and [1.7.7 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.7), [D1 database/batch/session API](https://developers.cloudflare.com/d1/worker-api/d1-database/), [D1 SQLite statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/), [D1 release notes](https://developers.cloudflare.com/d1/platform/release-notes/), [Workers Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Authoring pins retain compatibility date 2026-09-18, Workers types 5.20260921.1, Vite plugin 1.57.0, Vitest plugin 1.3.6 and Wrangler 4.136.0. Root test runtime uses its pinned Wrangler 4.147.0. Actual workerd proves raw Ed25519 verification, D1 transactions/FKs/uniqueness/primary sessions and database-clock admission; no new compatibility flags or provider assumptions were inferred from mocks.

Failure/recovery evidence:
- Actual concurrent same/different identities and concurrent nonce replay; exactly one first-user account, no session/cookie.
- Old creator resumes both before and after replacement's user insert; FK rejects the old token. No expired ownership can insert another user.
- Empty expired claim recovers; committed user without credential cannot be released despite expiry and remains unknown.
- Fresh factory/status recovers lost acknowledgement. Identical credentials reconcile; changed email, name or password never declare created.
- Existing user, open-signup source, corrupt/oversized/empty marker, oversized credential hash, missing verifier and D1 nonce-table failure fail closed. Signature/body forgery, expiry/future, wrong Project/target/origin, query strings, malformed/privileged bodies and oversize ingress cannot mutate.
- Initial restricted local run could not bind localhost or write Wrangler logs; approved local execution resolved the prerequisite. During baseline regeneration Drizzle required its empty journal to exist; restored it and regenerated successfully. Typecheck caught nullable email narrowing, which was fixed. No timeout, retries or worker caps changed; tests were not weakened.

Validation:
- Initial focused actual workerd/D1: 8/8; strengthened intermediate focused: 11/11. Final standalone frozen install/App check and real Chromium login/session/Notes/closed signup/logout plus D1 restart passed with verified owned cleanup (`/tmp/task314-standalone-final.log`). Final authoring suite contains 39 tests (23 Worker/D1 and 16 client), including 14 first-user tests.
- Initial full root gate: all 27 tasks passed (`/tmp/task314-root-check.log`). Final root gate passed all **27 tasks / 1,766 tests** (`/tmp/task314-root-check-final.log`); no hosted acceptance claimed.
- Docs check, narrow App typecheck, stable Drizzle generation and diff whitespace checks passed.

Docs impact: updated architecture/code boundaries, App standard, configuration ownership, testing/local-development guidance, App README/AGENTS and the narrow [internal signer/protocol contract](../docs/archive/app-internal-accounts-v1.md). No public MCP/REST change; no AX tool change.

Deviations: verification-only key projection is specified but not deployed here because Platform transport belongs to Task 316. The task’s atomic guarantee applies to first-user admission, fencing and account cardinality; pinned Better Auth’s separate writes are explicitly reconciled rather than falsely described as one transaction.

Follow-ups intentionally not done: password reset (315), Platform signer/facade (316), BFF (317), dashboard UI (318), retained artifact/catalog cutover (309), hosted Working/Live/physical recovery acceptance (310). No deployment or provider-cloud proof claimed.
