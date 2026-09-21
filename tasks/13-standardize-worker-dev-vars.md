# Task 13 — Standardize Worker local secrets with `.dev.vars`

## Goal

Make Cloudflare Worker configuration have one clear source of truth:

```text
apps/platform/.dev.vars
= local Worker secret values only

apps/platform/wrangler.jsonc vars
= non-sensitive Worker configuration

apps/platform/wrangler.jsonc secrets.required
= required deployed/local Worker secret contract

Cloudflare Worker secrets / CI
= deployed secret values

.env
= not a Worker configuration source
```

Cloudflare supports both `.dev.vars` and `.env` for local Worker development, but this repository standardizes on **`.dev.vars` only**. Do not maintain both conventions.

This task is configuration hardening only. Do not redesign auth, GitHub integration, Sandbox behavior, Hyperdrive, or deployment architecture.

## Recommended ordering

This task can be completed after Task 02 and before the real cloud/deployment tasks. It is independent of the database and MCP feature work.

## Current state to preserve

- `apps/platform/package.json` already starts Wrangler with `.dev.vars` for local development.
- `.gitignore` currently contains `.dev.vars*`, which correctly ignores real local secret files but also prevents committing a `.dev.vars.example` unless an explicit negation is added.
- `apps/platform/wrangler.jsonc` currently contains normal `vars`, but does not yet declare the required secret contract.
- The root `.env.example` still contains legacy Go/Sandbox Bridge/AWS-era configuration and comments about the new Worker. It must not remain an alternative source of truth for Worker secrets.
- `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` is a Wrangler/process environment override for local Hyperdrive. It is **not** a Worker binding and must not be treated as an application secret in `.dev.vars`.

## Files in scope

Primary:

```text
apps/platform/.dev.vars.example        # NEW
apps/platform/wrangler.jsonc           # MODIFY
.gitignore                              # MODIFY
apps/platform/package.json             # MODIFY only if needed to remove redundant/incorrect env loading
.env.example                            # MODIFY only to remove stale Worker/legacy guidance after verifying current consumers
README.md or apps/platform docs         # MODIFY only if a short local setup instruction is required
```

Do not edit runtime service code unless type generation reveals a real binding mismatch.

## Required changes

### 1. Add `apps/platform/.dev.vars.example`

Create a **committed placeholder file** containing names only — never real credentials.

At minimum document the local Worker secrets required by the current platform:

```dotenv
# Copy to .dev.vars and fill locally. Never commit .dev.vars.

BETTER_AUTH_SECRET=
GITHUB_APP_ID=
GITHUB_APP_INSTALLATION_ID=
GITHUB_APP_PRIVATE_KEY_PKCS8=
SANDBOX_ACCESS_SECRET=
```

Do not put real values, tokens, private-key material, or production secrets in the example.

Do not add normal non-sensitive configuration to this file merely for convenience. Keep non-sensitive Worker configuration in Wrangler `vars` or the appropriate generated/environment-specific Wrangler configuration.

### 2. Declare required secret names in `wrangler.jsonc`

Add the current Cloudflare Wrangler secret contract:

```json
{
  "secrets": {
    "required": [
      "BETTER_AUTH_SECRET",
      "GITHUB_APP_ID",
      "GITHUB_APP_INSTALLATION_ID",
      "GITHUB_APP_PRIVATE_KEY_PKCS8",
      "SANDBOX_ACCESS_SECRET"
    ]
  }
}
```

Merge this into the existing Wrangler configuration; do not replace containers, Durable Object bindings, migrations, Hyperdrive generation, or normal `vars`.

The purpose is:

- `wrangler dev` validates/loads the declared local secrets from `.dev.vars`.
- `wrangler types` can derive required secret bindings without inspecting an actual secret file.
- `wrangler deploy` / version upload fails when required deployed Worker secrets are missing.

If the installed Wrangler version rejects this property, first verify the current Cloudflare documentation and the repository's Wrangler version before changing the design. Do not silently fall back to committing secret names/values under ordinary `vars`.

### 3. Keep non-sensitive configuration in `vars`

Audit the current `Env` interface and classify runtime configuration intentionally.

Examples of non-sensitive configuration include values such as:

```text
SANDBOX_SLEEP_AFTER
SANDBOX_HOSTNAME
GITHUB_ORGANIZATION
GITHUB_STARTER_TEMPLATE
BETTER_AUTH_URL
```

Where these values live may differ between local/development/staging/production, but they must not be stored as fake secrets solely because `.dev.vars` exists.

Do not hardcode a localhost value into a configuration that will be deployed to production. If a value is environment-specific, preserve/use the existing generated Wrangler/environment mechanism rather than introducing a second config system.

### 4. Fix `.gitignore` so the example can be committed

Real local secret files must remain ignored, including environment-specific `.dev.vars.*` files.

Add an explicit exception for the example file, for example:

```gitignore
.dev.vars
.dev.vars.*
!.dev.vars.example
```

Equivalent patterns are acceptable if they guarantee all of the following:

- `apps/platform/.dev.vars` is ignored.
- `.dev.vars.development`, `.dev.vars.staging`, etc. are ignored.
- `apps/platform/.dev.vars.example` is tracked.

Do not weaken secret-file ignore protection just to make the example visible.

### 5. Remove `.env` as an active Worker configuration convention

The Worker must have one local convention: `.dev.vars`.

Audit current scripts/docs for Worker use of `.env`.

- Do not add `.env` loading to Wrangler.
- Remove stale comments that tell developers to configure Worker secrets in root `.env`.
- If the root `.env.example` is still required by non-Worker tooling, keep only the configuration that genuinely still has a consumer and clearly separate it from Worker setup.
- If it has no remaining legitimate consumers, deletion can be proposed, but do not delete it blindly as part of this task.

Do **not** move `DATABASE_URL` used by Drizzle migrations/integration tooling into `.dev.vars` merely to make everything look uniform. This task is specifically about **Worker bindings/secrets**.

### 6. Keep deployed secret values out of source control

Do not add production/staging values to Wrangler `vars`, `.dev.vars.example`, CI YAML, or committed scripts.

Deployment should continue to receive real values through Cloudflare Worker secrets / approved CI secret management, for example conceptually:

```bash
wrangler secret put BETTER_AUTH_SECRET
wrangler secret put GITHUB_APP_PRIVATE_KEY_PKCS8
```

The exact provisioning mechanism may later be automated, but this task must not add plaintext deployed secrets.

## Acceptance criteria

- `apps/platform/.dev.vars.example` exists and is tracked.
- `apps/platform/.dev.vars` and `.dev.vars.<environment>` remain ignored.
- No real secret value is committed.
- `wrangler.jsonc` declares the required Worker secret names.
- Normal non-sensitive configuration remains outside the secret-value file where appropriate.
- The platform Worker does not depend on root `.env` for local Worker bindings.
- `wrangler types` succeeds without requiring a real `.dev.vars` file and includes the required secret bindings.
- Local `pnpm --filter @vibeeasy/platform dev` uses `.dev.vars` as the Worker secret source.
- `corepack pnpm check` passes.
- Existing Sandbox container/DO/Hyperdrive configuration is preserved.

## Verification

Run at minimum:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
```

Also verify Git ignore behavior explicitly, for example:

```bash
git check-ignore apps/platform/.dev.vars
git check-ignore apps/platform/.dev.vars.development
```

and verify that:

```bash
git check-ignore apps/platform/.dev.vars.example
```

returns **not ignored**.

Do not start a real cloud deployment solely to complete this task.

## Non-goals

Do not:

- implement Task 02 preview behavior;
- change Better Auth flows;
- rotate or create real production secrets;
- redesign GitHub App permissions;
- change Hyperdrive/database architecture;
- migrate database CLI/test `DATABASE_URL` handling into Worker bindings;
- introduce Doppler/Vault/1Password/another secret manager;
- deploy production resources;
- add `.env` and `.dev.vars` as parallel supported Worker conventions.

## Completion report

When done, report:

1. files changed;
2. the final secret names declared in `secrets.required`;
3. which values remain ordinary `vars` and why;
4. exact validation commands run;
5. anything skipped because it requires deployed Cloudflare resources.
