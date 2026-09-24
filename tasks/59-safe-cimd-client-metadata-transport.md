# Task 59 — Safe CIMD Client Metadata Transport

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enable Better Auth CIMD for the MCP 2026-07-28 profile only if the pinned Cloudflare Worker runtime can satisfy the plugin's secure metadata-transport contract.

```text
- one Auth Worker networking/provider boundary
- <=3 milestones
- one SSRF/DNS-rebinding/TLS failure model
- fail-closed is an acceptable final outcome if runtime primitives are insufficient
```

## Goal

Replace the current fail-closed unknown-client CIMD path only with a bounded injected transport that resolves once, rejects all special-use results, pins the approved connection target, preserves original-host TLS verification, and never follows redirects.

## Why now / dependency

Depends on Task 57. MCP 2026-07-28 prefers CIMD over DCR; Task 58 remains a legacy compatibility fallback for clients that cannot use CIMD.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/57-two-origin-oauth-protected-resource-contract.md
tasks/TEMPLATE.md engineering-quality gate
docs/external-dependency-research.md
apps/auth/** CIMD/client metadata code
apps/auth generated Wrangler config / compatibility date / flags
pinned @better-auth/cimd 1.7 source/types
current Cloudflare Worker node:dns, node:tls, and socket APIs/types
```

## Current implementation / starting map

Inspect the existing fail-closed CIMD metadata transport and current Worker networking capabilities before coding.

Do not implement CIMD document validation/persistence yourself if Better Auth's official CIMD plugin already owns it. VibeEasy's custom responsibility is the secure Worker transport seam that the plugin explicitly requires for non-Node runtimes.

## Current upstream research — revalidate before implementation

Current Better Auth 1.7 CIMD guidance is explicit:

```text
- MCP 2026-07-28 uses `metadataProfile: "mcp-2026-07-28"`;
- Better Auth requires an injected `fetchClientMetadataResource` transport;
- the bundled Node transport resolves the original hostname once;
- every resolved address must be public-routable; any RFC 6890 special-use result rejects the request;
- one approved address is pinned for the connection;
- original Host/SNI/TLS certificate identity is preserved;
- redirects are refused;
- the supplied method, headers, and AbortSignal must be honored;
- a DNS precheck followed by `globalThis.fetch` is explicitly unsafe because fetch re-resolves and exposes no peer-address pinning;
- the same transport is used for CIMD-owned resources such as `jwks_uri`;
- the plugin already owns metadata profile validation, cache/revalidation semantics, fetch governor, 5 KiB metadata bound, 64 KiB JWKS bound, and fail-closed refresh behavior.
```

Current Cloudflare Worker docs expose:

```text
- `node:dns` DNS resolution APIs (with documented unsupported methods);
- `node:tls.connect` / `TLSSocket` / `checkServerIdentity` under compatible Node.js runtime support;
- `cloudflare:sockets connect()` with TLS modes and observable remoteAddress, but method names alone do not prove the exact hostname-verification/pinning contract Better Auth requires.
```

Authoritative references to re-check against pinned versions/config:

```text
https://better-auth.com/docs/plugins/cimd
https://better-auth.com/docs/plugins/mcp
https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
https://developers.cloudflare.com/workers/runtime-apis/nodejs/tls/
https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/
current MCP 2026-07-28 authorization/CIMD profile
```

## Locked decisions / invariants

```text
- use Better Auth's official CIMD discovery/validation/persistence path; no parallel CIMD parser/store;
- use `metadataProfile: "mcp-2026-07-28"` for MCP compatibility;
- unknown-client CIMD retrieval remains fail-closed unless the secure transport is proven;
- HTTPS only;
- URL credentials/fragments/dot-segment/special-use literal/known-host restrictions remain at least as strict as Better Auth's profile;
- resolve hostname exactly once for a fetch attempt;
- reject if ANY returned address is special-use/private/loopback/link-local/metadata/multicast/reserved according to the plugin's required classification;
- connect to an approved resolved address, not the hostname again;
- TLS SNI/certificate hostname validation uses the original URL hostname;
- redirects are rejected, not automatically followed/revalidated by global fetch;
- method/headers/AbortSignal from Better Auth are honored;
- body/cache/concurrency/rate bounds remain owned by the Better Auth CIMD plugin unless VibeEasy needs a stricter bound;
- response bodies, metadata secrets/keys, and provider errors are never dumped into logs;
- no generic global-fetch fallback.
```

## Implementation decisions still open

```text
- whether the repository's pinned Worker compatibility date/flags support a safe `node:dns` + `node:tls` implementation;
- whether `cloudflare:sockets` can satisfy the full original-host certificate verification requirement without a weaker custom TLS path;
- exact small transport helper location under apps/auth;
- exact deterministic test seam for DNS/TLS/socket behavior.
```

## Scope

### Expected to change

```text
apps/auth CIMD plugin composition
apps/auth secure metadata-resource transport/validation seam
focused malicious-network deterministic tests
small Worker config/types only if required by already-supported runtime APIs
```

### Do not change in this task

```text
DCR
OAuth resource-server semantics
project APIs
vendor-specific behavior
custom general-purpose HTTP proxy/client
Better Auth CIMD cache/persistence/profile logic
```

## External research questions

Before coding inspect exact pinned Better Auth + Cloudflare types/source and answer:

```text
1. Does the deployed compatibility date expose the exact DNS and TLS APIs required by Better Auth's Worker transport contract?
2. Can VibeEasy resolve once, connect to the chosen IP, send original Host, set original-host SNI, and verify the certificate against the original hostname?
3. Does the chosen API ever re-resolve the hostname after VibeEasy validates addresses?
4. Can the transport refuse redirects entirely and preserve Better Auth's AbortSignal/deadline?
5. What happens for IPv4 + IPv6 multi-answer DNS responses, and how is the approved address chosen after rejecting ANY special-use answer?
6. How can deterministic tests simulate DNS answers, TLS identity, rebinding, timeout, and redirect without reaching arbitrary public Internet hosts?
```

If any answer leaves the security invariant unproven, keep CIMD fail-closed and document the exact missing runtime capability. Do not approximate with `resolve → globalThis.fetch`.

## Engineering proof obligations

When implementation is supported, prove:

```text
- HTTPS URL parse/validation happens before network activity;
- all resolved addresses are classified and one approved address is pinned;
- a mixed public+private DNS answer is rejected;
- no second DNS resolution occurs in the actual connection path;
- original hostname is preserved for Host + TLS SNI/certificate identity;
- unsafe certificate/hostname fails closed;
- redirect is refused even if the destination would otherwise be valid;
- redirect/rebinding cannot pivot to private/special-use infrastructure;
- AbortSignal/timeouts stop connect/read work;
- Better Auth's metadata/JWKS size and fetch-governor bounds remain active;
- valid CIMD discovery persists only through Better Auth's canonical client-discovery path.
```

# Implementation playbook

## Milestone 1 — pinned-runtime capability decision

### Deliverable

A concise evidence-backed decision: `safe Worker transport supported` or `remain fail-closed`.

### Implementation direction

Inspect package types/source and build the smallest focused runtime proof needed to establish DNS pinning + TLS original-host verification. Do not start by writing a full HTTP parser if the runtime cannot satisfy the transport invariant.

### Validate before continuing

Focused runtime/unit proof demonstrates the needed primitive behavior or proves the missing capability.

**Gate:** do not implement an unsafe approximation.

## Milestone 2 — Better Auth CIMD composition + bounded secure transport, when supported

### Deliverable

`@better-auth/cimd` is composed with the MCP profile and receives the proven secure transport.

### Implementation direction

```text
parse/validate URL
→ resolve exactly once
→ reject on any special-use result
→ choose/pin one approved address
→ TLS-connect to approved address with original hostname identity
→ issue GET/HEAD with original Host
→ refuse redirects
→ stream response under Better Auth's supplied signal/bounds
```

Do not duplicate CIMD document/JWKS parsing rules already owned by Better Auth.

## Milestone 3 — malicious transport fixture coverage

### Deliverable

Deterministic fixtures prove the security boundary and one valid metadata flow if supported.

### Validate before continuing

Tests cover private/mixed DNS, rebinding attempt, invalid cert/hostname, redirect, oversized/invalid metadata through Better Auth, timeout/abort, and valid public fixture behavior.

# Failure / recovery cases to implement

```text
private/special-use literal target
private/special-use DNS result
mixed public + special-use DNS answers
DNS rebinding attempt
redirect to another/private origin
invalid TLS certificate/hostname
connect/read timeout or abort
oversized metadata/JWKS
invalid CIMD document
metadata refresh failure with prior persisted client
```

# Tests

Use deterministic DNS/TLS/socket fixtures. Normal CI must not depend on arbitrary public Internet hosts.

The valid-path test should exercise Better Auth CIMD discovery, not only the low-level transport helper.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
# runtime test if the chosen Worker API semantics require workerd proof
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check
```

# Documentation impact

Document either the supported safe CIMD path or the intentional fail-closed decision + DCR compatibility fallback.

# Acceptance criteria

- [ ] Better Auth's official CIMD path/profile owns document validation and persistence;
- [ ] Worker network capability is researched against pinned runtime behavior;
- [ ] no DNS-precheck + global-fetch TOCTOU path exists;
- [ ] unsafe/private/mixed DNS targets fail closed;
- [ ] the actual connection is pinned while original-host TLS identity is preserved;
- [ ] redirects, timeout, response bounds, and metadata refresh failures fail closed;
- [ ] if safe transport is impossible, CIMD remains disabled and the missing primitive is documented;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when VibeEasy has either a proven safe Better Auth CIMD transport or a proven reason to remain fail-closed.

# Non-goals

```text
- No custom general HTTP proxy.
- No custom CIMD parser/store/cache.
- No DCR changes.
- No vendor-specific auth fork.
- No security downgrade to make a client connect.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- Better Auth CIMD seam reused:
- DNS pinning/TLS identity model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
