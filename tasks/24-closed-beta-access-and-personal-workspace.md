# Task 24 — Closed-Beta Identity, Remote MCP Authorization, and Personal Workspace

**Priority: P0 — first closed-beta product task**

## Goal

Make a newly admitted beta user immediately usable by VibeEasy from a **web-hosted LLM or other standards-compatible remote MCP client** without requiring a local companion process, a manually copied API key, workspace administration, or VibeEasy-specific agent code.

This task establishes three separate boundaries that must not be conflated:

```text
Human identity
  → who owns the VibeEasy account

Delegated client authorization
  → which remote MCP client may act for that human and with which scopes

Workspace ownership
  → which durable VibeEasy workspace/apps the authenticated actor may access
```

The canonical machine path for the beta is a public remote MCP endpoint protected by OAuth. Personal workspace identity remains an internal ownership/authorization boundary rather than something the user or model must discover manually.

## Product contract

The intended first-use path is:

```text
closed-beta invite/admission
→ human signs in through Better Auth
→ exactly one personal workspace exists
→ web LLM adds/connects https://api.vibeeasy.dev/mcp
→ OAuth discovery + browser authorization
→ user approves requested VibeEasy scopes
→ remote client receives resource-bound authorization
→ MCP initialize + tools/list
→ user can immediately list/create/reopen projects without a workspace ID
```

The normal beta path must **not** require the user to:

```text
install a local VibeEasy process
create or paste a permanent VibeEasy API key
paste an auth secret into a model conversation
create a workspace manually
know a workspace ID
select an organization
connect GitHub
understand OAuth client registration
understand membership tables
```

Vendor-specific "Connect Claude", "Connect Gemini", or "Connect ChatGPT" UX may be added later as onboarding/distribution convenience, but it must converge on the same public MCP/OAuth contract. Do not create vendor-specific application services or auth systems.

## 1. Closed-beta admission

Add one deliberately small, durable admission mechanism.

Preferred beta shape:

- existing admitted users can sign in normally;
- a new account can be claimed only through durable beta admission;
- a single-use/revocable invite record or equivalent explicit beta-access record is preferred over a hard-coded allowlist;
- an invite may optionally be bound to a canonicalized email if that improves safety/operations;
- no public self-service signup bypass exists;
- denial is a normal expected user-facing state, not an internal exception;
- revoking beta access does not delete the user's projects/source.

Implement the smallest durable model that fits Better Auth cleanly. A PostgreSQL table such as `beta_invites` / `beta_access` is acceptable. Do not build a general team invitation system.

Possible durable information:

```text
id / opaque invite token hash
email nullable, canonicalized when present
status: invited | claimed | revoked | expired
expires_at nullable
created_at
claimed_at nullable
claimed_by_user_id nullable
```

Raw invite secrets must not be stored when a hash is sufficient.

If Better Auth hooks provide a clean insertion point, use them; do not fork or replace Better Auth.

### Human sign-in

Keep **Better Auth** as the human identity system. The beta UX may use the lowest-friction supported sign-in method (social login, email/password, magic link, etc.), but this task must not couple the durable architecture to one identity provider.

Human sign-in and MCP client authorization are different operations:

```text
human signs into VibeEasy
          ≠
remote LLM receives delegated OAuth authorization
```

### Admission security

- canonicalize email consistently before any email-bound admission lookup;
- never authorize a user merely because a client claims an email;
- admission belongs in the trusted account creation/claim path;
- invite tokens are high entropy, single-use where applicable, revocable, and bounded by expiry when practical;
- existing authenticated accounts remain usable unless explicitly revoked by beta policy;
- do not expose whether another person's email/invite exists through distinguishable public failures.

Add canonical expected errors/pages such as `beta.access_required`, `beta.invite_invalid`, or equivalent only when the public product actually needs them. Do not overload `auth.required` for an authenticated-but-not-admitted actor.

## 2. Public remote MCP is the canonical machine interface

The beta must expose one stable public HTTPS remote MCP endpoint, currently intended as:

```text
https://api.vibeeasy.dev/mcp
```

The complete machine workflow must work when calls originate from a vendor's cloud infrastructure. A local filesystem, localhost callback service, shell helper, browser extension, desktop companion, or client-side VibeEasy daemon must not be required.

This is a product invariant, not merely a Claude/OpenAI/Google integration detail.

The platform must continue using the official MCP TypeScript SDK and the existing Better Auth-based auth stack unless implementation evidence requires a compatible correction.

## 3. Standards-based MCP OAuth contract

Finish the existing OAuth implementation so a standards-compatible remote web client can discover and authorize VibeEasy without manually supplied bearer credentials.

The deployed contract must include the MCP/OAuth mechanisms required by the pinned MCP/Better Auth versions at implementation time, including at least:

```text
protected-resource discovery (RFC 9728 style metadata)
authorization-server metadata
authorization code flow
PKCE S256
resource/audience binding for the MCP resource
refresh-token support where the provider/profile requires it
scope validation
consent
revocation/expiry behavior provided by the auth system
```

Do not hand-roll a second OAuth server beside Better Auth. Extend/configure the existing stack and keep one authoritative authorization path.

### Scope model

Retain one small coherent VibeEasy agent scope model rather than creating vendor-specific scopes. The current scope set is:

```text
apps:read
apps:write
workspace:read
workspace:write
workspace:exec
deployments:write
```

Review it during implementation for the final beta tools, but do not introduce broad wildcard/admin scopes merely to make a client integration easier.

OAuth scopes are necessary but not sufficient authorization. Every app/workspace/deployment operation must continue enforcing the authenticated actor's server-side membership/ownership rules.

## 4. Client identity: CIMD + DCR + narrow compatibility

The beta/MVP targets multiple independent web LLMs. Client registration therefore must support the interoperable mechanisms actually used by the current ecosystem without forking business behavior.

### 4.1 CIMD

Support Client ID Metadata Documents for clients using the current MCP CIMD profile supported by the pinned Better Auth/MCP packages.

The current implementation intentionally rejects unknown CIMD clients because a normal `fetch()` is not safe against DNS rebinding/SSRF. Replace that fail-closed placeholder only with a transport that preserves the security invariant.

The metadata fetch path must, at minimum:

```text
accept only the allowed HTTPS client metadata form
parse/validate the URL before network access
resolve the hostname once
reject private, loopback, link-local, metadata-service, multicast, documentation, and other special-use addresses
pin the chosen resolved address for the connection
preserve TLS certificate/hostname verification against the original hostname
reject redirects unless the current standard explicitly provides an equally safe validated redirect procedure
bound connect/read time
bound response size
require the expected JSON content/metadata shape
avoid leaking response bodies into telemetry/errors
```

Use the runtime primitives available in the pinned Cloudflare Worker environment. Do not weaken the current fail-closed behavior with a DNS-precheck followed by ordinary global `fetch`, because that reintroduces rebinding risk.

Add focused tests for malicious/private destinations, redirect attempts, oversized metadata, invalid TLS/host assumptions where testable, and a successful pinned public fixture.

### 4.2 Dynamic Client Registration (DCR)

Support DCR as a **real compatibility path for the beta/MVP**, not an accidental development bypass. Gemini's current custom remote-MCP flow is one reason this remains important even while CIMD is the preferred modern client-identity mechanism.

Use the pinned Better Auth/MCP capability rather than implementing a parallel registration store/protocol if possible.

DCR must be bounded and safe:

- validate redirect URI rules according to the applicable OAuth/MCP profile;
- do not permit wildcard callbacks or arbitrary origin relaxation merely for convenience;
- constrain registration payload/body sizes;
- apply sensible rate/abuse limits for the closed beta;
- do not grant VibeEasy user/app authorization merely because a client registered successfully;
- preserve normal consent and requested-scope validation after registration.

### 4.3 Pre-registered clients

Permit narrowly pre-registered OAuth clients only when a target host genuinely requires static client credentials/registration. This is a compatibility option, not a reason to create a separate auth flow.

Never commit client secrets to the repository.

## 5. Named web-LLM interoperability targets

The closed beta and MVP explicitly target the web experiences of:

```text
Claude
Gemini
ChatGPT / OpenAI
```

They are **certified interoperability targets**, not special VibeEasy backends.

Task 24 must prove the authentication/discovery portion with real eligible accounts where the vendor exposes the feature:

```text
add/connect the public VibeEasy MCP endpoint
→ client discovers the protected resource / OAuth server
→ client registration/identity succeeds through its supported standards path
→ VibeEasy sign-in + consent succeeds
→ MCP initialize succeeds
→ tools/list succeeds
```

Record for each host:

```text
host/product
account/plan or region constraint relevant to the test
date
registration path used: CIMD | DCR | pre-registered
OAuth result
initialize result
tools/list result
any external vendor limitation
```

A vendor-side account/region rollout limitation must be recorded as such; do not disguise it as a VibeEasy pass. For final beta acceptance, Task 35 requires the full product workflow through all three named hosts using eligible test accounts/regions.

Do not add client-specific MCP tool semantics, hidden prompts, or service branches to satisfy one host. A compatibility correction is acceptable only when it remains valid for the shared remote MCP contract.

## 6. Personal workspace bootstrap

Ensure every admitted user has exactly one default personal workspace.

The operation must be idempotent under:

```text
repeated sign-in
concurrent first requests
retry after DB timeout
account already partly bootstrapped
```

Use PostgreSQL constraints to make duplicate personal workspaces/memberships impossible rather than relying on a request-local check.

Choose a durable representation that preserves future multi-workspace support. Use an explicit workspace kind/owner relation or another deterministic one-to-one representation. Never infer personal ownership from a mutable display name such as `Personal`.

The bootstrap must create/converge:

```text
workspace
workspace_members(role = owner)
```

atomically inside PostgreSQL where possible.

Do not contact GitHub or Cloudflare while creating the personal workspace.

## 7. Resolve ordinary personal-project ownership internally

Add one authoritative application-level operation for resolving the authenticated actor's personal/default workspace.

Do not duplicate personal-workspace resolution queries in:

```text
REST
MCP
control panel
AppsService
```

Task 25 will use this operation so ordinary personal-project calls become:

```text
apps.list()
apps.search(...)
apps.create({ name })
```

rather than requiring:

```text
apps.list({ workspace_id })
apps.create({ workspace_id, ... })
```

Workspace identity remains a durable authorization boundary and preserves the future team/org path. It is simply not part of normal personal-project ergonomics.

If an impossible invariant occurs (for example two personal workspaces exist despite the database constraint), treat it as reportable platform corruption rather than arbitrarily choosing one.

## 8. Human beta administration

Do not build a full admin UI.

Provide a documented, auditable way for the maintainer to issue/revoke beta admission before launch, for example a small protected repository command using existing DB tooling.

The maintainer must not need to edit source and redeploy just to invite one tester.

Do not build team invitations, organization administration, entitlement management, or billing here.

## 9. Do not add permanent agent API keys for the beta

The canonical client authorization mechanism is OAuth delegation.

Do **not** add an account-wide permanent VibeEasy API key or require testers to paste a bearer secret into their LLM.

If future evidence identifies an important standards-compatible client that genuinely cannot complete the OAuth profile, treat an app-scoped short-lived token as a separately reviewed compatibility feature. It is not part of this task and must not become the default path.

## 10. Automated tests

Use PostgreSQL 18 Testcontainers for durable admission/workspace behavior and protocol-level/integration tests for OAuth/MCP behavior.

Prove at least:

### Admission/workspace

- admitted new user can complete account bootstrap;
- non-admitted new user cannot claim/create a beta account;
- invite/access claim is concurrency-safe and idempotent;
- existing admitted user can sign in repeatedly;
- personal workspace creation is idempotent;
- concurrent bootstrap attempts still produce one workspace and one owner membership;
- membership/ownership constraints are enforced by PostgreSQL;
- bootstrap recovery works if a workspace already exists and the request is retried;
- revoked/invalid admission does not leak project/source information;
- no GitHub/Sandbox call is involved in workspace bootstrap.

### OAuth/MCP

- unauthenticated MCP request returns the expected protected-resource/auth challenge behavior;
- protected-resource metadata names the correct MCP resource/authorization server;
- authorization-server metadata exposes the required supported mechanisms;
- authorization code + PKCE S256 succeeds;
- invalid/mismatched resource/audience is rejected;
- unsupported scopes are rejected;
- refresh behavior works according to the configured auth profile;
- consent cannot silently expand scopes;
- CIMD succeeds through the safe pinned transport and rejects unsafe destinations;
- DCR registration + subsequent authorization succeeds through the real Better Auth integration;
- malicious redirect registrations are rejected;
- resource-bound token authorizes `/mcp` and cannot be treated as a generic platform/admin credential;
- MCP `initialize` and `tools/list` succeed through the deployed/public handler contract.

Use the real Better Auth integration for protocol behavior. Mock only narrow network/provider boundaries needed to make security cases deterministic; retain real integration coverage proving the complete auth handler path.

## 11. Documentation impact when implemented

When this task becomes true, update active documentation in the same implementation change:

- `docs/architecture.md` — public remote MCP + OAuth delegation boundary, client identity compatibility, admission, personal workspace invariant;
- `docs/local-development.md` — local/test admission plus OAuth/CIMD/DCR test setup;
- `AGENTS.md` — lock the durable invariant that public remote MCP and web-hosted clients are first-class and vendor integrations must converge on the shared contract;
- any auth/security document owned by the repository documentation map.

Do not document beta invite secrets, tester emails, OAuth client secrets, or temporary release evidence.

## Verification

Run focused auth/bootstrap tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Also perform focused deployed authentication smoke tests against the named web clients before considering the interoperability portion complete.

## Acceptance criteria

- public beta registration is closed and admission is durable/revocable;
- admitted users authenticate through the existing Better Auth identity system;
- the public remote `/mcp` endpoint works without a local companion process;
- OAuth discovery, authorization code + PKCE, resource binding, scopes, consent, and refresh behavior satisfy the current supported MCP profile;
- safe CIMD metadata retrieval replaces the current fail-closed placeholder without introducing DNS-rebinding/SSRF exposure;
- DCR works as a supported compatibility path;
- Claude web, Gemini web, and ChatGPT web can each complete the real authentication/discovery flow using an eligible test account/region;
- no vendor-specific application-service/auth fork is introduced;
- no permanent account-wide agent API key is introduced;
- every admitted user converges to exactly one personal workspace + owner membership;
- personal workspace bootstrap is safe under concurrency/retry;
- ordinary project APIs can resolve personal ownership without user-visible workspace navigation;
- tests use real PostgreSQL and the real Better Auth/MCP integration for durable/protocol invariants;
- active docs are updated when the implementation becomes true.

## Non-goals

- No VibeEasy-owned LLM or chat UI.
- No vendor-specific agent runtime.
- No permanent personal access token/API-key product.
- No requirement to publish/list VibeEasy in Claude/Gemini/OpenAI directories during the closed beta; custom/developer connection paths are sufficient if they exercise the same production MCP endpoint.
- No team invitations.
- No organizations product.
- No workspace switcher.
- No roles beyond the existing workspace model.
- No billing/plan enforcement.
- No public waitlist product.
- No admin dashboard.
