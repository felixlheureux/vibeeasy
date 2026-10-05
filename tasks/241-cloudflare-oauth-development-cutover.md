# Task 241 — Cloudflare OAuth Development Cutover and ChatGPT Acceptance

**Status:** Complete — 2026-10-04; development cutover, recorded-user recreation, native Enter-key correction and fresh ChatGPT acceptance confirmed.

**Priority:** P0
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)
**Depends on:** [240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth State](240-retire-better-auth-mcp-oauth.md)

## Task-size gate — must pass before implementation

One outcome: deploy the completed Cloudflare OAuth architecture to development and prove a fresh real ChatGPT CIMD connection can authenticate and execute MCP.

~~~text
[x] implementation already complete locally
[x] owns development infra/app cutover + hosted acceptance
[x] no new architecture unless acceptance finds a concrete blocker
[x] no Gemini acceptance requirement
[x] no production rollout
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
ChatGPT
→ Platform RFC 9728 metadata
→ Auth OAuthAuthorizationServer
→ CIMD via global_fetch_strictly_public
→ provider negotiates ChatGPT to mutually supported none
→ S256 PKCE
→ Better Auth human sign-in/session
→ Cloudflare provider consent/grant/code/token in OAUTH_KV
→ Platform OAuthResourceServer
→ Auth Service Binding validateToken
→ VibeEasy Principal + per-tool scopes
→ MCP
~~~

## B. Known-good repository pattern

Use existing deployment scripts, OpenTofu outputs, cloud preflight and hosted MCP OAuth acceptance tooling. Do not manually edit provider resources.

## C. State, race, and retry model

Development OAuth state is disposable. Cut over coherently: provision OAUTH_KV/config, deploy Auth, deploy matching Platform, then create a fresh client connection. If deploy outcome is uncertain, inspect deployed release/config before retry.

## D. Trust and data-boundary model

Safe evidence may include release SHAs, public metadata URLs/client ID, status categories and safe correlation IDs. Never log cookies, codes, state, verifier, client secret, tokens, consent handle, raw KV records or credentials.

## E. External guarantees vs observations

Re-check current ChatGPT public metadata and OpenAI auth docs immediately before acceptance. Do not require `private_key_jwt` when Cloudflare provider correctly negotiates a mutually supported `none` method.

## F. Configuration and constant ownership

Prove exact development OAUTH_KV, `global_fetch_strictly_public`, canonical issuer/resource, AUTH Service Binding, and absence of old Better Auth OAuth/JWKS config.

## G. Applicable contract/developer rules

~~~text
deployment → existing deploy/infra tooling
Auth provider → real Cloudflare Worker/KV
resource validation → real Service Binding
browser → real hosted ChatGPT OAuth
MCP → real authenticated read/tool request
~~~

## Goal

Prove the Cloudflare-provider OAuth architecture works end to end in development with ChatGPT as a first-class CIMD client.

## Why now / dependency

Tasks 237–240 replace the old protocol stack locally. Parent 229 cannot close until the real hosted ChatGPT flow succeeds.

## Required context

~~~text
AGENTS.md
docs/local-development.md
docs/testing.md
docs/configuration.md
tasks/229-chatgpt-first-class-cimd-auth.md
tasks/237-cloudflare-oauth-provider-foundation.md
tasks/238-better-auth-identity-cloudflare-oauth-consent.md
tasks/239-platform-cloudflare-oauth-resource-server.md
tasks/240-retire-better-auth-mcp-oauth.md
scripts/deploy-platform.ts
scripts/mcp-oauth-host-acceptance.ts
scripts/cloud-preflight.ts
~~~

## Current implementation / starting map

No historical Better Auth OAuth connection or Gemini proof counts. Use a fresh ChatGPT connection after both development Workers and OAUTH_KV configuration are current.

## Locked decisions / invariants

~~~text
- ChatGPT CIMD is launch-critical
- none + S256 is valid/current first-class ChatGPT auth when negotiated by Cloudflare provider
- private_key_jwt is not required unless current provider/ChatGPT contract makes it required
- DCR remains compatibility
- Gemini is not a close criterion
- no production rollout
- no manual provider-state edits
~~~

## Implementation decisions still open

~~~text
- exact fresh ChatGPT connection UI flow at execution time
- whether an existing development OAUTH_KV namespace should be recreated/cleaned
- exact safe acceptance diagnostics needed
~~~

## Scope

This task includes development infra apply, Auth/Platform deployment, metadata smoke, fresh ChatGPT OAuth, authenticated MCP read, DCR compatibility smoke and safe evidence/docs.

### Expected to change

~~~text
deployment/acceptance scripts only if needed
task completion evidence
active docs for final deployed contract
~~~

### May change if required

~~~text
narrow implementation corrections discovered by hosted acceptance
cloud preflight for OAUTH_KV/provider checks
~~~

### Do not change in this task

~~~text
production
Gemini-specific workaround
new OAuth architecture
automatic checkpoint tasks 233–236
~~~

## External research questions

1. What does ChatGPT `client.json` currently advertise?
2. Does OpenAI still prefer CIMD when supported?
3. Is `global_fetch_strictly_public` still required by the pinned Cloudflare provider?
4. What provider version is actually deployed/pinned?

# Engineering proof obligations

~~~text
Platform protected-resource metadata → exact Auth issuer
Auth metadata → CIMD + S256 + correct resource/issuer
fresh ChatGPT → stable CIMD client_id → metadata fetch → sign-in → consent → callback → token exchange
authenticated tools/list succeeds
authenticated bounded read succeeds
scope + Project ownership enforced
synthetic DCR compatibility remains green
wrong/missing bearer → 401
wrong resource token → reject
foreign/missing Origin on Auth mutation → reject
~~~

# Implementation playbook

## Milestone 1 — development cutover

Task 240 regenerates the single pre-release PostgreSQL baseline without Better Auth OAuth/JWKS tables. Existing persistent local/Neon development journals are incompatible. Plan and explicitly authorize the development database reset/recreation and operator account/admission recreation before deploying consumers; Task 240 performs no persistent reset. Do not copy old OAuth clients/grants/tokens into KV.

Apply/prove OAUTH_KV/config, deploy Auth then Platform via canonical scripts, inspect exact releases/readiness.

## Milestone 2 — metadata + fresh ChatGPT OAuth

Run metadata smoke, create a fresh ChatGPT connection, and observe only safe phase/status evidence.

## Milestone 3 — MCP + compatibility closeout

Run authenticated MCP read, DCR compatibility smoke, and full deterministic gate if code changed during acceptance.

# Cross-cutting implementation rules

~~~text
- no stale connection as acceptance
- no secret logging
- no manual KV record creation
- no production
- no Gemini workaround
- no fallback to Better Auth OAuth
~~~

# Failure / recovery cases to implement

~~~text
infra/deploy response uncertain
Auth deploy succeeds but Platform deploy fails
CIMD fetch denied
consent/browser continuation fails
token exchange fails
Service Binding validation fails
MCP scope/ownership fails
~~~

Preserve safe phase evidence and fix the owning layer; never reintroduce old OAuth plumbing.

# Tests

Hosted ChatGPT evidence is mandatory. Synthetic/local tests from prior tasks are prerequisites, not substitutes.

# Verification ladder

~~~bash
corepack pnpm cloud:preflight
corepack pnpm test:mcp:oauth-host
corepack pnpm check
~~~

Plus explicit development deploy/metadata/ChatGPT acceptance using existing scripts/current product UI.

# Documentation impact

Update active architecture/local-development/testing/auth docs to the deployed split. Parent 229 closes only when docs no longer describe Better Auth as MCP OAuth issuer.

# Acceptance criteria

- [x] development OAUTH_KV/config is exact and healthy;
- [x] Auth and Platform deploy the intended matching architecture;
- [x] public metadata/discovery is correct;
- [x] fresh ChatGPT uses CIMD successfully;
- [x] sign-in + explicit consent succeeds;
- [x] token exchange succeeds using Cloudflare provider negotiation;
- [x] authenticated ChatGPT MCP read succeeds;
- [x] resource/scope/ownership enforcement remains correct;
- [x] DCR compatibility smoke remains green;
- [x] safe hosted evidence is recorded;
- [x] docs reflect deployed architecture;
- [x] parent 229 can close.

# Stop condition

Stop after real development ChatGPT acceptance and parent-229 closeout evidence. Do not proceed to production or Gemini certification.

# Non-goals

~~~text
- No production deployment
- No Gemini certification
- No private_key_jwt implementation
- No automatic checkpoint work
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Development infra/deploy:
Current ChatGPT metadata:
CIMD negotiation:
Browser OAuth result:
Authenticated MCP proof:
DCR compatibility:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Task 239 handoff — satisfied by this task

Platform now validates only Cloudflare-provider tokens over Auth RPC. The deployed-cloud fixture in `tests/cloud/oauth.ts` and its discovery assertions in `tests/cloud/auth-boundary.cloud.test.ts` still target the pre-cutover deployment; migrate them to provider DCR, native consent, the Auth-origin issuer and path-specific provider metadata before cutover acceptance. They were not executed as Task 239 evidence. Platform `AUTH_JWKS_URL` and its derived coordinate are already retired; basic resource discovery advertises no mandatory operation scopes.

## Execution evidence — 2026-10-04

Implemented:

- Migrated the shared deployed OAuth fixture from retired Better Auth client creation/query-based consent to Cloudflare `/oauth/register` and real Chromium sign-in/provider-bound consent. The official MCP SDK still owns discovery, S256, state and code/token exchange. Browser errors suppress URLs, bodies and credentials; only fixed phase categories are reported. Human session cookies are separated from provider consent cookies, and the binding must be consumed. Internally created PostgreSQL fixture connections are now closed.
- Updated Auth/Platform cloud discovery to the Auth-origin issuer, provider endpoints and path-specific resource metadata. The focused cloud test records identity ownership before signup, reuses the actual personal Workspace and performs authenticated `projects.list`; it no longer creates a second fixture Workspace or expects JWKS.
- Added real workerd/KV/PostgreSQL/Chromium proof using the exact shared cloud OAuth fixture to the existing explicit OAuth browser suite. Initial local observation failed because filtering cookies by an HTTP URL omitted Secure cookies; observation now selects cookies by the exact Auth host from the owned context. Product cookie policy and deadlines were unchanged. Both browser cases subsequently passed.
- Removed automatic publication retries from the canonical deployment launcher. An uncertain result stops for live version/configuration inspection before an operator retries.

Research:

- Rechecked [current ChatGPT metadata](https://chatgpt.com/oauth/client.json): stable CIMD client ID and callback, plural `none`/`private_key_jwt` capabilities, legacy singular preference `private_key_jwt`.
- [Official OpenAI authentication documentation](https://developers.openai.com/plugins/build/auth) continues to prefer CIMD when selected and allows public `none` with S256 through mutually supported-method negotiation.
- [Cloudflare authorization-server documentation](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md) still requires `global_fetch_strictly_public` for CIMD advertisement/network safety. Repository and deployed bundle use exact provider 1.2.1; no dependency upgrade or custom metadata transport.

Development cutover:

- Operator explicitly authorized deleting development/local data and recreating the user from the ignored `vibeeasy-development-account.txt`. Credentials were consumed privately and never printed.
- Verified Neon project `morning-king-41483545`, host `ep-steep-wind-au0fh6mu.c-10.us-east-1.aws.neon.tech`, database `neondb`, Hyperdrive `eff3c3328b12413b9efafdf1ee226aea` and OAuth KV `99f161a0c3964ee5a7aa96a411805203`. OpenTofu development refresh/plan reported no changes; no apply was needed.
- Before reset, development contained one user/account/admission/session, three Workspaces, zero Projects/source backups/checkpoints/snapshots, and the old `c2989c8a…` journal. Both local and development inventories independently rejected any owned Project/checkpoint artifacts before reset.
- Verified local Unix Docker context and Compose `docker`/`postgres` ownership. Disabled new connections for each database and terminated other clients before transactionally dropping/recreating `public` and `drizzle`. Proved empty schemas, then applied only the committed baseline, SHA-256 `da3ad5f8152ab24df509bf2067c550ead3d99f8af138ce6b9c6656eb447390ac`. Both have 16 canonical identity/business tables, no OAuth/JWKS tables, one journal entry and bootstrap-only rows before account recreation.
- Held the connection freeze across canonical development publication, without holding a DB transaction across provider calls. Reopened connections only after publication succeeded. No lost deployment result occurred; no retries were needed. Production/dispatch were untouched; no old OAuth state was copied into KV.
- Recreated the recorded user in both environments through canonical admission and real dashboard signup, then verified login, one personal Workspace, dashboard identity/Projects reads and logout. Updated only the account file verification note; its existing credentials remain intact.

| Development Worker | Published version |
| --- | --- |
| Auth | `fd8f8f38-d915-49e4-85db-57f1808e8b9e` |
| Platform | `46508fa9-bddf-499b-85d3-99d9244c2558` |
| Preview ingress | `3de2d317-f915-4af4-a495-fae3d1c1913c` |
| Dashboard | `5f73364c-eeae-4702-9f13-43b3f12f67f3` |

Matching Auth/Platform `/ready` responses report checkout release `c0efe92e6c67ff026e8055403249d4ec40b79e63`, contract version 1. Publication included the reviewed working-tree fixture/deploy changes; the release SHA identifies the checkout commit, not a new commit created by this task. Live settings verify Auth-only exact OAUTH_KV and strict-public flag, Platform AUTH → `auth-dev`, and no obsolete JWKS/GitHub or Platform Better Auth secret bindings. Auth protocol logging remains disabled.

Provider/cloud evidence:

- Real development DCR → Chromium login → explicit bound consent → SDK token exchange → Platform Auth RPC validation → authenticated tools/list and bounded `projects.list` passed. Real session-cookie REST/facade and browser session reads also passed; owned test identity/Workspace cleanup succeeded.
- Synthetic admission using the actual current ChatGPT CIMD URL was accepted by the deployed provider and reached required sign-in. Discovery advertises CIMD/S256 and server methods `client_secret_basic`, `client_secret_post`, `none`; current ChatGPT advertises `none`, `private_key_jwt`. This proves real metadata retrieval/admission and a supported intersection, **not a hosted ChatGPT token exchange**.
- Missing/invalid MCP bearer returned 401. Missing/foreign Origin on Auth consent mutation returned 403. Actual local split-worker tests in the deterministic gate retain wrong-audience/expiry/revocation, operation-scope and foreign-Project enforcement proof.

Validation:

- `corepack pnpm check`: 26/26 tasks passed, 1,069 tests; static checks and real starter D1 proof passed. Initial sandbox-only run could not access Docker/workerd; the unrestricted local run passed.
- `corepack pnpm test:auth:browser`: 2/2 actual Chromium/workerd/PostgreSQL cases passed after cookie-observation correction.
- Focused root ownership/preflight/Inspector runner tests: 18/18 passed.
- Final tooling typechecks and static checks passed.
- `corepack pnpm cloud:preflight`: matching deployed release/readiness passed.
- `corepack pnpm test:cloud tests/cloud/auth-boundary.cloud.test.ts`: 1/1 real development case passed.

Hosted acceptance chronology (before final confirmation):

The operator attempted a fresh ChatGPT connection and reported returning to the same login page immediately after credential submission, before observed consent. A separate Chromium reproduction with the recorded account and live ChatGPT CIMD reached consent: GET /authorize 303 → GET /sign-in 200 → POST /sign-in 303 → GET /authorize 200, with host-only Secure HttpOnly SameSite=Lax human-session and consent cookies. This reproduction was signed out afterward. The hosted failure is not yet reproduced or resolved; browser/device and visible error/Continue state were requested. Fresh hosted ChatGPT CIMD sign-in/consent, provider token exchange and authenticated ChatGPT read remain pending operator evidence. No attached ChatGPT browser/account automation capability is available in this session. The operator has been given the current MCP URL and asked to create a fresh connection and report safe phase/read evidence. The separate interactive Inspector reference runner has not been run; its documented 2.9.0 issuer-scoped listing/reuse limitation remains unchanged. Neither local/synthetic tests nor the DCR cloud result substitutes for hosted ChatGPT evidence. At that stage, Task 241 and parent 229 remained open; the final operator confirmation below supersedes that pending status.

Docs impact: updated architecture.md, local-development.md and testing.md to describe deployed provider ownership, explicit baseline reset/account recreation, fixture proof and inspect-before-retry deployment behavior. No Project/runtime/checkpoint/product tool contract changed.

### Hosted login-return investigation and native form correction

The operator supplied the safe route progression from ChatGPT's CIMD sign-in to plain `/sign-in` with no parameters and no credential error. Sensitive continuation values were neither copied into this record nor replayed.

A real deployed Chromium reproduction using Enter in the password field produced that exact route/result: POST `/sign-in` returned 200, no session cookie was set, no consent appeared, and the unavailable-social-provider notice was present. The first submit button was Apple. [HTML implicit submission](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission) activates the form's first submit control; the earlier mouse-click acceptance did not cover this path.

Correction: the native Auth presentation places a hidden enabled credential submit control before the optional provider controls. It carries no provider choice, is excluded from focus/accessibility presentation, and routes Enter through the same canonical credential handler as the visible Login/Continue button. Explicit social clicks retain existing unavailable-provider behavior. No JavaScript, OAuth continuation reconstruction, server bypass or new authentication path was added.

Regression: the shared cloud fixture now submits credentials with Enter. Before the fix, the new local regression expired its existing five-second Vitest test deadline while waiting for consent that could never appear; the independent deployed probe already established the wrong-submit cause. After the fix, both actual workerd/PostgreSQL/Chromium cases passed with unchanged test/browser/runtime deadlines. Final deployment/cloud/hosted verification follows below.

The post-form-fix aggregate initially passed 25/26 tasks but the starter live-D1 seed returned HTTP 404: the task-owned dashboard launcher was still listening on fixed port 5173. Its graceful shutdown freed the owned local ports; the identical focused starter proof then passed. No timeout, retry, assertion or harness was changed. Both account recreations had already been verified and remain persisted. Final aggregate repetition uses normal scheduling with those ports free.

### Final corrected development publication and proof

- Final normal-scheduling `corepack pnpm check` passed 26/26 tasks and 1,069 tests after owned launcher cleanup. `corepack pnpm test:auth:browser` passed both cases with the shared cloud fixture using Enter. All original timeout limits remain unchanged.
- Canonical development publication completed without retry. Final versions: Auth `164f0f16-af26-4bea-93a1-00dd39b72c3a`, Platform `36e8e4c3-baba-436e-87f8-039f1c118a4c`, preview ingress `572c63fc-85fc-44ee-b8bc-4aeafd80c679`, dashboard `d0276228-c1a1-489f-95b0-c51cf6ea34d6`. Database/account recreation was not repeated; production/dispatch remain untouched.
- The previously failing deployed Enter reproduction now produces POST `/sign-in` 303 → GET `/authorize` 200 with consent and host-only Secure HttpOnly session/binding cookies. The unavailable-provider notice is absent. The recorded account was signed out after the probe.
- Final `corepack pnpm test:cloud tests/cloud/auth-boundary.cloud.test.ts` passed 1/1: Enter-key credentials, explicit consent/callback, SDK code/token exchange, authenticated MCP tools/list and `projects.list`, and real session/browser REST/facade reads. Its owned test user and Workspace were cleaned.
- The task-owned local launcher was stopped gracefully after both account verifications; Docker/database data and recreated local user are retained.
- The operator was asked to create a fresh ChatGPT connection after the correction, approve consent and execute a Project read. Final hosted confirmation remains pending; parent 229 is not yet closed.

### Fresh hosted ChatGPT confirmation — task complete

After final deployment and live Enter-key/cloud verification, the operator was asked to create a fresh ChatGPT connection, sign in, approve consent, return to ChatGPT and execute a VibeEasy Project read. The operator replied **“it works”** to that explicit end-to-end question. This is operator-observed hosted acceptance; no independent ChatGPT browser trace, token response or returned Project content was captured. The current real CIMD metadata, provider public-method/S256 contract, live admission and authenticated cloud path are separately verified above.

All task acceptance criteria are now satisfied and parent 229 can close. The initial hosted login-return failure and its reproduced native-submit cause remain recorded; no hosted proof was waived. The standalone Inspector reference gate was not run and remains a documented deviation, independent of successful ChatGPT acceptance and unchanged Task 184. Stop here: no production/Gemini rollout or automatic-checkpoint implementation.
