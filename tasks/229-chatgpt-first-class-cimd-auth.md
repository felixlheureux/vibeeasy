# Task 229 — ChatGPT-First CIMD OAuth Interoperability

**Type:** Parent Plan / P0 launch-auth workstream — execute children, not this file.  
**Priority:** P0 — ChatGPT is a first-class VibeEasy client.

## Goal

Make ChatGPT connect to VibeEasy through the current MCP OAuth flow using Client ID Metadata Documents (CIMD) as the primary client-identification mechanism, with standards-correct authorization-code + PKCE and `private_key_jwt` client authentication when advertised by ChatGPT.

DCR remains a compatibility path for other clients. Gemini-specific hosted acceptance is not a launch requirement for this parent.

## Current failure

Observed development trace:

~~~text
ChatGPT
→ client_id = https://chatgpt.com/oauth/client.json
→ VibeEasy discovery advertises CIMD
→ Better Auth invokes fetchClientMetadataResource(...)
→ apps/auth/src/cimd.ts deliberately throws
→ authorize returns HTTP 400 invalid_client
~~~

This is a capability mismatch: VibeEasy advertises CIMD while its configured transport refuses every CIMD metadata fetch.

Do **not** solve this by removing CIMD merely to force ChatGPT onto DCR. ChatGPT is the primary hosted client for this product.

## Current external facts — re-check before each child

At authoring on 2026-10-04:

- Better Auth latest stable is **1.7.7**. Task 230 completed the coherent exact 1.7.7 pins and audit; see its execution evidence.
- OpenAI documents CIMD as the preferred registration mechanism when the authorization server supports it. ChatGPT prioritizes CIMD when advertised.
- The stable ChatGPT client ID is:
  `https://chatgpt.com/oauth/client.json`
- The live ChatGPT CIMD document currently publishes:
  - `token_endpoint_auth_method: "private_key_jwt"`
  - `token_endpoint_auth_methods_supported: ["none", "private_key_jwt"]`
  - `token_endpoint_auth_signing_alg: "RS256"`
  - `jwks_uri: "https://chatgpt.com/oauth/jwks.json"`
  - authorization-code + refresh-token grants and code response type.
- Better Auth issue #10660 remains open for generic negotiation of the plural auth-method list, although the current ChatGPT document also publishes the legacy singular `private_key_jwt`.
- Better Auth CIMD requires an injected secure metadata transport outside Node. The same transport owns metadata-document and discovery-owned JWKS fetches.
- Cloudflare Workers now exposes `node:dns` resolution and `node:tls` `connect` / `checkServerIdentity` primitives under the repository's current compatibility date, making a Worker-native pinned transport technically feasible.

Official/current sources to re-check:

~~~text
https://developers.openai.com/plugins/build/auth
https://chatgpt.com/oauth/client.json
https://better-auth.com/docs/plugins/cimd
https://better-auth.com/docs/plugins/mcp
https://github.com/better-auth/better-auth/releases
https://github.com/better-auth/better-auth/issues/10660
https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
https://developers.cloudflare.com/workers/runtime-apis/nodejs/tls/
~~~

## Locked architecture

~~~text
ChatGPT
→ CIMD primary
→ stable HTTPS client_id
→ VibeEasy securely fetches client metadata
→ private_key_jwt when ChatGPT advertises/uses it
→ authorization code + S256 PKCE
→ user sign-in + consent
→ ChatGPT token exchange
→ VibeEasy verifies client assertion from ChatGPT JWKS
→ access/refresh token
→ MCP bearer-token requests

Generic/legacy hosted clients
→ DCR remains available where supported
~~~

CIMD is not a vendor bypass. The implementation must remain standards-shaped and accept other valid CIMD clients under the same security policy.

## Non-negotiable security properties

~~~text
- no DNS-precheck + global fetch TOCTOU
- no hostname/vendor allowlist as the primary SSRF defense
- no disabling Better Auth URL/metadata validation
- no redirect following
- no private/link-local/loopback/metadata/special-use target
- no client secret for ChatGPT CIMD
- mandatory S256 PKCE
- exact redirect URI validation
- exact resource/audience/scopes
- user consent remains required
- private_key_jwt signature, aud/iss/sub/exp/jti checks remain Better Auth-owned
- JWKS fetch uses the same secure pinned transport as metadata
- no raw OAuth continuation/client assertion/token logging
~~~

## Execution plan

1. [230 — Upgrade Better Auth and re-audit ChatGPT CIMD behavior](230-better-auth-1-7-7-upgrade-audit.md)
2. [231 — Worker-safe CIMD metadata/JWKS transport](231-worker-safe-cimd-metadata-transport.md)
3. [232 — ChatGPT CIMD private_key_jwt and hosted acceptance](232-chatgpt-cimd-private-key-jwt-acceptance.md)

Required order:

~~~text
230
→ 231
→ 232
→ close 229
→ resume normal product queue
~~~

## Parent acceptance

- [x] current stable Better Auth family is pinned/audited;
- [ ] VibeEasy truthfully advertises CIMD and actually supports it;
- [ ] Worker metadata transport satisfies Better Auth's SSRF/TLS contract;
- [ ] ChatGPT's stable client metadata resolves without DCR fallback;
- [ ] ChatGPT `private_key_jwt` code exchange succeeds when that remains its advertised singular method;
- [ ] S256 PKCE/resource/scope/consent remain enforced;
- [ ] real fresh ChatGPT connection completes and performs an authenticated MCP read;
- [ ] DCR remains a generic compatibility path without becoming the ChatGPT primary path;
- [ ] no Gemini-specific workaround is required for parent close.

## Non-goals

~~~text
no ChatGPT hostname bypass
no custom OAuth server
no DCR removal
no Gemini launch certification
no OAuth UI redesign
no mTLS rollout
no API-key fallback
no broad auth rewrite
~~~
