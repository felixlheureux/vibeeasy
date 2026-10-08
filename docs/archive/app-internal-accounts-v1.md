# Internal first-user protocol v1

This App implements `POST /api/internal/accounts/first-user` for trusted VibeEasy
callers. It is not signup, an admin browser API, or a setup page. Runtime must
supply `VIBEEASY_INTERNAL_ACCOUNTS` as a JSON string with exactly:

```json
{"version":1,"project_id":"prj_01jm000000e008000000000001","target":"working","origin":"https://app.example.com","public_key":"<43-character unpadded base64url Ed25519 raw public key>"}
```

`project_id` is VibeEasy’s canonical lowercase Crockford UUIDv7 encoding; uppercase
or non-UUIDv7 selectors are rejected. `target` is `working` or `live`. The origin must exactly match
`VIBEEASY_APP_ORIGIN` and the receiving URL. No query string is allowed. Missing
or malformed verification configuration fails closed. The projection is public,
verification-only material supplied by Platform runtime composition; it never
contains the signing private key or uses `BETTER_AUTH_SECRET` for caller trust.
Platform supplies this projection through managed Working/Live runtime bindings;
the authoring source requires its separate immutable catalog cutover before new
Projects receive this endpoint. Dashboard BFF/UI integration is separate.
Generated code can modify its own verifier/database; this authenticates inbound
Platform calls, not customer-code assertions of control-plane authority.

## Signed request

Send `Content-Type: application/json`, no cookies, and at most 4096 UTF-8 body
bytes. The envelope is strict: no additional properties.

```json
{"version":1,"project_id":"prj_01jm000000e008000000000001","target":"working","origin":"https://app.example.com","operation":"create","issued_at":1791417600000,"expires_at":1791417660000,"nonce":"<random UUID>","body":{"email":"first@example.com","name":"First","password":"<exact browser-provided password>"},"signature":"<86-character unpadded base64url Ed25519 signature>"}
```

For `status`, body is exactly `{}`. For `reset`, body is exactly
`{"password":"<exact new password>","expected_version":0}`; use the version from
a fresh signed status response. Timestamps are integer Unix milliseconds:
`issued_at <= now < expires_at`, and `0 < expires_at-issued_at <= 60000`.
There is no future-clock allowance. Use a fresh random nonce and signature for
every request, including status; never repeat a password mutation automatically.

The canonical body projection is the JSON array `[email,name,password]` of the
**exact incoming strings**, without trimming or normalizing, or `[password,expected_version]` for reset, or `[]` for status.
Take SHA-256 over UTF-8 `JSON.stringify` of that array, and encode the digest as
unpadded base64url. Sign UTF-8 `JSON.stringify` of this fixed-order array:

```text
["vibeeasy-internal-accounts-v1",project_id,target,origin,"POST",
 "/api/internal/accounts/first-user",operation,issued_at,expires_at,nonce,digest]
```

`src/server/accounts/protocol.ts` owns these bytes and fixed security bounds.
The signer must implement the same projection. D1's nonce primary key admits
only one request. Expired nonces are removed only during authenticated admission;
expiry validation prevents their signatures from becoming valid again. A nonce
write failure or lost result admits no work; request fresh signed status.

After signature validation the App normalizes email (trim/lowercase, max 254
characters) and name (trim, 1–100 characters, no control characters). Password
is preserved exactly, 8–128 characters. Input accepts no confirmation, roles,
user selectors, admin/internal flags or arbitrary IDs. Better Auth's server API
creates a normal `user` and hashes the password; no sign-in/session is created.

## State and recovery

Create and identity status use: `available`,
`unavailable`, `unknown`, or
`created` with only `{id,email}` for the recorded first user. Create returns `created` only after matching the normalized identity and verifying
the exact submitted password against Better Auth’s durable hash. A different
identity or password returns `unavailable`; signed status still reports the
recorded first user. No password-derived operation metadata is persisted. All responses have `Cache-Control: no-store` and no
`Set-Cookie`. Invalid trust/framing returns fixed 401 `unauthenticated`; oversized
requests return 413 `invalid_input`. Replay/uncertain nonce admission returns
409 `unknown`; database inspection/admission failure returns 503 `unknown`.
No password, signature, request body or provider exception is logged. D1 status
projects bounded identity strings, and verification limits stored credential
hashes to 512 bytes; corrupt oversized data fails closed before hash collection.

Closed signup source is an App precondition. Enabling `PUBLIC_SIGNUP_ENABLED`
makes both internal operations unavailable, without a database access. D1 is the
only bootstrap/account truth; PostgreSQL never stores this marker or credentials.

A transactional D1 batch admits one singleton claim only if no user exists. A
claim has a fresh server-owned UUID, normalized identity and a 60-second admission
lifetime. Better Auth's user hook sets both user ID and its private
`bootstrap_claim` field to that token. The unique foreign key references the
claim token with restricted update/delete. Replacing an expired **empty** claim
invalidates its old token: a delayed creator cannot insert even before the new
owner inserts. A committed user prevents replacement regardless of lease age.
The post-user hook permanently records admission completion. A unique
`(provider_id,user_id)` account index prevents duplicate credentials.

Pinned Better Auth 1.7.7 creates the user before hashing/linking credentials;
those operations are not an atomic D1 transaction. A crash after user insertion
but before credentials leaves `unknown`, never available, and cannot be repaired
by retrying create. Later password recovery must handle this state deliberately.
An expired claim with no user and no completed admission can be replaced safely.
Lost acknowledgement after full insertion is recovered through fresh status;
its recorded user/credential identity persists across Worker restarts. Corrupt or
inconsistent markers fail closed. Status uses one coherent primary D1 snapshot
and never mutates business state; its replay ledger is the only status write.

The unpublished authoring schema uses one fresh initial migration. This is not
an upgrade script for existing applications. Retained templates/catalog and
hosted ingress proof are separate release tasks.

## Initial-user password recovery

The same signed endpoint accepts `operation: "reset"`; the operation and exact
password/version projection are signed, with the same expiry, nonce, input bounds
and target checks. No email, user selector or role is accepted. Signed status adds
`recovery: {state: "ready"|"unknown", version}` (corrupt state may omit version).
Identity `created` proves identity only, never password-reset completion.

D1 atomically admits one reset against `expected_version`, increments the version
and records a random non-secret writer token. A competing or delayed old tab
receives `conflict`; it must inspect and obtain human intent before submitting a
new version. The writer has no expiry: expiry cannot stop a delayed credential
update. After an acknowledged Better Auth update and verification of the exact
new credential against Better Auth's durable hash, the writer releases its token
and returns `{state:"reset",version}`. No password or password-derived receipt
is stored in the recovery record. Absent initial users return `unavailable`;
inconsistent identities and uncertain updates return `unknown`.

An exception, interrupted writer, or lost update/settlement response retains the
writer fence. There is no automatic replay, timeout takeover or unlock from user
existence. After any lost HTTP response, inspect signed status and **manually sign
in with the new password**; a ready version alone does not prove this request's
password succeeded. If that fails, try the prior credential. A pending writer
requires operator recovery: stop the target runtime so no old writer can resume,
inspect/repair its App-owned credential state through Better Auth, then clear the
recovery token while retaining the advanced version. Clearing a token while an
old writer can run is unsafe. This intentionally conservative primitive has no
public unlock, email, user-list or general account administration API.

Pinned Better Auth 1.7.7 `admin.setUserPassword` requires an authoritative admin
session even through `auth.api`; it cannot authorize a verifier-only Platform
call. The App uses the supported `createAuthEndpoint.serverOnly` plugin extension
with a trusted closure-selected user, delegating hashing, credential lookup/update
and verification to Better Auth's context. It never exposes an HTTP path or writes
password hashes itself. Its update follows the pinned admin implementation and
creates no sessions. Existing sessions **remain valid**; old passwords are rejected
for new sign-ins. Session revocation is deliberately excluded.
