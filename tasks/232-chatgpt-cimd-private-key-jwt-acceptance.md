# Task 232 — ChatGPT CIMD private_key_jwt and Hosted Acceptance

**Status:** Superseded before implementation — 2026-10-04. Cloudflare's OAuth provider explicitly negotiates current ChatGPT CIMD metadata to the mutually supported public method `none` with S256 PKCE; private_key_jwt is not a launch requirement. Hosted ChatGPT acceptance moves to Task 241.

**Priority:** P0  
**Parent:** [229](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [231](231-worker-safe-cimd-metadata-transport.md)

## Task-size gate

One outcome: complete the real ChatGPT CIMD authorization-code flow through `private_key_jwt` + S256 PKCE and prove an authenticated MCP read from a fresh ChatGPT connection.

Use current pinned Better Auth behavior from Task 230. Do not pre-assume a negotiation shim is required.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
Platform protected-resource metadata/challenge
→ Auth authorization-server discovery
→ Better Auth CIMD client resolution
→ Auth sign-in/consent pages
→ Better Auth authorization-code issuance
→ Better Auth token endpoint/private_key_jwt verification
→ Platform JWT/resource authorization
→ MCP server
~~~

Task 231 owns metadata/JWKS transport. This task may change only the auth-method compatibility seam proven necessary by Task 230 plus acceptance/tests.

## B. Known-good repository pattern

Reuse the existing Better Auth OAuth provider, current Auth browser journey, PostgreSQL integration fixtures, Platform verifier and hosted MCP acceptance tooling. Do not add a second OAuth/JWT implementation.

## C. State, race, and retry model

Authorization codes are single-use. PKCE verifier and client assertions are request-bound. A lost token response does not authorize replaying a consumed code blindly. Client-assertion jti replay remains Better Auth-owned durable enforcement. Hosted acceptance uses a fresh connection rather than mutating/reusing opaque stale continuations.

## D. Trust and data-boundary model

ChatGPT client metadata/JWKS are public but untrusted until validated. OAuth continuation, cookies, authorization codes, PKCE verifier, assertions and tokens are secret/ephemeral and must not be logged. Public client_id may be recorded exactly.

## E. External guarantees vs observations

Distinguish OpenAI current docs, live public client metadata, Task-230 pinned Better Auth behavior, Task-231 transport proof and observed hosted traces. If ChatGPT metadata changes, use current contract rather than hard-coding the authoring snapshot.

## F. Configuration and constant ownership

No new environment knob is expected. Any auth-method compatibility policy belongs in the Better Auth provider/client-discovery seam, not deployment config. No timeout changes without repository timeout investigation.

## G. Applicable contract/developer rules

~~~text
OAuth protocol → Better Auth current provider/CIMD owner → real code/token integration proof
Browser forms → existing Auth pages → actual browser sign-in/consent journey
Resource authorization → Platform verifier/contracts → token accepted only for exact MCP resource/scopes
Hosted acceptance → existing explicit provider harness → fresh ChatGPT connection + authenticated MCP read
Testing → docs/testing.md → deterministic first, hosted evidence separately
~~~

---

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

## Why now / dependency

Task 231 makes CIMD metadata/JWKS transport real. This task closes the remaining OAuth semantics and proves ChatGPT as a first-class hosted client. It is the final child before parent 229 can close.

## Required context

~~~text
AGENTS.md
docs/external-dependency-research.md
docs/testing.md
tasks/229-chatgpt-first-class-cimd-auth.md
tasks/230-better-auth-1-7-7-upgrade-audit.md
tasks/231-worker-safe-cimd-metadata-transport.md
apps/auth/src/options.ts
apps/auth/src/cimd.ts
apps/auth/src/index.ts
apps/auth/src/pages.ts
apps/auth/tests/cimd*.ts
apps/auth/tests/dcr.integration.test.ts
apps/platform OAuth/resource verifier tests
hosted MCP/auth acceptance scripts
~~~

## Current implementation / starting map

Current development advertises CIMD but historically rejected all metadata fetches. Task 231 replaces that transport. Task 230 determines whether current Better Auth already handles ChatGPT's singular `private_key_jwt` metadata without a compatibility hook.

## Locked decisions / invariants

~~~text
- ChatGPT CIMD is the primary hosted auth path
- private_key_jwt remains Better Auth-owned when currently advertised
- S256 PKCE is mandatory
- consent remains required
- exact redirect/resource/scope enforcement remains
- DCR stays available as compatibility
- no ChatGPT hostname bypass
- no second JWT verifier
- Gemini acceptance is not required
~~~

## Implementation decisions still open

~~~text
- whether any auth-method compatibility hook is needed after Task 230
- exact generic selection policy if current upstream cannot consume mutually supported plural methods
- exact development deployment/hosted acceptance invocation using existing tooling
~~~

## Scope

This task includes the narrow remaining auth-method compatibility seam (only if proven necessary), full synthetic code/token flow, and real fresh ChatGPT acceptance.

### Expected to change

~~~text
apps/auth/src/options.ts if compatibility logic is actually required
Auth CIMD/OAuth integration tests
hosted Auth/MCP acceptance harness or docs
safe diagnostic phase labels if needed
~~~

### May change if required

~~~text
apps/auth/src/cimd.ts only for metadata-profile integration, not transport redesign
Auth discovery assertions
Platform verifier test fixture
~~~

### Do not change in this task

~~~text
login/consent UI design
Platform business authorization rules
DCR policy except regression preservation
Gemini-specific behavior
mTLS policy
production deployment without explicit operator authorization
~~~

## External research questions

Before coding/hosted acceptance re-check:

1. What does ChatGPT's live client metadata currently advertise?
2. What does OpenAI currently require for CIMD/private_key_jwt/PKCE?
3. Does the Task-230 pinned Better Auth release need any negotiation extension for that exact metadata?
4. What exact JWKS/assertion algorithms are advertised and supported?
5. What hosted-client cache/reconnect behavior requires a genuinely fresh connection?

Record current facts and implementation consequences; do not preserve stale authoring assumptions.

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

## Scope (legacy summary)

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

# Engineering proof obligations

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

# Implementation playbook

## Milestone 1 — synthetic ChatGPT-shaped CIMD OAuth flow

Use real Better Auth + PostgreSQL + Task-231 transport seam to prove ChatGPT-shaped metadata, authorization, S256 PKCE, consent, RS256 private_key_jwt token exchange and Platform resource verification. Add only the compatibility hook Task 230 proved necessary.

**Gate:** full synthetic flow and negative assertion/PKCE/resource cases pass before deployment.

## Milestone 2 — development deployment + fresh ChatGPT OAuth

With explicit operator authorization, deploy through the existing development workflow. Create a fresh ChatGPT connection so discovery/client metadata is not reused from the broken attempt. Record only safe phase/status evidence.

**Gate:** token exchange succeeds through CIMD/private_key_jwt.

## Milestone 3 — authenticated MCP proof and closeout

From that fresh ChatGPT connection, perform a bounded authenticated MCP read and record the result category. Re-run deterministic gates after any final correction.

# Cross-cutting implementation rules

~~~text
- Better Auth owns JWT/assertion verification
- no vendor hostname bypass
- no logging opaque OAuth secrets/continuations
- no DCR substitution for ChatGPT acceptance
- no Gemini-specific exception
- no replay of consumed authorization codes after unknown outcomes
~~~

# Failure / recovery cases to implement

~~~text
wrong signature/kid/iss/sub/aud/expiry/jti replay → reject
missing/wrong PKCE verifier → reject
redirect/resource/scope mismatch → reject
metadata/JWKS transport failure → safe invalid_client-style failure
hosted token response lost after possible code consumption → inspect/restart fresh flow; no blind code replay
ChatGPT metadata contract changed → re-evaluate current docs/metadata before compatibility code
~~~

# Tests

Reuse existing browser/Auth/PostgreSQL/Platform verification journeys and add the smallest ChatGPT-shaped CIMD private_key_jwt integration. Hosted acceptance is separate evidence and must not be replaced by mocks.

## DCR / Gemini policy

Keep DCR green as a compatibility path unless the Better Auth upgrade breaks it.

Gemini hosted acceptance is **not required** to close this task or parent 229. Do not add Gemini-specific auth exceptions.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm test:auth:browser
corepack pnpm check
~~~

Then development-only hosted ChatGPT acceptance with explicit operator deployment authorization under the existing deployment workflow.

# Documentation impact

Update active Auth/MCP docs to describe ChatGPT CIMD as the primary supported hosted path only after the hosted acceptance passes. Keep DCR documented as compatibility. Do not claim Gemini launch support from this task.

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

# Non-goals

~~~text
- No Auth UI redesign
- No custom JWT verifier
- No DCR removal
- No Gemini launch certification
- No mTLS rollout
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
Current ChatGPT metadata:
Auth-method compatibility result:
Synthetic private_key_jwt flow:
Hosted deployment/release:
Fresh ChatGPT connection evidence:
Authenticated MCP proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
