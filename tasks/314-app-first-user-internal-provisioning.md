# Task 314 — Generated App Trusted First-User Provisioning

**Status:** Queued — next executable P0.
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

- [ ] pinned Better Auth server API creates/hashes one first user;
- [ ] App enforces closed signup and verified control request, without public admin API;
- [ ] real concurrent/recovery tests prove at most one first-user account;
- [ ] first-user identity/status survives restart/lost acknowledgement;
- [ ] cross-target, replay, malformed and unauthenticated calls cannot mutate;
- [ ] no /setup UI/code or password/log/metadata leakage;
- [ ] existing auth/Notes, focused, standalone and root gates pass.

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
