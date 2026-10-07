# Task 315 — Generated App Initial-User Password Recovery

**Status:** Queued.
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

- [ ] only a verified control request may reset the recorded first user;
- [ ] Better Auth owns password update/hashing;
- [ ] first-user no-op/unknown/conflict outcomes are explicit and safe;
- [ ] lost/reset outcome is never inferred from simple user existence;
- [ ] no user list, arbitrary user reset, email flow or public admin route;
- [ ] focused Worker/D1, App standalone and root gates pass;
- [ ] live-session revocation semantics are documented accurately.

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
