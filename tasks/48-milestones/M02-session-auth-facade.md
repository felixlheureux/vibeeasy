# Milestone 02: Human Session Auth Façade & Boundary Isolation

## Status
**Completed**

## Objective
Prevent cross-subdomain cookie exposure and preserve strict domain boundaries between Auth (authorization server) and Platform (resource server).

## Architectural Invariants
1. **Host-Only Cookies**: Better Auth cookies remain host-only on Auth Worker origin. No `.vibeeasy.com` parent-domain cookies.
2. **Sole Authorization Server**: Auth Worker is the only issuer for OAuth 2.0 authorization endpoints and JWKS (`/.well-known/jwks.json`, `/oauth2/*`).
3. **No Blanket Proxying**: Platform Worker does NOT proxy the full `/api/auth/*` or OAuth endpoints. Platform Worker explicitly returns 404 for OAuth endpoints.
4. **Narrow Session Façade**: Platform Worker exposes only `/session/sign-in`, `/session/sign-out`, and `/session/current` forwarding to Auth Service Binding (`c.env.AUTH`) and faithfully mirroring `Set-Cookie` headers.

## Files Modified / Created
- [`apps/platform/src/http/session-facade.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/http/session-facade.ts)
- [`apps/platform/src/http/api.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/http/api.ts)
- [`apps/platform/src/http/session-facade.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/http/session-facade.test.ts)
- [`apps/platform/tests/session-facade.runtime.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/session-facade.runtime.test.ts)
- [`tests/cloud/auth-boundary.cloud.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/auth-boundary.cloud.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test src/http/session-facade.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime tests/session-facade.runtime.test.ts
```
