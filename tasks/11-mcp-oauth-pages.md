# Task 11 — Working MCP OAuth Sign-In and Consent Pages

## Goal

Complete the human-facing authorization pages required by the existing Better Auth MCP/OAuth flow while preserving the current transport/domain boundaries.

These must be functional authorization pages, not static stubs.

The current auth configuration already declares:

```text
loginPage   = /sign-in
consentPage = /consent
resource    = /mcp
```

and the canonical agent scopes live in `apps/platform/src/auth/options.ts`.

Do not redesign authentication or introduce a second OAuth implementation.

## Code ownership

Keep auth HTTP behavior in the auth domain and keep the Worker entrypoint/composition layers small.

Preferred shape:

```text
apps/platform/src/auth/
├── auth.ts
├── options.ts
├── pages.ts and/or http.ts

apps/platform/src/http/api.ts
→ composes the auth HTTP adapter/pages

apps/platform/src/index.ts
→ host routing / Worker exports only
```

Exact filenames are flexible, but:

- do **not** add sign-in/consent route bodies directly to `index.ts`;
- do **not** turn `http/api.ts` into a page/controller dumping ground;
- keep Better Auth/OAuth-specific transport behavior under `auth/`;
- reuse the existing Better Auth instance/options and PostgreSQL state.

## Required pages

```text
GET /sign-in
GET /consent
```

Use minimal server-rendered Hono HTML unless Better Auth's current supported flow provides a simpler equivalent that preserves the same architecture.

Do not create a separate frontend application for these pages.

## Sign-in behavior

The page must use Better Auth's actual email/password sign-in/session flow and preserve the OAuth transaction/return target correctly.

Do not invent:

```text
parallel session cookies
custom login tokens
MCP-only user state
```

The authenticated actor seen by MCP after authorization must be the same Better Auth user identity used by REST/application services.

## Consent behavior

The page must render the requested scopes/client context from the real authorization transaction and support approve/deny using Better Auth's expected flow.

The currently supported agent scopes are defined centrally in `auth/options.ts`; do not duplicate a second scope registry in the page code.

Do not auto-consent privileged scopes merely to simplify tests.

The consent UI may present human-friendly labels/descriptions, but authorization decisions must remain based on the canonical scope values.

## MCP boundary

This task must preserve the MCP structure established before it:

```text
mcp/server.ts
→ authentication/session + MCP composition only

apps/mcp.ts
ide/mcp.ts
→ domain-owned tool adapters

AppsService / HeadlessIdeService
→ authoritative product behavior
```

OAuth pages must not call IDE/Sandbox application behavior directly.

A successful OAuth flow should authorize the existing `/mcp` endpoint; it should not create a second MCP handler or alternate tool registry.

## CIMD security

Keep CIMD fail-closed unless the repository already has a safe Workers transport that:

- resolves once;
- rejects private/special-use IPs;
- pins the approved address;
- preserves TLS verification for the original hostname;
- rejects unsafe redirects.

Do not replace this with a DNS pre-check followed by ordinary unpinned `fetch()`.

If the full external-client CIMD path cannot safely run yet, keep the existing rejection behavior and prove the supported local/client path without weakening it.

## Tests

Prefer a high-fidelity auth integration path.

Use real PostgreSQL 18 through the existing Testcontainers setup for Better Auth/OAuth persistence. Do not replace auth/database state with hand-written session/database mocks merely to make the flow easier to test.

Use the real HTTP/auth/MCP handlers for the integration flow as far as the local environment permits.

At minimum prove:

1. initiate authorization for the MCP resource;
2. unauthenticated actor reaches the sign-in flow;
3. authenticate through Better Auth;
4. OAuth transaction survives the sign-in redirect/round trip;
5. reach consent with the actual requested scopes/client context;
6. deny/cancel produces the expected authorization outcome;
7. approve produces the expected authorization result/token flow;
8. call `/mcp` with the resulting authorization and receive an authenticated `tools/list` response;
9. call at least one non-provider-backed read tool (for example an app-list/inspect fixture) to prove claims/scopes reach the existing MCP domain adapter;
10. insufficient scopes remain rejected by the established MCP scope behavior.

Do not require a real GitHub repository or real Cloudflare Sandbox merely to prove OAuth mechanics. Real provider behavior belongs in the cloud acceptance suite.

If CIMD prevents a full third-party-client path locally, test the supported local client path and explicitly record the remaining CIMD cloud acceptance requirement rather than weakening CIMD security.

## Documentation impact

Update `docs/architecture.md` only if the implemented OAuth/sign-in/consent behavior changes the durable auth/MCP contract or trust boundary.

Update `docs/local-development.md` if local auth/OAuth setup, test-user setup, URLs, or required configuration changes.

Do not add auth page details to `AGENTS.md` unless they establish a new durable engineering invariant.

## Acceptance criteria

- `/sign-in` and `/consent` are functional Better Auth OAuth surfaces;
- route/page implementation is owned by the auth domain, not `index.ts`;
- the existing `/mcp` handler and domain-owned MCP tool adapters remain authoritative;
- requested scopes come from the real OAuth transaction and canonical scope registry;
- approve and deny paths both work;
- real PostgreSQL backs the local integration test;
- no parallel session/auth mechanism is introduced;
- CIMD remains fail-closed unless the safe pinned transport exists;
- `corepack pnpm check` passes.

## Verification

Run narrow auth/MCP integration tests first, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No full human dashboard.
- No custom OAuth server.
- No unsafe CIMD workaround.
- No new MCP tool semantics.
- No direct Sandbox/provider calls from auth pages.
- No route accumulation in `index.ts`.
