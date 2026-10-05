# Task 229 — ChatGPT-First MCP OAuth Migration

**Type:** Parent Plan / P0 launch-auth workstream — execute children, not this file.
**Status:** Complete — 2026-10-04; Tasks 237–241 and fresh hosted ChatGPT acceptance completed.

**Priority:** P0 — ChatGPT is a first-class VibeEasy client.

## Goal

Make ChatGPT a first-class MCP OAuth client while removing unnecessary custom protocol plumbing: Better Auth owns human identity/session; `@cloudflare/workers-oauth-provider` owns MCP OAuth and resource-token validation.

## Architecture decision — 2026-10-04

Task 230 upgraded/audited Better Auth 1.7.7. Task 231 then proved the planned raw Workers DNS/IP/TLS-pinning transport was the wrong boundary: DNS resolution worked, but pinned workerd rejected `node:tls.connect()` before TLS completed for ChatGPT and control hosts, and Workers socket policy can also block Cloudflare address ranges.

Cloudflare's own OAuth provider solves this at the runtime/provider layer instead:

~~~text
Better Auth
→ users/accounts/sessions
→ email/password + future social identity
→ dashboard/Auth browser session

@cloudflare/workers-oauth-provider
→ OAuth authorization server
→ CIMD
→ DCR compatibility
→ S256 PKCE
→ consent transactions
→ authorization codes/grants/tokens
→ OAuth resource-server validation

OAUTH_KV
→ OAuth protocol state

Platform
→ OAuthResourceServer
→ Auth Service Binding validateToken()
→ VibeEasy Principal + per-tool scopes/Project authorization
~~~

Do not build a custom CIMD fetcher, raw HTTP/TLS client, JWT verifier, OAuth storage adapter, or parallel OAuth state machine.

## Current external facts — re-check before each child

At planning time:

- `@cloudflare/workers-oauth-provider` repository package version is 1.2.1.
- Its documented split-worker architecture recommends `OAuthAuthorizationServer` for Auth and `OAuthResourceServer` for the MCP resource.
- CIMD is enabled with `clientIdMetadataDocumentEnabled: true` plus the Workers compatibility flag `global_fetch_strictly_public` for SSRF protection.
- The provider validates/bounds CIMD documents and currently supports public CIMD token authentication method `none`.
- ChatGPT currently advertises both `none` and `private_key_jwt`; the provider explicitly negotiates that ChatGPT-style metadata to `none` + mandatory S256 PKCE.
- DCR supports `none`, `client_secret_basic`, and `client_secret_post` for compatibility clients.
- Provider OAuth state lives in `OAUTH_KV`; sensitive token/code/client-secret material is stored hashed and grant props are encrypted.
- A separate resource Worker validates tokens through the Auth Worker's `validateToken()` Service Binding; Platform does not need JWKS/JWT plumbing.

Official/current sources:

~~~text
https://github.com/cloudflare/workers-oauth-provider
https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md
https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/resource-servers.md
https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/consent-page.md
https://github.com/cloudflare/workers-oauth-provider/blob/main/storage-schema.md
https://developers.openai.com/plugins/build/auth
https://chatgpt.com/oauth/client.json
~~~

## Superseded investigations

- [230](230-better-auth-1-7-7-upgrade-audit.md) is complete and remains useful dependency research.
- [231](231-worker-safe-cimd-metadata-transport.md) is closed as a superseded investigation. Its failed raw socket/TLS evidence is preserved; do not implement that custom transport.
- [232](232-chatgpt-cimd-private-key-jwt-acceptance.md) is closed as superseded before implementation. `private_key_jwt` is not a launch requirement when the selected provider and ChatGPT mutually support `none` + S256.

## Locked decisions / invariants

~~~text
- ChatGPT CIMD remains first-class and launch-critical
- Better Auth remains human identity/session authority
- Cloudflare Workers OAuth Provider owns MCP OAuth protocol/state
- use split authorization-server/resource-server topology
- OAUTH_KV owns OAuth clients/grants/tokens/transactions
- global_fetch_strictly_public is the CIMD SSRF boundary
- DCR remains compatibility
- explicit consent remains
- S256 PKCE remains mandatory
- Platform Project ownership and per-tool scopes remain VibeEasy-owned
- no Gemini-specific workaround is required for launch
- no dual Better Auth + Cloudflare MCP OAuth stack after cleanup
~~~

## Execution plan

1. [x] [230 — Upgrade Better Auth and re-audit ChatGPT CIMD behavior](230-better-auth-1-7-7-upgrade-audit.md) — completed research/dependency upgrade.
2. [x] [231 — Worker-safe CIMD metadata/JWKS transport](231-worker-safe-cimd-metadata-transport.md) — superseded investigation; raw socket path abandoned.
3. [x] [232 — ChatGPT CIMD private_key_jwt acceptance](232-chatgpt-cimd-private-key-jwt-acceptance.md) — superseded before implementation.
4. [x] [237 — Cloudflare OAuth authorization-server foundation](237-cloudflare-oauth-provider-foundation.md)
5. [x] [238 — Better Auth identity with Cloudflare OAuth authorization and consent](238-better-auth-identity-cloudflare-oauth-consent.md)
6. [x] [239 — Platform Cloudflare OAuth resource server](239-platform-cloudflare-oauth-resource-server.md)
7. [x] [240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth state](240-retire-better-auth-mcp-oauth.md)
8. [x] [241 — Cloudflare OAuth development cutover and ChatGPT acceptance](241-cloudflare-oauth-development-cutover.md)

Required order:

~~~text
230 complete
→ 231/232 superseded
→ 237
→ 238
→ 239
→ 240
→ 241
→ close 229
~~~

## Parent acceptance

- [x] Cloudflare OAuth Provider is the sole MCP OAuth protocol owner;
- [x] Better Auth remains the sole human identity/session owner;
- [x] CIMD works through `global_fetch_strictly_public` without custom network plumbing;
- [x] ChatGPT negotiates a supported public auth method and completes S256 PKCE;
- [x] Auth consent uses provider-owned validated transactions;
- [x] Platform validates tokens through Auth `validateToken()` Service Binding;
- [x] per-tool scopes and Project ownership remain enforced;
- [x] Better Auth MCP/CIMD/JWKS OAuth dependencies and no-owner PostgreSQL OAuth tables are removed;
- [x] DCR compatibility remains green;
- [x] fresh real ChatGPT connection completes OAuth and authenticated MCP read in development;
- [x] active docs/config describe only the final split.

## Non-goals

~~~text
no Better Auth human identity replacement
no custom OAuth implementation
no custom CIMD network transport
no private_key_jwt implementation for launch
no Gemini launch certification
no production rollout
~~~

Task 239 completed on 2026-10-04: Platform provider resource host/private Auth validation RPC, real split-worker/PostgreSQL/browser proof and the 1,084-test deterministic gate passed. No deployment. Task 240 is next; legacy OAuth cleanup and deployed ChatGPT acceptance remain open.

Task 240 completed on 2026-10-04: retired Better Auth MCP/CIMD/JWT stack and eight no-owner PostgreSQL protocol tables; preserved human identity/session/admission and regenerated the single pre-release baseline. Local PostgreSQL/workerd/Chromium and deterministic proof passed. No persistent reset/deployment. Task 241 is next; hosted acceptance and coordinated development cutover remain open.

Task 241 completed on 2026-10-04: authorized persistent local/development reset to the identity-only baseline, recorded-user recreation in both environments, matching development publication, migrated real DCR/MCP fixture and native Enter-key login correction. The final 26-task/1,069-test deterministic gate, actual browser regression and deployed DCR/MCP read passed. The operator confirmed a fresh ChatGPT CIMD sign-in/consent/return/Project-read journey after the correction. This is operator-observed hosted acceptance; local/cloud traces are separate evidence. All parent criteria are satisfied. No production or Gemini rollout occurred; Task 184's Inspector limitation remains independent. Task 234 is the next executable task.
