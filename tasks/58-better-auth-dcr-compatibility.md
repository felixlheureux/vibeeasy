# Task 58 — Better Auth DCR Compatibility

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enable bounded standards-compliant Dynamic Client Registration on the Auth Worker using the pinned Better Auth mechanism strictly as a legacy compatibility path.

```text
- apps/auth only plus focused auth/MCP integration tests
- <=2 milestones
- one compatibility/abuse failure model
- no CIMD networking
```

## Goal

Enable DCR only for clients that still require it, without creating a parallel registration store, broadening client capabilities, or weakening normal OAuth authorization/resource binding.

## Why now / dependency

Depends on Task 57. The core OAuth protected-resource path must already be green. MCP `2026-07-28` prefers CIMD and deprecates DCR; this task exists only for backwards/client compatibility.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/57-two-origin-oauth-protected-resource-contract.md
tasks/TEMPLATE.md engineering-quality gate
docs/external-dependency-research.md
apps/auth/**
current Better Auth rate-limit/configuration code
```

## Current implementation / starting map

Inspect pinned Better Auth 1.7 OAuth Provider configuration/options, generated auth schema, current rate-limit storage, and existing OAuth registration tests.

Do not create a VibeEasy-specific registration endpoint or persistence table.

## Current upstream research — revalidate before implementation

Current Better Auth 1.7 / MCP guidance states:

```text
- MCP 2026-07-28 deprecates DCR in favor of CIMD;
- Better Auth never enables DCR implicitly for MCP;
- `allowDynamicClientRegistration` enables RFC 7591 registration;
- unauthenticated registration is a separate explicit option;
- public dynamically registered clients use `token_endpoint_auth_method: none`;
- public clients always require PKCE;
- redirect URI validation is exact and application-type aware;
- registration scope metadata is a capability ceiling/subset, not user authorization;
- OAuth Provider has endpoint-specific rate limits, including a stricter `/oauth2/register` limit;
- Better Auth's global rate limiting is disabled in development by default and memory storage is not a distributed global guard in serverless production.
```

Authoritative sources to re-check:

```text
https://better-auth.com/docs/plugins/oauth-provider
https://better-auth.com/docs/concepts/rate-limit
current MCP 2026-07-28 authorization/client-registration guidance
RFC 7591 only for the legacy DCR wire contract
```

## Locked decisions / invariants

```text
- DCR is compatibility, not VibeEasy's preferred modern client identity path;
- use Better Auth's supported DCR mechanism;
- no custom client-registration persistence;
- registration does not grant user authorization, scopes, workspace access, or product permissions;
- normal consent/scopes/resource binding still apply;
- no wildcard/arbitrary redirect relaxation;
- public/browser/CLI compatibility should not require issuing a long-lived client secret;
- do not enable unauthenticated confidential-client creation unless a concrete required client and security review justify it;
- DCR abuse controls must use a production-suitable distributed/authoritative limit path, not per-isolate in-memory counters alone.
```

## Implementation decisions still open

```text
- exact Better Auth 1.7 option names after pinned-source inspection;
- whether required legacy MCP clients need unauthenticated DCR at all;
- if unauthenticated DCR is needed, which narrow client metadata/grant/auth-method profile VibeEasy accepts;
- exact production rate-limit storage/configuration consistent with the current auth architecture.
```

## Scope

### Expected to change

```text
apps/auth Better Auth OAuth Provider configuration
focused DCR tests
small auth rate-limit configuration/schema only if required by the chosen supported mechanism
small config/docs updates if required
```

### Do not change in this task

```text
CIMD
platform resource-server semantics
personal workspace
hosted-client certification
custom OAuth client store
client_credentials product authorization
```

## External research questions

Before coding verify current Better Auth source/types and required client behavior:

```text
1. Do any beta-compatible clients actually require DCR once CIMD is available, and do they require unauthenticated registration?
2. Can VibeEasy restrict DCR to public authorization-code clients with PKCE and exact redirects while remaining compatible with those clients?
3. What metadata fields can clients self-assert, and which fields remain server-owned/restricted?
4. What registration-scope semantics prevent a client from self-granting broader platform capability?
5. How is `/oauth2/register` rate limiting implemented in the pinned version, and what storage is safe across Worker isolates?
6. What Cloudflare-trusted client IP header/configuration is already established for Better Auth rate limiting?
```

Do not enable `allowUnauthenticatedClientRegistration` merely because it makes a smoke test easier.

## Engineering proof obligations

Prove:

```text
- registration alone grants zero user/platform authorization;
- untrusted metadata cannot set restricted/trusted fields such as consent bypass or server-owned scope ceilings;
- unsupported confidential/client_credentials profiles are rejected if not explicitly required;
- exact redirect policy rejects credentials/fragments/routable HTTP/wildcard variants;
- public clients remain PKCE-bound;
- resource and granted scope still come from the normal Task-57 OAuth flow;
- rate limiting uses the intended trusted client-IP signal and a production-suitable shared/authoritative storage model when global enforcement is required.
```

# Implementation playbook

## Milestone 1 — enable the narrowest required Better Auth DCR profile

### Deliverable

Legacy clients can register only through Better Auth's supported RFC 7591 path with the smallest capability profile necessary for beta interoperability.

### Implementation direction

Start from `allowDynamicClientRegistration`; add unauthenticated registration only if research proves a required client needs it. Prefer public authorization-code clients (`token_endpoint_auth_method: none`) and server-owned PKCE/scope policy.

Use Better Auth's own metadata validation and restricted-field model; do not recreate RFC 7591 parsing in Hono.

### Validate before continuing

Focused auth tests cover valid registration, malformed metadata, unsafe redirect variants, unsupported auth/grant types, restricted-field attempts, and rate-limit behavior at the owned boundary.

**Gate:** do not proceed if registration can widen authorization capability.

## Milestone 2 — prove registered client still follows normal OAuth → platform path

### Deliverable

A registered compatibility client completes Task-57 authorization and obtains only the normally authorized resource-bound token.

### Validate before continuing

Registration without user authorization must fail to access platform `/mcp`; normal consent/resource/scope rules remain unchanged.

# Failure / recovery cases to implement

```text
unsafe redirect URI
malformed metadata
restricted/server-owned field attempt
unsupported confidential/grant profile
registration flood/rate-limit path
registration without authorization
registered client requests unauthorized scope/resource
```

# Tests

Required focused coverage:

```text
valid narrow registration
unsafe/malformed/restricted registration rejection
PKCE required for public client
rate limit uses the intended production-safe path/configuration
registered client completes normal OAuth
registration alone grants no platform access
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check
```

# Documentation impact

Document DCR explicitly as a legacy/backwards compatibility path, not the preferred modern MCP client identity mechanism.

# Acceptance criteria

- [ ] DCR uses Better Auth's supported implementation and is explicitly compatibility-only;
- [ ] the accepted client profile is the narrowest one required by current beta clients;
- [ ] redirect/client metadata validation is bounded and fail-closed;
- [ ] DCR cannot assign trusted fields, user grants, platform scopes, or resource access;
- [ ] production abuse/rate-limit behavior is explicit and not accidentally per-isolate only;
- [ ] no parallel registration store exists;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when DCR is a safe legacy compatibility path. Do not continue into CIMD or expand DCR to capabilities no required client needs.

# Non-goals

```text
- No CIMD.
- No vendor-specific client forks.
- No admin registration UI.
- No confidential/client_credentials DCR unless explicitly required by researched beta compatibility.
```

# Completion report

Compatibility correction (2026-10-01): Gemini Connected Apps was observed requesting `client_secret_post` with authorization-code/refresh-token grants. The registration guard now allows this explicit profile through Better Auth alongside `none`, with mandatory PKCE and existing consent/scope/resource controls. Unsupported/omitted auth methods and anonymous client-credentials grants remain rejected. This is the concrete hosted-client requirement covered by the exception above.

Report exactly:

```text
Implemented:
Engineering evidence:
- Better Auth registration path used:
- accepted/rejected client profile:
- abuse/rate-limit model:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
