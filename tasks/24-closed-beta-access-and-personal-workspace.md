# Task 24 — Closed-Beta Identity, Remote MCP Authorization, and Personal Workspace

**Priority: P0 — first closed-beta product task**

## Goal

Make a newly admitted beta user immediately usable from a standards-compatible remote MCP client without a local companion, permanent API key, manual workspace setup, or VibeEasy-specific agent code.

When complete, the supported beta path is:

```text
beta admission
→ Better Auth human sign-in
→ exactly one personal workspace exists
→ remote client connects to public /mcp
→ protected-resource/auth-server discovery
→ OAuth authorization code + PKCE + consent
→ client identity through CIMD, DCR fallback, or explicitly pre-registered compatibility
→ resource-bound token
→ modern MCP connection/tool discovery
→ ordinary project APIs can resolve personal ownership internally
```

This task establishes **identity + delegated authorization + personal ownership**. It does not implement Task 25's full natural project lifecycle yet.

---

# Required context

Read before editing:

- `docs/architecture.md`
- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `AGENTS.md`
- Task 38 implementation if it has landed

Inspect current code before applying any path literally.

---

# Current implementation / starting map

## Inspect first

```text
apps/platform/src/auth/options.ts
apps/platform/src/auth/auth.ts
apps/platform/src/auth/pages.ts
apps/platform/src/mcp/server.ts
apps/platform/src/http/context.ts
packages/db/src/schema/auth.ts
packages/db/src/schema/workspaces.ts
packages/db/src/schema/index.ts
packages/db/migrations/**
apps/platform/tests/oauth-pages.integration.test.ts
apps/platform/tests/http.integration.test.ts
apps/platform/tests/mcp-tools.test.ts
apps/platform/package.json
pnpm-lock.yaml
```

After Task 41 use its final test paths rather than stale paths above.

## Current concrete state

### Better Auth already owns OAuth/MCP authorization

`auth/options.ts` already configures:

```ts
jwt()
mcp({ loginPage, consentPage, resource, scopes })
cimd({
  fetchClientMetadataResource: rejectUnconfiguredCimdFetch,
  metadataProfile: "mcp-2026-07-28"
})
```

Do not replace this with a second OAuth server.

### CIMD is intentionally fail-closed

`rejectUnconfiguredCimdFetch()` currently rejects unknown metadata fetches because ordinary `fetch()` is unsafe for SSRF/DNS-rebinding-sensitive client metadata retrieval.

That fail-closed behavior is correct until a safe transport exists.

### Personal workspace is not representable yet

Current workspace schema has:

```text
workspaces(id, name, slug, ...)
workspace_members(workspace_id, user_id, role)
```

but no durable uniqueness constraint proving:

```text
one personal workspace per user
```

Do not infer personal ownership from name/slug/member order.

### Current MCP auth posture is modern-only

Task 38 research establishes that the current Better Auth MCP 2026-07-28 + CIMD profile should preserve `legacy: "reject"` unless later current evidence requires another wire era.

DCR is a **client registration mechanism**, not legacy MCP transport support.

---

# Current external research — 2026-09-23

Pinned declarations:

```text
better-auth       ^1.7.5
@better-auth/mcp  ^1.7.5
@better-auth/cimd ^1.7.5
MCP server        ^2.0.0
```

Verify lockfile versions before coding.

## Better Auth MCP 1.7

Current official guidance establishes:

```text
mcp() provides the OAuth authorization-server / protected-resource integration
jwt() is required by the MCP integration
CIMD is the preferred modern MCP client identity mechanism
metadataProfile: "mcp-2026-07-28" matches the current modern MCP profile
DCR is not automatically enabled; enable it explicitly only when compatibility requires it
```

Official references:

- https://better-auth.com/docs/plugins/mcp
- https://better-auth.com/docs/guides/1-7-upgrade-guide
- https://better-auth.com/docs/plugins/cimd

## DCR compatibility

Current Better Auth MCP supports Dynamic Client Registration when explicitly enabled/configured. Verify the exact installed option names/types in package source before editing rather than copying names from memory.

Gemini's current custom MCP app flow remains an important interoperability reason to retain a DCR path where the client uses it.

Official Google reference:

- https://support.google.com/gemini/answer/17209137

## Named-host reality is temporal

Claude/Gemini/ChatGPT account/plan/region support changes quickly. Task 24 must record exact host/account/region/date during deployed auth smokes.

Do not turn a vendor rollout limitation into a VibeEasy-specific backend or weaker auth mechanism.

## CIMD transport security

The current task invariant requires stronger behavior than DNS-precheck + ordinary fetch:

```text
parse original HTTPS URL
resolve once
reject special-use/private targets
pin selected address for the actual connection
preserve TLS hostname verification for the original host
bound redirects/time/size
validate metadata content
```

Implementation-time research must inspect the current Cloudflare Workers networking/runtime primitives and Better Auth CIMD callback contract.

If Workers cannot safely provide the required pinned connection today, keep CIMD unknown-client retrieval fail-closed and rely on DCR/pre-registration for beta interoperability rather than weakening SSRF protection.

---

# Locked decisions / invariants

1. Better Auth remains the human identity + OAuth authorization path.
2. Public remote MCP is the canonical machine interface.
3. Modern MCP 2026-07-28 is the beta protocol profile unless later explicit research changes it.
4. CIMD is preferred where safely supportable.
5. DCR is a real compatibility path, not a development bypass.
6. No permanent account-wide agent API key.
7. One admitted user has exactly one durable personal/default workspace.
8. Workspace identity remains internal for ordinary personal project calls.
9. OAuth scopes are necessary but every domain still enforces server-side ownership/membership.
10. No vendor-specific application-service/auth fork.
11. No GitHub/Cloudflare side effect during personal-workspace bootstrap.

## Implementation decisions still open

- exact durable admission table name/shape;
- whether personal workspace uses a `kind + owner_user_id` representation or another equally strong one-to-one schema;
- exact maintainer invite command name;
- exact DCR option names from installed Better Auth packages;
- whether safe CIMD pinned transport is implementable in the current Worker runtime without an auxiliary trusted egress component.

Do not leave the **personal-workspace uniqueness mechanism** open: choose a DB-enforced representation in Milestone 1.

---

# Expected touch points

## Expected to change

```text
packages/db/src/schema/workspaces.ts
packages/db/src/schema/index.ts
packages/db/migrations/**
apps/platform/src/auth/options.ts
apps/platform/src/auth/**
new small admission/personal-workspace application module(s)
apps/platform/src/http/context.ts or composition only if needed
focused auth/workspace integration tests
```

## May change if justified

```text
packages/protocol/src/errors.ts
apps/platform/src/errors.ts
apps/platform/src/mcp/server.ts only if current auth profile requires it
package scripts for maintainer invite command
```

## Do not change in this task

```text
Apps search/rename/archive lifecycle
GitHub provisioning semantics
Sandbox behavior
browser/code/deployment features
public API-key product
team/org workspace UX
```

---

# Implementation playbook

## Milestone 0 — freeze actual auth-package behavior

### Deliverable

Record from lockfile/current official docs/source:

```text
installed Better Auth MCP/CIMD versions
exact DCR configuration options
protected-resource metadata route behavior
OAuth resource/audience binding behavior
PKCE/refresh support
current modern MCP handler requirement
CIMD fetch callback contract
```

### Validation

Add or update one focused test proving current unauthenticated `/mcp` challenge/discovery behavior before modifying auth configuration.

### STOP-AND-FIX gate

Do not change OAuth/CIMD/DCR configuration until the installed APIs are verified. Do not enable legacy MCP transport merely to make DCR work.

---

## Milestone 1 — add durable beta admission + personal-workspace schema

### Deliverable

One migration establishes:

```text
durable admission state
DB-enforced exactly-one personal workspace per user
owner membership integrity
```

### Preferred personal-workspace direction

Use an explicit durable relation, conceptually:

```text
workspaces.kind = personal | ...future
workspaces.owner_user_id nullable/non-null according to kind
unique personal owner constraint
```

or another schema that gives PostgreSQL a direct unique key for one personal workspace per owner.

Do **not** rely on:

```text
workspace name = "Personal"
slug naming convention
first owner membership row
application SELECT-then-INSERT without a unique constraint
```

Keep `workspace_members` as the authorization/membership representation so future team workspaces remain possible.

### Admission storage

Store high-entropy invite/access tokens as hashes when raw recovery is unnecessary. Canonicalize email consistently if invitations are email-bound.

### Tests

Use PostgreSQL Testcontainers to prove:

```text
unique personal owner enforced by DB
one owner membership
invite single-use/revocation/expiry semantics
concurrent claims cannot create duplicate personal workspaces
```

### STOP-AND-FIX gate

Do not wire sign-in hooks while duplicate personal ownership is still possible at the database layer.

---

## Milestone 2 — implement one PersonalWorkspaceService / ownership resolver

### Deliverable

Create one application-level service/operation that:

```text
ensurePersonalWorkspace(principal)
resolvePersonalWorkspace(principal)
```

or equivalent minimal methods.

It owns the database transaction/convergence behavior. REST/MCP/Apps code must not each duplicate the query.

### Behavior

Ensure must be idempotent under:

```text
repeated sign-in
concurrent first requests
workspace exists but membership missing/incomplete
response/database retry
```

Resolve must fail loudly on impossible invariant corruption rather than selecting arbitrarily.

### STOP-AND-FIX gate

Focused DB integration tests must pass before connecting account creation/sign-in.

---

## Milestone 3 — wire beta admission into trusted account claim/creation

### Deliverable

A new non-admitted human cannot create/claim a beta account; admitted users can.

### Implementation direction

Inspect Better Auth's current database/auth hooks and use the smallest supported trusted hook/location.

Requirements:

```text
admission check happens server-side
claimed/revoked state is durable
no user-supplied email claim is trusted outside Better Auth identity verification
existing admitted users remain usable according to policy
public failures do not reveal whether another email/invite exists
```

Do not fork Better Auth or duplicate its user/session storage.

### Personal workspace bootstrap

After successful trusted user creation/claim (or first authenticated request if hooks make that more robust), converge the personal workspace through `PersonalWorkspaceService`.

Do not perform GitHub/Cloudflare calls in this path.

### STOP-AND-FIX gate

Account/admission/workspace integration tests must pass under repeated and concurrent setup before OAuth compatibility work continues.

---

## Milestone 4 — preserve and verify Better Auth MCP OAuth core

### Deliverable

Prove the existing Better Auth MCP path satisfies the beta authorization contract before adding compatibility mechanisms.

Verify through real handler integration:

```text
RFC 9728 protected-resource metadata
authorization-server metadata
authorization code
PKCE S256
resource-bound access token
scope rejection
consent cannot expand requested scopes
refresh behavior supported by current profile
/mcp accepts valid resource token
wrong resource/audience rejected
```

Reuse existing sign-in/consent pages; improve only where necessary.

### STOP-AND-FIX gate

Do not add CIMD networking/DCR complexity while the base OAuth/resource flow is red.

---

## Milestone 5 — implement safe CIMD if current Worker primitives permit it

### Deliverable

Replace `rejectUnconfiguredCimdFetch` only if a transport satisfying the security invariant can be implemented and tested in the current runtime.

### Required algorithm

At minimum:

```text
validate HTTPS metadata URL
→ canonical host/port/path
→ resolve once
→ reject private/loopback/link-local/metadata/multicast/special-use results
→ choose/pin allowed address
→ connect using pinned address while validating TLS against original hostname
→ no unsafe redirect chain
→ bounded timeout/response bytes
→ expected JSON/media shape
→ no response-body logging
```

### Research requirement

Inspect current Cloudflare Worker TCP/fetch APIs and Better Auth's callback types. Do not infer that normal `fetch()` can pin DNS because a prior DNS lookup was safe.

### Safe fallback

If the runtime cannot preserve both address pinning and TLS-host verification, **leave CIMD remote retrieval fail-closed** and record the limitation. Proceed to DCR/pre-registration for beta host compatibility.

### Tests

Deterministic malicious fixtures for:

```text
localhost/private IP
link-local/metadata target
DNS rebinding-style resolution change where testable
redirect to private target
oversized response
invalid metadata
valid public fixture
```

### STOP-AND-FIX gate

No global-fetch fallback is acceptable merely to make a host connect.

---

## Milestone 6 — enable bounded DCR compatibility through Better Auth

### Deliverable

Enable the current Better Auth-supported DCR path using verified installed options.

Requirements:

```text
no parallel custom registration store
redirect URI validation stays standards-compliant
registration grants no user authorization by itself
normal consent/scopes still apply
body/rate limits appropriate to closed beta
wildcard/arbitrary redirect relaxation prohibited
```

DCR remains client registration only; MCP transport stays modern 2026-07-28.

### Tests

```text
valid DCR registration
malformed registration
unsafe redirect URI rejection
DCR client then OAuth + consent + MCP succeeds
unsupported scope rejected
```

### STOP-AND-FIX gate

Do not add pre-registered client secrets unless a named host actually requires them.

---

## Milestone 7 — add maintainer beta-admission command

### Deliverable

A small auditable repository command can:

```text
issue admission/invite
revoke admission
optionally inspect status
```

Use existing DB tooling/application logic. Do not create an admin dashboard.

Output must never print a stored token hash/private credential. If issuing a raw one-time invite token, print it only at creation because it cannot be reconstructed later.

### Validation

Run against local Testcontainers/dev DB fixture, not production by default.

---

## Milestone 8 — prove named-host authentication on deployed beta-like environment

### Deliverable

Using current eligible accounts/regions, test the same public endpoint with:

```text
Claude
Gemini
ChatGPT/OpenAI
```

Record:

```text
host/product
account/plan/region relevant to availability
date
client identity path: CIMD | DCR | pre-registered
OAuth result
modern MCP connection/discovery result
tools visible
vendor-side limitation if blocked
```

Do not weaken VibeEasy to bypass vendor rollout limitations.

This milestone proves **auth/discovery only**; Task 35 later proves the full workflow.

### STOP-AND-FIX gate

A skipped/unsupported host is recorded as an external limitation, not a VibeEasy pass.

---

## Milestone 9 — expose personal ownership resolver for Task 25

### Deliverable

Apps code can consume the personal-workspace resolver internally without accepting a public `workspace_id` once Task 25 changes the API.

Do not prematurely rewrite Task 25 APIs here unless a tiny compatibility seam is required.

Add tests proving two clients for the same principal resolve the same personal workspace while still selecting apps explicitly later.

---

## Milestone 10 — docs + full validation

Update implemented truth:

```text
docs/architecture.md
docs/local-development.md
AGENTS.md only for concise durable auth/remote-MCP invariants if needed
```

Do not document invite secrets or temporal vendor credentials.

---

# Verification ladder

Use Task 41's final test commands/paths.

Run in order:

```bash
# DB/admission/personal-workspace focused tests
# OAuth/MCP focused integration tests
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Then run deployed named-host auth smokes where accounts/regions are available.

---

# Acceptance criteria

- beta admission is durable/revocable and blocks new unadmitted account claim;
- Better Auth remains the single human identity/OAuth path;
- public `/mcp` works from cloud-hosted clients without local helper or permanent API key;
- modern MCP 2026-07-28 + RFC 9728/OAuth/resource binding/PKCE/scopes/consent/refresh behavior is verified;
- CIMD remains fail-closed unless a truly pinned/hostname-verified transport is implemented;
- DCR works through Better Auth as a bounded compatibility path;
- DCR does not imply legacy MCP transport support;
- named Claude/Gemini/ChatGPT auth/discovery smokes are recorded accurately with eligibility limitations;
- PostgreSQL structurally enforces exactly one personal workspace per user;
- personal workspace bootstrap/resolution is idempotent and centralized;
- bootstrap performs no GitHub/Sandbox calls;
- Task 25 has one application-level personal ownership resolver to consume;
- no vendor-specific backend or permanent account-wide agent key is added;
- `corepack pnpm check` is green.

# Stop condition

Stop when all deterministic acceptance criteria are proven, deployed host tests are run where eligible and accurately reported, docs match implemented behavior, and no Task-25 lifecycle work or unrelated provider feature remains in the diff.

Do not continue into Task 25 automatically.

# Non-goals

- No VibeEasy-owned LLM/chat UI.
- No vendor-specific business/auth service.
- No permanent personal API key product.
- No team invitations/org UI.
- No workspace switcher.
- No billing.
- No public waitlist/admin dashboard.
- No weakening CIMD SSRF protections to satisfy connectivity.

# Completion report

Report:

```text
Implemented:
Research:
- installed Better Auth/MCP/CIMD behavior
- DCR mechanism
- CIMD transport feasibility/result
Tests:
- admission/workspace
- OAuth/MCP
- pnpm check
Named hosts:
- Claude: ...
- Gemini: ...
- ChatGPT/OpenAI: ...
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
