# Task 232 — ChatGPT CIMD private_key_jwt and Hosted Acceptance

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [231](231-worker-safe-cimd-metadata-transport.md)

## Task-size gate

One outcome: complete the real ChatGPT CIMD authorization-code flow through `private_key_jwt` + S256 PKCE and prove an authenticated MCP read from a fresh ChatGPT connection.

Use current pinned Better Auth behavior from Task 230. Do not pre-assume a negotiation shim is required.

## Current ChatGPT contract

At authoring, the live stable document is:

~~~text
client_id
→ https://chatgpt.com/oauth/client.json

token_endpoint_auth_method
→ private_key_jwt

token_endpoint_auth_methods_supported
→ none, private_key_jwt

token_endpoint_auth_signing_alg
→ RS256

jwks_uri
→ https://chatgpt.com/oauth/jwks.json

grant_types
→ authorization_code, refresh_token

response_types
→ code
~~~

OpenAI documents that CIMD is preferred when supported, that ChatGPT uses authorization-code + S256 PKCE, and that `private_key_jwt` assertions must be verified against its published JWKS.

## Goal

Fresh ChatGPT connection:

~~~text
GET protected-resource metadata
→ discover VibeEasy Auth issuer
→ see CIMD supported
→ client_id=https://chatgpt.com/oauth/client.json
→ VibeEasy securely fetches/validates metadata
→ authorize with S256 PKCE
→ user signs in
→ user consents
→ ChatGPT callback receives code
→ ChatGPT token request includes signed client assertion
→ Better Auth securely fetches ChatGPT JWKS through Task-231 transport
→ verifies private_key_jwt + jti
→ issues resource/scoped token
→ ChatGPT calls MCP successfully
~~~

DCR remains present as compatibility but must not be used to claim ChatGPT CIMD acceptance.

## Engineering-quality gate

### First inspect Task-230 result

If upgraded Better Auth correctly consumes ChatGPT's current singular `private_key_jwt`, do not add negotiation code.

If current ChatGPT removes the singular field or Better Auth still cannot select a mutually supported method, use the narrowest documented OAuth-provider extension/hook available in the pinned release. Do not fork the provider or rewrite metadata for one hostname unless upstream leaves no generic standards-shaped extension.

Any selection policy must be generic:

~~~text
intersection(client advertised methods, server supported methods)
→ choose one server-supported method under explicit documented policy
~~~

Do not trust array order as preference; OpenAI says its plural list has no preference order.

### private_key_jwt remains Better Auth-owned

Preserve pinned Better Auth validation for:

~~~text
RS256/signing algorithm
JWKS public key
iss = client_id
sub = client_id
aud = token endpoint / accepted issuer
exp/iat lifetime
single-use jti replay protection
client auth method = private_key_jwt
~~~

Do not add a second JWT verifier.

### Discovery must be truthful

Authorization-server metadata must include the capabilities actually supported:

~~~text
client_id_metadata_document_supported = true
code_challenge_methods_supported includes S256
token_endpoint_auth_methods_supported includes private_key_jwt
authorization_response_iss_parameter_supported truthful
registration_endpoint may remain for DCR compatibility
~~~

Protected-resource metadata must identify the exact Auth issuer/resource relationship already owned by the Platform.

## Scope

Expected:

~~~text
apps/auth/src/options.ts
Auth CIMD/OAuth integration tests
possibly narrow provider-extension compatibility code only if Task 230 proves necessary
existing hosted MCP/auth acceptance harness/docs
~~~

May change if needed:

~~~text
apps/auth/src/cimd.ts only for metadata-profile integration, not transport redesign
Auth metadata assertions
safe diagnostic phase labels
~~~

Do not change:

~~~text
login/consent UI design
Platform business authorization
DCR policy except regression preservation
Gemini-specific behavior
mTLS policy
production deployment without explicit operator authorization
~~~

## Proof obligations

### Synthetic full-flow integration

Use real Better Auth + PostgreSQL.

Synthetic CIMD client must publish:

~~~text
token_endpoint_auth_method = private_key_jwt
token_endpoint_auth_methods_supported = [none, private_key_jwt]
jwks_uri
authorization_code + refresh_token
code
valid redirect URI
~~~

Complete:

~~~text
authorize + S256
sign-in
consent
code issuance
RS256 client_assertion token exchange
resource/scopes
access token
Platform verification
~~~

Negative cases:

~~~text
wrong signature
wrong kid / missing key
wrong iss/sub
wrong aud
expired assertion
excess lifetime if bounded
reused jti
missing/wrong PKCE verifier
redirect mismatch
resource mismatch
scope escalation
JWKS transport failure
metadata/JWKS redirect/private target
~~~

Reuse existing Better Auth tests where they already prove a property; do not duplicate upstream primitives unnecessarily.

### Real ChatGPT acceptance

Use a **fresh** ChatGPT connection after the deployed development Auth artifact is updated.

Record only safe evidence:

~~~text
deployed release/version
metadata route/status
client_id category/exact public CIMD URL
authorize route/status
sign-in/consent progression
token endpoint success/failure category
MCP authenticated read result
safe error/correlation IDs
~~~

Never record:

~~~text
cookies
authorization codes
PKCE verifier
state/signed continuation
client_assertion JWT
access/refresh tokens
raw JWKS
user credentials
~~~

Acceptance must show:

~~~text
ChatGPT used CIMD, not DCR
client_id = stable ChatGPT CIMD URL when issuer requirements are met
private_key_jwt exchange succeeded if still advertised as singular preference
authenticated MCP read succeeded
~~~

If ChatGPT changes its metadata before execution, record the new public contract and use current OpenAI docs rather than preserving stale assumptions.

## DCR / Gemini policy

Keep DCR green as a compatibility path unless the Better Auth upgrade breaks it.

Gemini hosted acceptance is **not required** to close this task or parent 229. Do not add Gemini-specific auth exceptions.

## Verification

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm test:auth:browser
corepack pnpm check
~~~

Then development-only hosted ChatGPT acceptance with explicit operator deployment authorization under the existing deployment workflow.

## Acceptance criteria

- [ ] CIMD remains truthfully advertised;
- [ ] ChatGPT metadata is fetched/validated through Task-231 transport;
- [ ] current ChatGPT auth-method metadata is handled without vendor-specific bypass;
- [ ] private_key_jwt code exchange succeeds and uses ChatGPT JWKS;
- [ ] S256 PKCE, redirect, resource, scope and consent remain enforced;
- [ ] client assertion replay/claim failures are rejected;
- [ ] DCR compatibility remains green;
- [ ] fresh real ChatGPT connection completes OAuth;
- [ ] ChatGPT performs an authenticated MCP read;
- [ ] safe hosted evidence is recorded;
- [ ] full deterministic gate passes.

## Stop condition

Stop when ChatGPT CIMD works end-to-end as the primary hosted-client auth path.

Do not broaden into Gemini launch certification, mTLS rollout or generic auth redesign.
