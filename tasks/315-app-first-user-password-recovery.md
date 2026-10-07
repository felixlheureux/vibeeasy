# Task 315 — Generated App Initial-User Password Recovery

**Status:** Complete — 2026-10-07.
**Priority:** P0
**Parent:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)
**Depends on:** Task 314.
**Successor:** [316 — Platform Account Provisioning Service](316-platform-app-account-provisioning.md)

## Task-size gate and engineering-quality preflight

One App-owned outcome: change the password of the already-recorded initial user via the authenticated App internal boundary. <=3 milestones, auth/server/D1 seam only, no general user administration. Re-run size gate if it requires a separate email/role/session product.

**Authoritative path:** Task 314 internal verifier + first-user identity → templates/app/src/server/auth.ts → pinned Better Auth Admin plugin API → existing App D1. Use the same strict HTTP, replay and safe-error owner; no second signer, auth stack or reset protocol.

**State/race/retry:** Reset changes an existing password; observing that a user still exists does **not** prove the new password was committed. Define an honest reset outcome and operation serialization under concurrent reset requests. On lost response, verify new credential via a supported Better Auth-owned mechanism if safely possible; otherwise return explicit unknown with actionable manual sign-in/recovery and **no blind replay/false success**. A second browser/tab must not silently overwrite a newer recovery result from an old delayed request. Do not persist cleartext/new password in a D1 marker.

**Trust and facts:** Only the target's authenticated VibeEasy control-plane request may reset the exact first user; userId is selected from trusted App bootstrap identity, not body/email. Better Auth owns all hashing. Check **pinned 1.7.7** auth.api.setUserPassword server API and its session behavior against versioned source; the currently published docs describe body {userId,newPassword}, but that is not pinned proof: https://better-auth.com/docs/plugins/admin . Do not claim existing sessions are revoked unless separately demonstrated. Security TTL/replay and bounded inputs reuse Task 314/contract owners.

## Goal and scope

One internal operation (illustrative POST /api/internal/accounts/first-user/reset-password), with a browser-created high-entropy password forwarded only through the verified backend path. This is **credential recovery**, not a forgot-password email or general reset API.

Implementation:
1. Verify target request with Task 314's exact cryptographic boundary and replay rules; resolve only durable first-user identity and current Better Auth credential account. Reject no-user/inconsistent marker or caller-selected user/role.
2. Call pinned Better Auth auth.api.setUserPassword or supported server-only equivalent; do not manually write password hashes/accounts. Apply a minimal concurrency/unknown-outcome policy, with non-secret state only if actually necessary.
3. Add focused real Worker/D1 tests for success, old/new login (including old password rejected for **new sign-ins**), absent first user, cross-Project/target signature, races, lost response and no leakage. Run App standalone check and root corepack pnpm check.

## Acceptance criteria

- [x] only a verified control request may reset the recorded first user;
- [x] Better Auth owns password update/hashing;
- [x] first-user no-op/unknown/conflict outcomes are explicit and safe;
- [x] lost/reset outcome is never inferred from simple user existence;
- [x] no user list, arbitrary user reset, email flow or public admin route;
- [x] focused Worker/D1, App standalone and root gates pass;
- [x] live-session revocation semantics are documented accurately.

## Stop condition

Stop with one credential-recovery primitive. Platform facade (316), BFF/UI (317–318), Live acceptance (310) remain separate.

## Completion report

~~~text
Implemented:
Engineering evidence (path, concurrency, trust, config ownership):
Pinned Better Auth password API and session findings:
Focused/standalone/root tests:
Lost-response proof:
Credential/no-log proof:
Docs:
Deviations and intentionally excluded features:
~~~

## Implementation evidence — 2026-10-07

- Reused the Task-314 signed `POST /api/internal/accounts/first-user` boundary
  with strict `reset` body `{password,expected_version}`. Exact password/version
  bytes, operation, Project/target/origin, expiry and nonce remain authenticated.
  Signed status adds bounded, non-secret recovery version/state. No arbitrary
  user selector, public admin path, session creation or credential response.
- D1 owns singleton reset admission: compare the caller's inspected version,
  atomically increment it and install a random writer token. Concurrent and old
  delayed requests conflict. A successful exact credential verification releases
  only that writer. Unknown outcomes retain a non-expiring fence, including
  after crash or failed settlement; no clock-based takeover or automatic retry.
  After a lost HTTP acknowledgement, manual new/old credential sign-in is the
  actionable recovery path. Operator repair requires stopping old writers before
  clearing the token, retaining the advanced version. This conservative limitation
  is documented; no public unlock/product or password-derived marker was added.
- Better Auth 1.7.7 source (`plugins/admin/routes.mjs`, `api/routes/update-user.mjs`,
  `db/internal-adapter.mjs`) shows `setUserPassword` requires an authoritative
  admin session and permission even on the server. Used its supported server-only
  plugin extension with trusted closure-selected identity instead of synthesizing
  an admin/session. Better Auth context owns hash, update and verification; no
  direct password/account SQL writes. It requires the existing credential account
  with `accountId=userId`. Existing sessions remain valid; old passwords fail
  for new sign-ins. Real Worker/D1 tests demonstrate both.
- Research: checked [official Admin docs](https://better-auth.com/docs/plugins/admin),
  [plugin context docs](https://better-auth.com/docs/concepts/plugins),
  [1.7.7 release notes](https://github.com/better-auth/better-auth/releases/tag/v1.7.7)
  and [D1 database API](https://developers.cloudflare.com/d1/worker-api/d1-database/)
  against installed 1.7.7/adapter 1.7.6 source and actual local workerd/D1.
- Added one CREATE-only authoring migration for reset metadata; preserved the
  existing applied initial migration. A second Drizzle generation reports no
  changes. Retained artifacts and existing Projects are unchanged.
- Focused Worker/D1 suite: 18 tests passed. Includes exact old/new sign-in,
  sessions, absent/inconsistent marker, target/Project forgery, body tampering,
  arbitrary-selector/public-route exclusion, concurrent admission, lost HTTP
  acknowledgement, real D1 credential failure and committed password followed by
  failed settlement. Response/log checks prove fixed safe categories; recovery
  metadata stores only version and random token. No secret configuration changed.
- App `check`: passed typecheck, 44 tests across seven files and production build.
  Fresh independent copy: frozen install and the same 44-test App check passed
  with its own pinned Wrangler 4.136.0 (`/tmp/task315-standalone.log`);
  owned temporary source/install/build fixture removed and absence verified.
  Root `corepack pnpm check`: passed all 27 tasks, 1,771 tests, standalone
  D1 lifecycle and static checks (`/tmp/task315-root-check.log`). Initial restricted focused invocation failed
  before tests at localhost/log permissions; approved runtime execution passed.
  No timeout, sleep, blanket retry or worker cap changed.
- Docs impact: updated `docs/app-standard.md` and App internal protocol for reset,
  signing/version semantics, non-expiring unknown fences and preserved sessions.
  Platform facade, BFF/UI, catalog promotion, hosted acceptance, deployment and
  general user administration remain Tasks 316–318/309–310, outside this task.
