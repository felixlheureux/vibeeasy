# Task 02 — Finish Dedicated Preview Origin

## Goal

Complete the dedicated preview-origin design without breaking Vite absolute assets, HMR, or SPA routes.

The intended public split is:

```text
api.vibeeasy.dev      → platform API/auth/MCP
sandbox.vibeeasy.dev  → untrusted preview traffic
```

Both may route to the same Worker implementation.

## Existing work to preserve

Already implemented:

- host-based routing in `apps/platform/src/index.ts`
- `SANDBOX_HOSTNAME` in `Env`
- platform-origin preview catch-all removed
- proxy request header sanitization
- reserved preview-cookie response filtering
- preview security tests

Do not undo these.

## Files in scope

- `apps/platform/src/index.ts`
- `apps/platform/src/sandbox/service.ts`
- `apps/platform/wrangler.jsonc`
- `apps/platform/test/preview-security.test.ts`
- focused additional preview tests if needed

## Required changes

### 1. Return the correct preview hostname

`sandbox.ensure()` currently builds `sandbox_url` from the request origin. If the request arrived at `api.vibeeasy.dev`, that produces the wrong URL.

Build preview URLs from the configured sandbox hostname/origin instead.

The returned URL must look like:

```text
https://sandbox.vibeeasy.dev/s/<signed-token>/
```

Do not derive the preview origin from the API request origin.

### 2. Configure `SANDBOX_HOSTNAME`

Add `SANDBOX_HOSTNAME` as ordinary non-secret Worker configuration for deployment/local configuration as appropriate.

Do not put it in secret storage.

### 3. Support Vite absolute paths on the sandbox origin

Vite uses absolute paths such as:

```text
/@vite/client
/@fs/...
/src/...
/node_modules/.vite/...
/__vite_ping
```

Customer SPA navigation may also use arbitrary paths.

On `sandbox.vibeeasy.dev` only:

1. `/s/:token/*` verifies the signed token and establishes the secure preview-routing cookie.
2. Subsequent preview-origin requests may use the signed `ve_sandbox_token` cookie to identify the app and proxy absolute paths/HMR requests to the same Sandbox.
3. Missing/invalid preview cookie must return `404` or another safe non-leaking response.

This sandbox-origin fallback is acceptable because the whole origin is reserved for untrusted preview traffic.

**Never restore this fallback on `api.vibeeasy.dev`.**

### 4. Preserve the security boundary

Preview proxying must continue stripping:

- `Authorization`
- inbound cookies before forwarding into generated code
- inbound `x-vibeeasy-*`
- Cloudflare identity/internal headers covered by the existing sanitizer

Generated code must not be able to overwrite VibeEasy's reserved preview-routing cookie.

## Acceptance criteria

- Platform hostname never serves preview traffic.
- Sandbox hostname never serves platform REST/auth/MCP routes.
- `sandbox.ensure()` returns a URL on `sandbox.vibeeasy.dev`.
- Visiting `/s/:token/` establishes preview routing.
- Absolute Vite/HMR/app paths on the sandbox hostname are proxied using the validated preview cookie.
- Missing or invalid preview token/cookie does not proxy arbitrary traffic.
- Existing security tests remain valid.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

If a real local Vite preview can be exercised without provider credentials, verify `/@vite/client` and a source asset through the preview origin as well.

## Non-goals

- No new service/Worker for preview.
- No per-app preview subdomain yet.
- No OAuth work.
- No deployment implementation.
