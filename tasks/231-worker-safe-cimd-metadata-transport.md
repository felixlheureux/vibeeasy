# Task 231 — Worker-Safe CIMD Metadata and JWKS Transport

**Status:** Superseded / closed as investigation — 2026-10-04. No production implementation landed. The native DNS + node:tls IP-pinning approach failed in pinned workerd and is replaced by Tasks 237–241 using Cloudflare's OAuth provider and `global_fetch_strictly_public`. Preserve this file as investigation evidence; do not execute its implementation playbook.

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [230](230-better-auth-1-7-7-upgrade-audit.md)  
**Successor:** [232](232-chatgpt-cimd-private-key-jwt-acceptance.md)

## Task-size gate

One outcome: replace the fail-closed placeholder in `apps/auth/src/cimd.ts` with a Cloudflare-Workers transport that satisfies the pinned Better Auth CIMD network-security contract for both client metadata and discovery-owned JWKS resources.

Do not implement ChatGPT-specific auth-method negotiation here.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
apps/auth/src/options.ts
→ cimd({ fetchClientMetadataResource })
→ apps/auth/src/cimd.ts transport seam
→ Better Auth CIMD resolver
→ Better Auth metadata/JWKS consumers
~~~

Current placeholder always fails closed. Task 230 owns the exact pinned Better Auth version/behavior this task must target.

## B. Known-good repository pattern

Reuse the existing narrow injected transport seam, repository safe-error conventions, explicit egress test lane, and current Workers runtime configuration. Do not create a generic HTTP client framework.

## C. State, race, and retry model

Each fetch is one bounded observation with no durable side effect. DNS resolution and TLS connection belong to one attempt; do not pre-resolve and later re-resolve. Redirects are terminal. Abort cancels the attempt. Do not retry another resolved address automatically unless current Better Auth/transport requirements explicitly justify a bounded same-attempt policy and tests prove it cannot cross trust decisions.

## D. Trust and data-boundary model

Untrusted: client_id URL, metadata/JWKS response, DNS answers. Trusted only after validation: selected public IP and TLS certificate identity for the original hostname. Never expose response bodies, tokens or arbitrary remote error text in public diagnostics.

## E. External guarantees vs observations

Distinguish Better Auth's documented transport contract, exact pinned source, Cloudflare node:dns/node:tls documentation, real Workers observations, and assumptions. Do not treat one successful public-host probe as proof against DNS rebinding or certificate mistakes.

## F. Configuration and constant ownership

Security/correctness bounds belong in the owning transport module/tests unless an existing RuntimeConfig owner already exists. Do not add environment variables for header/body/time limits merely to avoid constants. Any timeout change must follow repository timeout-investigation policy.

## G. Applicable contract/developer rules

~~~text
Security boundary → apps/auth/src/cimd.ts → deterministic SSRF/TLS corpus
External runtime → Cloudflare Workers node:dns/node:tls → explicit egress proof
Errors → existing safe diagnostic conventions → no remote body/credential leakage
Testing → docs/testing.md → deterministic first, explicit public-network lane second
~~~

---

## Authoritative security contract

Better Auth's current CIMD transport requires:

~~~text
1. target must be HTTPS
2. resolve original hostname once
3. reject if ANY returned address is RFC 6890/private/loopback/link-local/
   metadata/multicast/reserved/special-use
4. connect to an approved resolved address without re-resolving hostname
5. preserve original hostname for Host, TLS SNI and certificate verification
6. never follow redirects
7. support only the methods the CIMD fetch seam requires (GET/HEAD)
8. preserve AbortSignal
9. remain bounded
~~~

A DNS check followed by `globalThis.fetch(hostname)` is explicitly forbidden because it re-resolves and leaves a DNS-rebinding TOCTOU window.

## Current platform primitives

Under VibeEasy's compatibility date and `nodejs_compat`:

~~~text
node:dns
→ resolve4 / resolve6 through Cloudflare DNS-over-HTTPS
→ lookup/lookupService/resolve are not implemented

node:tls
→ connect
→ TLSSocket
→ checkServerIdentity
→ createSecureContext
~~~

Official references:

~~~text
https://better-auth.com/docs/plugins/cimd
https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
https://developers.cloudflare.com/workers/runtime-apis/nodejs/tls/
~~~

Re-check exact Worker behavior before implementation.

## Goal

Provide one narrow secure transport:

~~~text
fetchClientMetadataResource(input, init)
→ validate HTTPS URL/method
→ resolve A/AAAA once
→ reject unsafe result set
→ connect to one approved IP
→ TLS SNI/certificate identity = original hostname
→ HTTP request Host = original hostname
→ no redirects
→ Response back to Better Auth
~~~

The same function must safely serve:

~~~text
https://chatgpt.com/oauth/client.json
https://chatgpt.com/oauth/jwks.json
other valid CIMD metadata-owned HTTPS resources
~~~

No ChatGPT hostname allowlist.

## Why now / dependency

Task 230 establishes the exact current Better Auth transport contract. ChatGPT cannot use CIMD while VibeEasy advertises it but rejects all metadata/JWKS fetches. This task blocks Task 232.

## Required context

~~~text
AGENTS.md
docs/external-dependency-research.md
docs/testing.md
docs/configuration.md
tasks/229-chatgpt-first-class-cimd-auth.md
tasks/230-better-auth-1-7-7-upgrade-audit.md
apps/auth/src/cimd.ts
apps/auth/src/options.ts
apps/auth/tests/cimd*.ts
apps/auth/package.json
apps/auth/wrangler.jsonc
~~~

## Current implementation / starting map

`failClosedCimdFetch` currently throws for every URL. Preserve the injected Better Auth transport seam and replace only that placeholder with a Worker-safe implementation.

## Locked decisions / invariants

~~~text
- CIMD remains advertised
- one transport serves metadata and discovery-owned JWKS
- resolve once; reject unsafe answer sets before connecting
- connect to an approved IP while validating TLS for original hostname
- no redirect following
- no ChatGPT hostname allowlist
- no global-fetch fallback after DNS precheck
- no generic HTTP-client abstraction
~~~

## Implementation decisions still open

~~~text
- exact DNS result normalization using current Worker APIs
- exact minimal HTTP/1.1 response parser shape if needed
- exact safe size/header bounds at the local transport owner
- whether one approved IP or a bounded ordered set is attempted, subject to the no-re-resolution trust invariant
~~~

## Scope

This task includes only the secure transport and its deterministic/runtime proof.

### Expected to change

~~~text
apps/auth/src/cimd.ts
apps/auth/tests/cimd.test.ts
apps/auth/tests/cimd.integration.test.ts
explicit Auth/Workers egress test if needed
~~~

### May change if required

~~~text
docs/testing.md
docs/code-architecture.md
apps/auth Worker test config
~~~

### Do not change in this task

~~~text
Better Auth auth-method negotiation
DCR registration policy
OAuth pages
Platform token verifier
ChatGPT-specific URL allowlist
production deployment
~~~

## External research questions

Before coding answer:

1. What exact node:dns methods work under the pinned compatibility date?
2. Can node:tls connect to a resolved IP while setting SNI/servername and validating the original hostname?
3. Which Better Auth URL/address classifiers are exported/reusable in the pinned release?
4. What response semantics/body bounds does Better Auth expect from fetchClientMetadataResource?
5. Does the transport need HEAD as well as GET in the pinned source?
6. What abort/cleanup guarantees do Worker TLS sockets provide?

For each material fact record the exact source and implementation consequence.

## Engineering-quality gate

### Reuse upstream semantics

Inspect `@better-auth/cimd/node` from the exact Task-230 version as the semantic reference for:

~~~text
URL validation
RFC 6890/public-routable classification
methods
redirect behavior
headers
abort behavior
response conversion
~~~

Do not import the Node transport directly if it relies on Node `https.lookup` behavior that Workers cannot safely provide.

Reuse an exported audited address-classification helper when the pinned package exposes one. Otherwise implement the smallest tested classifier required by the upstream contract; do not invent regex-only IP security.

### TLS proof

The implementation must establish:

~~~text
TCP/TLS destination = approved resolved IP
servername = original hostname
certificate verification = original hostname
Host header = original hostname[:port]
rejectUnauthorized = true
~~~

Do not treat `socket.authorized === false` as success.

### HTTP scope

This is not a general HTTP client.

Support only what Better Auth CIMD/JWKS fetching requires:

~~~text
GET
HEAD
HTTPS
bounded response headers
stream/bounded body behavior compatible with Better Auth
no redirect follow
no request body
no proxy support
~~~

If the implementation needs an HTTP/1.1 parser, keep it private and minimal; prefer an existing pinned runtime primitive only when it preserves address pinning and TLS identity.

## Scope (legacy summary)

Expected:

~~~text
apps/auth/src/cimd.ts
apps/auth/tests/cimd.test.ts
apps/auth/tests/cimd.integration.test.ts
possibly one explicit Workers egress/runtime test for DNS+TLS pinning
docs/testing.md / docs/code-architecture.md only if durable testing/security ownership changes
~~~

Do not change:

~~~text
Better Auth auth-method negotiation
DCR registration policy
OAuth pages
Platform token verifier
ChatGPT-specific URL allowlist
production deployment
~~~

# Engineering proof obligations

Deterministic tests:

~~~text
reject http:
reject credentials/fragments where transport owns validation
reject IP literals in unsafe ranges
resolve hostname once
reject hostname if any returned A/AAAA is unsafe
never call connector after unsafe resolution
preserve original SNI/Host
wrong certificate identity fails
redirect response is returned/rejected, never followed
AbortSignal terminates DNS/connect/read
GET/HEAD only
bounded malformed/oversized headers
no credential/body leakage in errors
~~~

Runtime/egress proof:

~~~text
resolve a real public HTTPS host
connect to one resolved IP
verify certificate for original hostname
complete GET over the pinned TLS connection
record only safe host/category/status/timing
~~~

Use an explicit egress command; ordinary deterministic checks must not depend on public network.

# Implementation playbook

## Milestone 1 — deterministic resolver and target validation

Implement URL/method validation, single DNS resolution and public-address-set rejection behind narrow local helpers. Add the complete unsafe-address corpus before opening sockets.

**Gate:** no unsafe target can reach the connector.

## Milestone 2 — pinned TLS/HTTP transport

Connect to the approved IP with original-host SNI/certificate verification and Host header. Implement only the minimal GET/HEAD HTTPS response semantics Better Auth requires, with explicit bounds and AbortSignal cleanup.

**Gate:** deterministic TLS/HTTP fixtures prove SNI/Host, certificate rejection, redirects and bounds.

## Milestone 3 — real Workers egress + integration

Wire the transport into existing CIMD tests and run one explicit public-network proof through the actual Workers runtime. Ordinary deterministic checks remain network-free.

# Cross-cutting implementation rules

~~~text
- no global fetch after DNS precheck
- no hostname/vendor bypass
- no redirects
- no remote response-body logging
- no generic HTTP client framework
- no auth-method negotiation changes
~~~

# Failure / recovery cases to implement

~~~text
DNS returns any unsafe address → terminal reject before connect
DNS fails/empty → safe metadata-fetch failure
TLS certificate/SNI mismatch → terminal reject
remote redirects → do not follow
malformed/oversized headers → bounded reject
AbortSignal during resolve/connect/read → close owned resources and reject
remote closes mid-response → bounded transport failure
~~~

# Tests

Use deterministic injected DNS/TLS/stream seams for the security corpus plus one explicit real Workers egress proof. Do not mock Better Auth and claim protocol integration; keep existing CIMD integration through the injected transport.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check
~~~

Plus the explicit Worker egress proof selected by the implementation.

No timeout increase is permitted merely because external TLS/DNS tests are slow; follow repository timeout-investigation policy.

# Documentation impact

Update active testing/security architecture docs only if this transport becomes a durable new boundary. Otherwise report why existing docs already own it.

## Acceptance criteria

- [ ] fail-closed placeholder is replaced by a working secure Worker transport;
- [ ] transport meets Better Auth's resolve-once/pin/TLS/redirect contract;
- [ ] unsafe DNS/IP targets fail before connection;
- [ ] metadata and JWKS use the same transport;
- [ ] no global-fetch TOCTOU fallback exists;
- [ ] no ChatGPT-specific network bypass exists;
- [ ] deterministic security corpus passes;
- [ ] explicit real Workers DNS+TLS proof passes;
- [ ] full repository gate passes.

## Stop condition

Stop when CIMD metadata/JWKS network transport is safe and operational.

Task 232 owns OAuth auth-method behavior and hosted ChatGPT acceptance.

# Non-goals

~~~text
- No ChatGPT auth-method negotiation
- No DCR redesign
- No OAuth UI changes
- No generic HTTP client
- No production deployment
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
DNS primitive verified:
TLS/SNI primitive verified:
Address-classification owner:
HTTP/bounds model:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
