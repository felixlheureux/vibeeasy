# Task 11 — Working MCP OAuth Sign-In and Consent Pages

## Goal

Complete the human-facing authorization pages required by the existing Better Auth MCP/OAuth flow.

These must be functional authorization pages, not static stubs.

## Files in scope

- new `apps/platform/src/auth/pages.ts`
- `apps/platform/src/index.ts`
- auth/OAuth integration tests
- `apps/platform/src/auth/auth.ts` only if Better Auth's actual current flow requires a small configuration change

## Required pages

```text
GET /sign-in
GET /consent
```

Use minimal server-rendered Hono HTML.

Do not create a separate frontend application for these pages.

## Sign-in behavior

The page must use Better Auth's actual email/password sign-in flow and preserve the OAuth transaction/return target correctly.

Do not invent a parallel session/auth mechanism.

## Consent behavior

The page must render the requested scopes/client context provided by the real authorization transaction and support approve/deny using Better Auth's expected flow.

Do not auto-consent privileged scopes merely to simplify tests.

## CIMD security

Keep CIMD fail-closed unless the repository already has a safe Workers transport that:

- resolves once
- rejects private/special-use IPs
- pins the approved address
- preserves TLS verification for the original hostname
- rejects unsafe redirects

Do not replace this with a DNS pre-check followed by ordinary unpinned `fetch()`.

## Acceptance test

Prove a real local/integration OAuth flow as far as the local environment permits:

1. initiate authorization for the MCP resource
2. redirect to sign-in when unauthenticated
3. authenticate
4. reach consent with requested scopes
5. approve
6. exchange/obtain token according to Better Auth's actual flow
7. call `/mcp` with the token and receive an authorized response/tool listing

Also test deny/cancel behavior.

If CIMD prevents a full third-party-client flow in local tests, test the supported local client path and explicitly record the remaining CIMD cloud acceptance requirement rather than weakening CIMD security.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No full human dashboard.
- No custom OAuth server.
- No unsafe CIMD workaround.
