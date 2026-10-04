# Task 231 — Worker-Safe CIMD Metadata and JWKS Transport

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [230](230-better-auth-1-7-7-upgrade-audit.md)  
**Successor:** [232](232-chatgpt-cimd-private-key-jwt-acceptance.md)

## Task-size gate

One outcome: replace the fail-closed placeholder in `apps/auth/src/cimd.ts` with a Cloudflare-Workers transport that satisfies the pinned Better Auth CIMD network-security contract for both client metadata and discovery-owned JWKS resources.

Do not implement ChatGPT-specific auth-method negotiation here.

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

## Scope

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

## Proof obligations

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

## Verification

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check
~~~

Plus the explicit Worker egress proof selected by the implementation.

No timeout increase is permitted merely because external TLS/DNS tests are slow; follow repository timeout-investigation policy.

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
