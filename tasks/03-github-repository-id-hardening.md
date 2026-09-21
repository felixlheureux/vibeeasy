# Task 03 — GitHub Repository-ID Hardening

## Goal

Finish the trusted repository-identity path for Sandbox Git access.

`WorkspaceSpec.repository_id` is now required and repository metadata loading rejects missing/invalid numeric GitHub repository IDs. The outbound Git handler must therefore stop falling back to a GitHub lookup by repository name.

## Files in scope

- `apps/platform/src/sandbox/container.ts`
- focused Git outbound tests

## Required changes

In `authenticatedGithubHandler`:

- require `ctx.params.repositoryId`
- require it to be a positive safe integer
- fail closed when it is missing/invalid
- call `getScopedInstallationToken(repositoryId)` directly
- remove fallback to `getScopedInstallationTokenForRepository(fullName)`

Continue validating the exact smart-HTTP path against `allowedRepository`.

Continue refusing redirects with credentials attached.

## Security invariant

The trusted platform passes both:

```text
allowedRepository = owner/repo
repositoryId      = numeric GitHub repository ID
```

The container cannot choose these values.

The outbound handler uses:

- `allowedRepository` to constrain the requested smart-HTTP path
- `repositoryId` to mint the one-repository `contents:write` installation token

## Tests

Add focused tests proving:

- correct repository path + valid numeric ID mints a scoped token and forwards
- missing repository ID fails closed
- invalid repository ID fails closed
- wrong repository path fails before token minting
- no repository-discovery API call is required during outbound Git requests
- redirects are still refused

## Acceptance criteria

No active Sandbox Git path calls `getScopedInstallationTokenForRepository()` to rediscover repository identity.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
```

## Non-goals

- Do not redesign GitHub provisioning.
- Do not change branch semantics.
- Do not add caching unless needed by the existing direct-ID path.
