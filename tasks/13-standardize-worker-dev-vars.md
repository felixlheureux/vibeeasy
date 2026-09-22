# Task 13 — Standardize Worker local secrets with `.dev.vars`

## Goal

Make Cloudflare Worker configuration have one clear source of truth:

```text
apps/platform/.dev.vars
= local Worker secret values only

apps/platform/wrangler.jsonc vars
= base non-sensitive Worker configuration

apps/platform/wrangler.jsonc secrets.required
= required Worker secret-name contract

apps/platform/wrangler.generated.jsonc
= generated local/deploy config used by Wrangler, preserving the base secret contract

Cloudflare Worker secrets / CI
= deployed secret values

.env
= not a Worker configuration source
```

Cloudflare supports both `.dev.vars` and `.env` for local Worker development, but this repository standardizes on **`.dev.vars` only** for Worker-local secrets. Do not maintain both conventions.

This task is configuration hardening only. Do not redesign auth, GitHub integration, the headless-IDE/Sandbox boundary, Hyperdrive, MCP, or deployment architecture.

## Current repository configuration path

The platform does **not** run directly from the base `wrangler.jsonc` in normal local/deploy flows.

The current path is:

```text
apps/platform/wrangler.jsonc
        ↓
apps/platform/scripts/wrangler-config.mjs
        ↓
apps/platform/wrangler.generated.jsonc
        ↓
wrangler dev / deploy / related generated-config commands
```

The generator currently injects the environment-specific Hyperdrive ID plus `VIBEEASY_ENVIRONMENT` and `VIBEEASY_RELEASE` while preserving the rest of the base configuration.

Any `secrets.required` contract added to the base config must therefore survive generation unchanged and be validated on the generated config too.

Do not create a second secrets/config registry inside `wrangler-config.mjs`.

## Current state to preserve

- `apps/platform/package.json` already starts Wrangler with `.dev.vars` for local development.
- `.gitignore` currently contains `.dev.vars*`, which correctly ignores real local secret files but also prevents committing a `.dev.vars.example` unless an explicit negation is added.
- `apps/platform/wrangler.jsonc` currently contains normal `vars`, but does not yet declare the required secret contract.
- `apps/platform/scripts/wrangler-config.mjs` reads the base config and writes `wrangler.generated.jsonc`; this remains the single generated-config path.
- The root `.env.example` still contains legacy Go/Sandbox Bridge/AWS-era configuration and comments about the Worker. It must not remain an alternative source of truth for Worker secrets.
- `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` is a Wrangler/process environment override for local Hyperdrive. It is **not** a Worker binding and must not be treated as an application secret in `.dev.vars`.

## Files in scope

Primary:

```text
apps/platform/.dev.vars.example
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs   # only if preservation/validation needs a fix
.gitignore
apps/platform/package.json                  # only if needed to remove redundant/incorrect env loading
.env.example                                # remove stale Worker/legacy guidance after verifying consumers
docs/local-development.md                   # current setup contract
```

Do not edit runtime service code unless type generation reveals a real binding mismatch.

## 1. Add `apps/platform/.dev.vars.example`

Create a committed placeholder file containing names only — never real credentials.

At minimum document the local Worker secrets required by the current `Env` contract:

```dotenv
# Copy to .dev.vars and fill locally. Never commit .dev.vars.

BETTER_AUTH_SECRET=
GITHUB_APP_ID=
GITHUB_APP_INSTALLATION_ID=
GITHUB_APP_PRIVATE_KEY_PKCS8=
SANDBOX_ACCESS_SECRET=
```

Do not put real values, tokens, private-key material, or production secrets in the example.

Do not add normal non-sensitive configuration to this file merely for convenience.

## 2. Declare required secret names in the base Wrangler config

Use the current Wrangler `secrets.required` contract in `apps/platform/wrangler.jsonc`:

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

Merge this into the existing base configuration; do not replace containers, Durable Object bindings, migrations, normal `vars`, or generated Hyperdrive configuration.

The purpose is to keep the required secret names explicit and machine-readable without committing values.

If the installed Wrangler version rejects this property, verify current Cloudflare documentation and the pinned repo Wrangler version before changing the design. Do not silently fall back to putting secret values under ordinary `vars`.

## 3. Preserve the secret contract through generated Wrangler config

Generate both local and deploy-style configuration through the existing script/path as far as can be done without real deployment credentials.

Verify that:

```text
wrangler.jsonc secrets.required
        ↓ preserved
wrangler.generated.jsonc secrets.required
```

The generator may add/override only the environment-specific values it already owns, such as Hyperdrive binding ID and release/environment vars.

Do not make the generator independently enumerate the secret names; the base Wrangler config remains the source of truth.

Do not commit `wrangler.generated.jsonc` if the repository currently treats it as generated/ignored output.

## 4. Keep non-sensitive configuration in `vars`

Audit the current `Env` interface and classify runtime configuration intentionally.

Current non-sensitive examples include:

```text
VIBEEASY_ENVIRONMENT
VIBEEASY_RELEASE
SANDBOX_SLEEP_AFTER
SANDBOX_HOSTNAME
GITHUB_ORGANIZATION
GITHUB_STARTER_TEMPLATE
BETTER_AUTH_URL
```

Where these values live may differ between local/development/staging/production, but they must not be stored as fake secrets solely because `.dev.vars` exists.

Preserve the existing generated Wrangler/environment mechanism for values that differ per deployment.

## 5. Fix `.gitignore` so the example can be committed

Real local secret files must remain ignored, including environment-specific `.dev.vars.*` files.

Use an explicit exception for the example, for example:

```gitignore
.dev.vars
.dev.vars.*
!.dev.vars.example
```

Equivalent patterns are acceptable if they guarantee:

- `apps/platform/.dev.vars` is ignored;
- `.dev.vars.development`, `.dev.vars.staging`, etc. are ignored;
- `apps/platform/.dev.vars.example` is tracked.

Do not weaken secret-file ignore protection just to make the example visible.

## 6. Remove `.env` as an active Worker configuration convention

The Worker must have one local convention: `.dev.vars`.

Audit current scripts/docs for Worker use of `.env`.

- Do not add `.env` loading to Wrangler.
- Remove stale comments that tell developers to configure Worker secrets in root `.env`.
- If root `.env.example` still has legitimate non-Worker consumers, keep only those entries and clearly state that it is **not** a Worker binding source.
- If legacy Go/Sandbox Bridge entries no longer have any consumer, remove them rather than preserving dead configuration indefinitely.

Do **not** move `DATABASE_URL` used by Drizzle/other local CLI tooling into `.dev.vars` merely to make everything look uniform.

Cloud-test harness process variables used by Task 12 are also distinct from Worker bindings. Do not force those into `.dev.vars` unless the Worker itself consumes them.

## 7. Keep deployed secret values out of source control

Do not add production/staging values to Wrangler `vars`, `.dev.vars.example`, CI YAML, generated config, or committed scripts.

Deployment continues to receive actual secret values through Cloudflare Worker secrets / approved CI secret management.

This task standardizes names and local/deploy configuration contracts, not secret-value provisioning infrastructure.

## Acceptance criteria

- `apps/platform/.dev.vars.example` exists and is tracked;
- real `.dev.vars` files remain ignored;
- no real secret value is committed;
- the base Wrangler config declares the required Worker secret names;
- generated Wrangler config preserves the same `secrets.required` contract;
- `wrangler-config.mjs` does not become a second secret-name registry;
- normal non-sensitive configuration remains outside the secret-value file where appropriate;
- the platform Worker does not depend on root `.env` for local Worker bindings;
- `wrangler types`/config validation succeeds without requiring real secret values where supported by current Wrangler behavior;
- local platform dev continues to use `.dev.vars`;
- existing Sandbox container/DO/Hyperdrive configuration is preserved;
- `docs/local-development.md` describes the actual local secret/config path;
- `corepack pnpm check` passes.

## Verification

Run at minimum:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
```

Generate the local Wrangler config through the repository's real script and inspect/validate that required secret names survive generation.

Where feasible without deployment credentials, also exercise deploy-config generation using non-secret fixture environment values sufficient for config generation only; do not contact Cloudflare merely to complete this task.

Verify Git ignore behavior explicitly:

```bash
git check-ignore apps/platform/.dev.vars
git check-ignore apps/platform/.dev.vars.development
```

and verify:

```bash
git check-ignore apps/platform/.dev.vars.example
```

returns **not ignored**.

## Non-goals

- No preview behavior changes.
- No Better Auth/OAuth flow changes.
- No MCP tool changes.
- No rotation or creation of real production secrets.
- No GitHub App permission redesign.
- No Hyperdrive/database architecture changes.
- No database CLI/test `DATABASE_URL` migration into Worker bindings.
- No Doppler/Vault/1Password/another secret manager.
- No real production deployment.
- No `.env` and `.dev.vars` as parallel supported Worker-local conventions.

## Completion report

When done, report:

1. files changed;
2. final required secret names;
3. which values remain ordinary `vars` and why;
4. proof that generated config preserves the secret contract;
5. exact validation commands run;
6. anything skipped because it requires deployed Cloudflare resources.
