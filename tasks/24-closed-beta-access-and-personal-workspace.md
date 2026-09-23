# Task 24 — Closed-Beta Identity, Remote MCP Authorization, and Personal Workspace

**Priority:** P0

## Goal

Make a newly admitted beta user immediately usable from a standards-compatible remote MCP client without a local companion, permanent API key, manual workspace setup, or VibeEasy-specific agent code.

When complete, the supported beta path is:

```text
beta admission
→ human sign-in on the dedicated auth Worker
→ exactly one personal workspace exists
→ remote client discovers platform /mcp as the protected resource
→ platform resource metadata points to the canonical auth Worker authorization server
→ OAuth authorization code + PKCE + consent on the auth Worker
→ client identity through CIMD, DCR fallback, or explicitly pre-registered compatibility
→ resource-bound token for platform /mcp
→ platform validates the token through the Task 46 resource-server contract
→ modern MCP connection/tool discovery
→ ordinary project APIs resolve personal ownership internally
```

This task establishes **identity + delegated authorization + personal ownership**. It does not implement Task 25's full natural project lifecycle.

## Why now / dependency

Task 46 must already be complete. This task extends the separated auth/platform topology; it must not reintroduce Better Auth authorization-server ownership into `apps/platform`.

Task 46 is authoritative for the service boundary:

```text
auth Worker
= Better Auth server, human sessions, OAuth authorization/token endpoints,
  authorization-server discovery/JWKS, CIMD/DCR, sign-in/consent

platform Worker
= /mcp protected resource, /v1 REST control plane, Apps/Workspace/Deployment domains,
  domain authorization, resource-server token validation
```

The shared PostgreSQL database remains the durable source of VibeEasy identity/workspace/application state. Service separation is not permission to duplicate auth persistence.

## Required context

Read before editing:

```text
- AGENTS.md
- docs/README.md
- docs/architecture.md
- docs/agent-interface.md
- docs/code-architecture.md
- docs/testing.md
- docs/external-dependency-research.md
- tasks/46-separate-auth-worker.md and its completion report
- Task 38 implementation if landed
- current implementation paths below
```

Better Auth, MCP OAuth, CIMD/DCR, browser cookie behavior, and Cloudflare networking are fast-moving. Follow `docs/external-dependency-research.md` before coding.

## Current implementation / starting map

Inspect the **post-Task-46 tree** rather than assuming old paths survive literally.

Expected starting areas:

```text
- apps/auth/**                         # Better Auth/OAuth/session ownership after Task 46
- apps/platform/src/mcp/**             # MCP protected-resource/resource-server boundary
- apps/platform/src/http/**            # REST identity + product authorization boundary
- packages/db/src/schema/auth.ts
- packages/db/src/schema/workspaces.ts
- packages/db/src/schema/index.ts
- packages/db/migrations/**
- auth-focused integration/runtime tests
- platform protected-resource tests
- deployed cloud auth/MCP helpers from Task 12
```

Known current product gaps:

```text
- closed-beta admission is not yet the durable public-account gate;
- one personal workspace per admitted user is not yet DB-enforced;
- CIMD unknown-client retrieval is intentionally fail-closed until a safe transport exists;
- DCR compatibility must be enabled only through the supported Better Auth mechanism;
- named client interoperability must be proven against the separated auth-origin → platform-resource flow.
```

Paths are starting points, not permission to overwrite newer correct code.

## Locked decisions / invariants

```text
- Better Auth remains the single human identity + OAuth authorization-server implementation.
- Better Auth server ownership stays in the dedicated auth Worker established by Task 46.
- apps/platform must not regain /api/auth/*, auth-server discovery/JWKS, sign-in, consent, or token-endpoint ownership.
- public remote MCP is the canonical machine interface.
- platform /mcp is the OAuth protected resource; the OAuth resource/audience is the canonical platform /mcp URL, not the auth origin.
- the platform Worker validates auth-issued access tokens using the Task 46 issuer/JWKS/resource-server contract.
- authentication/token validity is distinct from product authorization; workspace/app membership remains enforced by platform application services.
- preserve the Task 46 REST identity/session boundary; do not assume auth-origin cookies automatically authenticate platform-origin REST.
- modern MCP 2026-07-28 is the beta protocol profile unless current verified upstream behavior changes it.
- CIMD is preferred where safely supportable.
- DCR is a real compatibility path, not a development bypass.
- no permanent account-wide agent API key.
- one admitted user has exactly one durable personal/default workspace.
- workspace identity remains internal for ordinary personal project calls.
- OAuth scopes are necessary but every domain still enforces server-side ownership/membership.
- no vendor-specific application-service/auth fork.
- no GitHub/Cloudflare side effect during personal-workspace bootstrap.
- the auth Worker and platform Worker receive only the secrets/configuration each role requires.
```

If current upstream behavior invalidates a mechanism, preserve these product/security invariants using the current supported mechanism.

## Implementation decisions still open

```text
- exact durable admission table/shape
- exact DB representation for one personal workspace per user
- exact maintainer invite command name
- exact DCR option names in the pinned Better Auth packages
- whether safe CIMD pinned transport is implementable in the current Worker runtime
- exact hook/location used by the auth Worker to converge admission + personal workspace state
```

Do not leave the personal-workspace uniqueness mechanism open: it must be DB-enforced.

## Scope

This task includes:

```text
- durable closed-beta admission
- DB-enforced exactly-one personal workspace per admitted user
- application-level PersonalWorkspace resolver/service
- trusted admission integration into the auth Worker account/sign-in lifecycle
- verification of the separated auth-origin OAuth → platform-origin MCP protected-resource flow
- safe CIMD support if current Worker primitives satisfy the security invariant
- bounded Better Auth DCR compatibility
- maintainer admission tooling
- deployed Claude/Gemini/ChatGPT auth/discovery smokes where eligible
- expose the personal-workspace resolver for Task 25
```

### Expected to change

```text
- apps/auth/**
- packages/db/src/schema/workspaces.ts
- packages/db/src/schema/index.ts
- packages/db/migrations/**
- small admission/personal-workspace application module(s)
- auth Worker focused tests
- platform resource-server auth tests only where the Task 24 contract adds coverage
- cloud auth/interoperability helpers where needed
```

### May change if required

```text
- packages/protocol/src/errors.ts
- apps/platform/src/http/** only to consume the existing Task 46 identity boundary, not to host Better Auth
- apps/platform/src/mcp/** only for compatible resource-server assertions/metadata required by current OAuth/MCP behavior
- package scripts for maintainer admission command
```

### Do not change in this task

```text
- move Better Auth server endpoints back into apps/platform
- Apps search/rename/archive lifecycle
- GitHub provisioning semantics
- Sandbox behavior
- browser/code/deployment features
- public API-key product
- team/org workspace UX
```

## External research questions

Before coding, verify the pinned implementation and official upstream answers to:

```text
1. What are the exact current Better Auth MCP/CIMD/DCR APIs and registration behaviors in the installed versions?
2. What protected-resource metadata, authorization-server metadata, issuer/JWKS, PKCE, scope, refresh, resource/audience semantics must the Task 46 two-origin topology expose?
3. Does current Better Auth provide the needed hooks for server-side beta admission and post-account personal-workspace convergence inside apps/auth?
4. Can current Cloudflare Worker networking implement CIMD metadata fetching with single resolution/address pinning while preserving TLS hostname verification, redirect bounds, timeout, and response-size bounds?
5. For Claude, Gemini, and ChatGPT/OpenAI remote MCP clients, what client-registration/auth path is actually supported today for eligible account/plan/region combinations?
```

Record concise implementation consequences before editing.

# Implementation playbook

## Milestone 1 — Add durable admission + personal-workspace schema

### Deliverable

One migration establishes:

```text
durable admission state
DB-enforced exactly-one personal workspace per user
owner membership integrity
```

### Implementation direction

Prefer an explicit durable ownership relation such as:

```text
workspaces.kind = personal | ...future
workspaces.owner_user_id
unique personal owner constraint
```

or another representation with equivalent PostgreSQL-enforced uniqueness.

Do not rely on workspace name/slug, first membership row, or SELECT-then-INSERT without a unique constraint.

Keep `workspace_members` as the authorization/membership representation for future team workspaces.

Store high-entropy invite/access tokens as hashes when raw recovery is unnecessary.

### Expected touch points

```text
- packages/db/src/schema/workspaces.ts
- packages/db/src/schema/index.ts
- packages/db/migrations/**
- focused PostgreSQL integration tests
```

### Validate before continuing

```bash
# run the repository's current focused DB/integration command from docs/testing.md
```

Also assert:

```text
- unique personal owner is enforced by the DB
- concurrent claims cannot create duplicate personal workspaces
- invite single-use/revocation/expiry behavior is deterministic
```

**Gate:** do not wire auth hooks while duplicate personal ownership remains possible.

## Milestone 2 — Add one PersonalWorkspaceService / ownership resolver

### Deliverable

One application seam owns:

```text
ensurePersonalWorkspace(principal)
resolvePersonalWorkspace(principal)
```

or equivalent methods.

### Implementation direction

It owns transaction/convergence behavior. REST/MCP/apps transports must not duplicate personal-workspace lookup logic.

Ensure must be idempotent under repeated sign-in, concurrent first requests, response retry, and partially existing membership state. Resolve must fail on impossible invariant corruption rather than choosing arbitrarily.

### Validate before continuing

Run focused database/application integration tests.

**Gate:** fix failures before connecting the auth lifecycle.

## Milestone 3 — Wire beta admission into the dedicated auth Worker

### Deliverable

An unadmitted human cannot create/claim a beta account; an admitted user can, and successful trusted account setup converges the personal workspace.

### Implementation direction

```text
1. Use supported Better Auth hooks in apps/auth; do not fork Better Auth.
2. Admission checks are server-side and durable.
3. Do not trust a user-supplied email outside the verified identity flow.
4. Public failures must not enumerate another user's admission/invite state.
5. Converge the personal workspace through PersonalWorkspaceService.
6. Do not call GitHub/Cloudflare in account bootstrap.
```

The platform Worker consumes the resulting identity through Task 46's resource/session boundaries; it does not own account creation.

### Validate before continuing

Run focused auth Worker + PostgreSQL integration tests, including repeated/concurrent setup.

**Gate:** account/admission/workspace tests must be green before compatibility work.

## Milestone 4 — Verify the two-origin OAuth/MCP core

### Deliverable

The already separated auth/platform topology satisfies the beta authorization contract.

### Implementation direction

Prove through real handler/integration coverage:

```text
platform protected-resource metadata
→ canonical auth authorization server
auth authorization-server metadata/JWKS
authorization code + PKCE S256 on auth origin
resource = canonical platform /mcp
scope rejection
consent cannot expand requested scopes
refresh behavior supported by current profile
platform /mcp accepts the valid auth-issued resource token
wrong issuer/resource/audience/signature is rejected
```

Reuse Task 46's resource-server mechanism. Do not reconstruct Better Auth inside platform for test convenience.

### Validate before continuing

Run focused auth + platform boundary integration tests.

**Gate:** do not add CIMD/DCR complexity while the base two-origin OAuth/resource flow is red.

## Milestone 5 — Implement safe CIMD if current Worker primitives permit it

### Deliverable

Replace the fail-closed CIMD metadata transport only if the security invariant can be satisfied.

### Implementation direction

At minimum:

```text
validate HTTPS metadata URL
→ canonical host/port/path
→ resolve once
→ reject private/loopback/link-local/metadata/multicast/special-use results
→ choose/pin allowed address
→ connect using pinned address while validating TLS against original hostname
→ bounded safe redirects
→ bounded timeout/response bytes
→ validate expected metadata content
→ never log response bodies/secrets
```

If current Cloudflare primitives cannot preserve address pinning plus TLS hostname verification, keep unknown-client CIMD retrieval fail-closed and use DCR/pre-registration for beta compatibility.

### Validate before continuing

Use deterministic malicious fixtures for private targets, metadata/link-local targets, unsafe redirects, oversized responses, invalid metadata, and a valid public fixture where supported.

**Gate:** no ordinary global-fetch fallback is acceptable.

## Milestone 6 — Enable bounded Better Auth DCR compatibility

### Deliverable

Current Better Auth-supported DCR is enabled only on the auth Worker using verified installed options.

### Implementation direction

```text
- no parallel custom registration store
- redirect URI validation remains standards-compliant
- registration grants no user authorization by itself
- normal consent/scopes/resource binding still apply
- body/rate limits suit closed beta
- no wildcard/arbitrary redirect relaxation
```

DCR is client registration only; platform MCP transport remains the supported modern profile.

### Validate before continuing

Prove valid registration, malformed/unsafe registration rejection, and DCR client → auth OAuth → platform MCP success.

## Milestone 7 — Add maintainer beta-admission command

### Deliverable

A small auditable repository command can issue, revoke, and optionally inspect admission status.

### Implementation direction

Use existing DB/application logic. Do not create an admin dashboard. Never print stored token hashes/private credentials; if issuing a raw one-time token, print it only at creation.

### Validate before continuing

Run against a local/dev test database by default, never production implicitly.

## Milestone 8 — Prove named-host auth on the deployed two-origin topology

### Deliverable

Using eligible current accounts/regions, test the same public VibeEasy MCP resource with Claude, Gemini, and ChatGPT/OpenAI.

Record:

```text
host/product
account/plan/region relevant to availability
date
public auth origin
public platform /mcp resource
client identity path: CIMD | DCR | pre-registered
OAuth result
modern MCP connection/discovery result
tools visible
vendor-side limitation if blocked
```

Do not weaken VibeEasy around vendor rollout restrictions.

**Gate:** a skipped/unsupported host is an external limitation, not a pass.

## Milestone 9 — Expose personal ownership resolver for Task 25

### Deliverable

Apps code can consume the personal-workspace resolver internally without accepting a public `workspace_id` in the ordinary personal flow.

Do not prematurely implement Task 25's lifecycle surface.

Add tests proving two clients for the same principal resolve the same personal workspace while app-specific operations still select apps explicitly.

## Milestone 10 — Docs + full validation

Update durable implemented truth, including the Task 46 topology and Task 24 admission/personal-workspace behavior.

# Cross-cutting implementation rules

```text
- auth Worker owns identity/OAuth server semantics; platform remains a resource/control server
- platform application services own product authorization
- no raw provider/internal IDs in public auth contracts
- no network auth-server call on every MCP request when Task 46 local/JWKS verification applies
- no shared cross-worker secret merely for convenience
- no vendor-specific auth fork
- no new generic framework/package
```

# Failure / recovery cases to implement

```text
- concurrent first account/personal-workspace setup
- revoked/expired/already-used admission
- impossible duplicate/corrupt personal-workspace state
- invalid/expired/wrong-issuer/wrong-resource access token
- consent scope expansion attempt
- unsafe CIMD metadata target/redirect
- malformed or unsafe DCR registration
- eligible external client cannot complete auth because of vendor rollout/configuration
```

# Tests

Required focused coverage:

```text
- PostgreSQL admission/personal-workspace invariants
- auth Worker account/admission hooks
- auth authorization-server metadata/OAuth/PKCE/consent/resource binding
- platform protected-resource metadata + resource-server token validation
- same principal resolves one personal workspace
- CIMD safety behavior
- DCR registration + auth → platform MCP flow
```

Follow `docs/testing.md` for tier/folder/secrets/network conventions.

# Verification ladder

Run in this order:

```bash
# focused DB/admission/personal-workspace tests
# focused auth Worker tests
# focused platform protected-resource tests
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Use equivalent package commands if Task 46 chose a different auth package name.

Then run deployed named-host auth smokes where eligible.

A skipped/unconfigured external suite is **not** a pass; report it accurately.

# Documentation impact

Update only docs whose durable implemented contract changes, expected at least:

```text
- docs/architecture.md
- docs/local-development.md
- docs/agent-interface.md if public OAuth/discovery behavior changes materially
- docs/doppler-bootstrap.md only if new admission/auth configuration keys are required
```

Do not document temporal vendor credentials or invite secrets.

# Acceptance criteria

- [ ] Task 46's dedicated auth Worker remains the only Better Auth authorization-server owner;
- [ ] platform remains the MCP/REST resource/control server and does not regain Better Auth routes;
- [ ] beta admission is durable/revocable and blocks new unadmitted account claim;
- [ ] exactly one personal workspace per admitted user is DB-enforced and concurrency-safe;
- [ ] Better Auth remains the single human identity/OAuth implementation;
- [ ] public `/mcp` works from cloud-hosted clients without a local helper or permanent API key;
- [ ] platform protected-resource discovery identifies the canonical auth authorization server;
- [ ] OAuth authorization/PKCE/consent occurs on auth origin with `resource` bound to platform `/mcp`;
- [ ] platform validates auth-issued tokens according to the Task 46 issuer/JWKS/resource contract;
- [ ] wrong issuer/resource/audience/signature is rejected;
- [ ] REST identity continues through the Task 46 boundary rather than same-origin cookie assumptions;
- [ ] CIMD remains fail-closed unless a truly safe metadata transport is implemented;
- [ ] DCR compatibility uses Better Auth's supported mechanism rather than a parallel OAuth server/store;
- [ ] ordinary personal project flows can resolve the personal workspace internally for Task 25;
- [ ] named-client auth evidence is reported accurately for eligible environments;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] docs impact is handled;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the acceptance criteria are proven.

Do **not** continue into Task 25 lifecycle work, browser features, deployment features, or unrelated auth abstractions.

# Non-goals

```text
- No return to a unified auth + platform Worker.
- No second OAuth implementation.
- No permanent account-wide agent API key.
- No team/org workspace product.
- No project search/rename/archive implementation owned by Task 25.
- No vendor-specific backend fork.
- No weakening CIMD SSRF/DNS-rebinding protections for compatibility.
- No GitHub/Cloudflare provisioning during personal-workspace bootstrap.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```