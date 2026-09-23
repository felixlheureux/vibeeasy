# Doppler bootstrap guide

This guide defines the **manual Doppler setup required before Task 43 is implemented**.

Task 43 will replace the repository's current `.dev.vars` / `.env.cloud` workflows with these configs and add the `pnpm` wrappers. Until Task 43 lands, current scripts may still reference the legacy files.

## Project

Create one Doppler project:

```text
vibeeasy-platform
```

Doppler recommends lowercase hyphenated project names.

## Environments and configs

Use exactly these environments today:

```text
Development   slug: dev
Test          slug: test
Production    slug: prd
```

This uses 3 of the Doppler Developer plan's 4 environments. Keep the fourth unused. If VibeEasy later adds staging, create:

```text
Staging       slug: stg
```

Doppler currently allows 4 environments/project and 10 configs/environment on the Developer plan.

### Development configs

```text
dev
├── dev_personal    # Doppler personal config; local overrides
└── dev_ops         # branch config; development infra/deploy credentials
```

`dev_personal` inherits `dev` automatically. Doppler personal configs are intended for user-specific development overrides.

`dev_ops` is a branch config of `dev`, so it inherits the development runtime values and adds deployment/operator credentials.

### Test config

```text
test
```

The Test environment is **only for real-cloud acceptance / trusted test-operator inputs**. Ordinary unit, integration, runtime, and starter tests never use Doppler.

### Production configs

```text
prd
└── prd_ops          # branch config; production infra/deploy credentials
```

`prd_ops` inherits the production runtime values and adds deployment/operator credentials.

## Doppler key naming rules

Doppler keys must use:

```text
UPPER_SNAKE_CASE
```

Rules for VibeEasy:

1. Use the consumer's canonical environment-variable name whenever one already exists.
2. Do **not** prefix normal keys with `DEV_`, `TEST_`, or `PRD_`; Doppler config scope already identifies the environment.
3. Keep provider-native names unchanged, e.g. `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`, `DATABASE_URL`.
4. Keep cloud-test harness names prefixed `VIBEEASY_CLOUD_TEST_` because that prefix is a real trust-boundary/consumer namespace, not an environment namespace.
5. Do not create Doppler keys named `TF_VAR_*`. Doppler keys are the canonical uppercase names; the Task-43 infra wrapper maps selected values to OpenTofu's lowercase `TF_VAR_*` child-process names.
6. Do not create aliases for the same value unless a current consumer genuinely requires a different name.

---

# 1. Development root config: `dev`

Create these keys in the **`dev` root config**.

| Key | Secret? | What to put there |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | High-entropy development auth secret. Generate separately from production. |
| `BETTER_AUTH_URL` | no | Public deployed development API origin, currently expected to be something like `https://api.vibeeasy.dev`. Use the actual dev platform origin. |
| `GITHUB_APP_ID` | no | Numeric ID of the GitHub App used by the development VibeEasy platform. |
| `GITHUB_APP_INSTALLATION_ID` | no | Numeric installation ID for that GitHub App in the VibeEasy GitHub organization. |
| `GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | Full multiline PKCS#8 private key for the development GitHub App. |
| `SANDBOX_ACCESS_SECRET` | yes | High-entropy secret used by VibeEasy to sign/verify development Sandbox access. |
| `SANDBOX_HOSTNAME` | no | Development Sandbox/preview host. Current code uses `sandbox.vibeeasy.dev`; Task 27 may later refine preview-host semantics. |

### Generate the random secrets

For `BETTER_AUTH_SECRET`, Better Auth requires at least 32 high-entropy characters. Either use the Better Auth CLI or:

```bash
openssl rand -base64 32
```

Use a separate random value for `SANDBOX_ACCESS_SECRET`:

```bash
openssl rand -base64 32
```

Do not reuse the Better Auth secret as the Sandbox secret.

### GitHub App private key

Paste the **entire multiline PKCS#8 key** into Doppler, including:

```text
-----BEGIN PRIVATE KEY-----
...
-----END PRIVATE KEY-----
```

Do not base64-encode it merely to store it in Doppler.

If the existing GitHub App key is already the value currently used successfully by `GITHUB_APP_PRIVATE_KEY_PKCS8`, migrate that exact value.

---

# 2. Your personal local config: `dev_personal`

Doppler normally creates a personal config for users in the development environment. Use `dev_personal` for **local-machine overrides/additions only**.

Create/override:

| Key | Secret? | Value |
| --- | --- | --- |
| `BETTER_AUTH_URL` | no | `http://localhost:8787` |
| `BETTER_AUTH_SECRET` | yes | A separate local-only random secret. Recommended rather than using the deployed dev auth secret locally. |
| `SANDBOX_ACCESS_SECRET` | yes | A separate local-only random secret. |
| `DATABASE_URL` | yes | Direct PostgreSQL URL used by local Drizzle migration/tooling. For the current setup this may be the development Neon connection URL. |
| `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | yes | Direct PostgreSQL URL used by local `wrangler dev` for the `HYPERDRIVE` binding. It may be the same URI as `DATABASE_URL`. |

Do **not** duplicate the GitHub App keys into `dev_personal`; they inherit from `dev` unless you intentionally need a different local GitHub App.

Cloudflare's recommended local Hyperdrive environment variable for a binding named `HYPERDRIVE` is exactly:

```text
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE
```

When connecting directly to Neon/PostgreSQL, include the required TLS option such as `sslmode=require` if it is not already present in the provided connection string.

### Temporary database note

`DATABASE_URL` / the local Hyperdrive connection string are operational copies of a provider-generated database credential. The long-term Task-43 implementation should avoid unnecessary duplication where a protected state/provider lookup can safely derive the value, but **today these names are required by existing local tooling**.

---

# 3. Development operator config: `dev_ops`

Create a **branch config under `dev`** named:

```text
dev_ops
```

It inherits `dev`. Add only development deploy/infrastructure credentials and coordinates:

| Key | Secret? | What to put there |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | yes | Least-privilege Cloudflare API token for development infrastructure/deployment. |
| `CLOUDFLARE_ACCOUNT_ID` | no | Cloudflare account ID owning VibeEasy resources. |
| `NEON_API_KEY` | yes | Neon API key used to provision/manage the development Neon project. |
| `NEON_REGION_ID` | no | Neon region ID used by the development OpenTofu root. |

Do **not** create these Doppler keys:

```text
TF_VAR_cloudflare_account_id
TF_VAR_neon_region_id
```

Task 43 must transform:

```text
CLOUDFLARE_ACCOUNT_ID
→ TF_VAR_cloudflare_account_id

NEON_REGION_ID
→ TF_VAR_neon_region_id
```

only in the OpenTofu child process.

### OpenTofu backend credentials

Do not invent backend credential names yet.

The repository declares an S3-compatible backend interface but the secure remote backend/provider has not been finalized. Once the backend is selected, add its **provider-native authentication environment variables** to `dev_ops` and `prd_ops`, and document them in `docs/secrets.md`.

Never commit backend access keys in `.tf`, `.tfvars`, or `backend.hcl`.

---

# 4. Real-cloud acceptance config: `test`

The `test` root config is for **Task-12 real-cloud acceptance only**.

Create:

| Key | Secret? | What to put there |
| --- | --- | --- |
| `VIBEEASY_CLOUD_TEST_PLATFORM_URL` | no | Public deployed **development** VibeEasy origin used by E2E, e.g. `https://api.vibeeasy.dev`. |
| `VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID` | no | Cloudflare Container application UUID for the isolated development target. This is a temporary explicit provider coordinate and may later be derived. |
| `VIBEEASY_CLOUD_TEST_DATABASE_URL` | yes | Direct PostgreSQL URL used by the temporary Task-12 fixture bootstrap/cleanup path. Task 24 should eventually remove this requirement. |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID` | no | Cloudflare account ID used by trusted E2E provider assertions. |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN` | yes | Least-privilege token used only for E2E provider assertions / physical Sandbox-container lifecycle control. |
| `VIBEEASY_CLOUD_TEST_GITHUB_APP_ID` | no | GitHub App ID required by the current E2E provider helper. |
| `VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID` | no | GitHub App installation ID required by the current E2E provider helper. |
| `VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION` | no | `vibeeasy` unless the isolated target changes organization. |
| `VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | Full multiline GitHub App PKCS#8 key used by the trusted provider helper. |

### Important rename from the current repository

The current E2E code expects:

```text
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE
```

because `.env.cloud` could not conveniently own the multiline secret.

**Do not create that file-path key in Doppler.**

Task 43 must change the harness to consume:

```text
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8
```

directly from the process environment and remove the local PEM-file requirement.

### Credential isolation

Prefer dedicated least-privilege E2E provider credentials over production credentials.

For the initial development E2E, some GitHub App coordinates may temporarily be the same underlying development App values. If values are duplicated between `dev` and `test`, treat that as a migration limitation, not the desired long-term architecture. The test harness should eventually use dedicated provider-verification credentials or a controlled composition mechanism rather than maintaining duplicated long-lived secrets manually.

Ordinary tests must never read this Doppler config.

---

# 5. Production root config: `prd`

Create the production equivalents with **independent secret values**:

| Key | Secret? | What to put there |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | Production-only high-entropy auth secret. Never reuse dev. |
| `BETTER_AUTH_URL` | no | Production API origin. |
| `GITHUB_APP_ID` | no | Production GitHub App ID. Prefer a separate production GitHub App from development. |
| `GITHUB_APP_INSTALLATION_ID` | no | Production GitHub App installation ID. |
| `GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | Production GitHub App PKCS#8 key. |
| `SANDBOX_ACCESS_SECRET` | yes | Production-only Sandbox signing/access secret. Never reuse dev. |
| `SANDBOX_HOSTNAME` | no | Production Sandbox/preview host. Use the actual production domain once defined. |

Do not create placeholder fake production credentials merely to satisfy `secrets:doctor`. Task 43 should distinguish “production not bootstrapped yet” from “configured incorrectly” until production setup is intentionally performed.

---

# 6. Production operator config: `prd_ops`

Create a branch config under `prd`:

```text
prd_ops
```

Add:

| Key | Secret? | What to put there |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | yes | Production-scoped least-privilege Cloudflare infrastructure/deploy token. Do not reuse a broad dev token. |
| `CLOUDFLARE_ACCOUNT_ID` | no | Production Cloudflare account ID. May equal development if resources share one account. |
| `NEON_API_KEY` | yes | Production Neon provisioning credential. Prefer scope separation where Neon supports it. |
| `NEON_REGION_ID` | no | Production Neon region ID. |

Add backend authentication here only after the protected remote state backend is selected.

---

# Values that must NOT be created in Doppler

These values are derived or safely committed and should not become another stored copy.

## Derived at build/deploy time

```text
VIBEEASY_RELEASE
```

Source: exact Git commit SHA.

```text
VIBEEASY_ENVIRONMENT
```

Source: selected deployment target (`development` / `production`, `local` for local dev).

```text
VIBEEASY_HYPERDRIVE_ID
```

Source: selected OpenTofu environment's explicit `hyperdrive_id` output.

```text
dispatch_namespace
neon_project_id
```

Source: OpenTofu outputs. Deployment tooling reads only named non-sensitive outputs when required.

## Safe static committed application configuration

Keep these in version-controlled Wrangler/application config unless a real environment difference appears:

```text
GITHUB_ORGANIZATION=vibeeasy
GITHUB_STARTER_TEMPLATE=vibeeasy/starter
SANDBOX_SLEEP_AFTER=2m
```

`SANDBOX_HOSTNAME` is **not** in this list because it is naturally environment-specific.

## OpenTofu adapter variables

Do not store:

```text
TF_VAR_cloudflare_account_id
TF_VAR_neon_region_id
```

Store the canonical Doppler keys:

```text
CLOUDFLARE_ACCOUNT_ID
NEON_REGION_ID
```

and transform only for the Tofu subprocess.

## CI bootstrap credentials

Do not store `DOPPLER_TOKEN` inside Doppler itself.

Local development uses `doppler login`. CI needs a Doppler bootstrap identity/token outside Doppler. Task 43 must use the narrowest mechanism supported by the active Doppler plan and CI environment.

---

# Complete target matrix

`✓` means the key should exist in that config. `override` means the config inherits a value but deliberately replaces it.

| Key | dev | dev_personal | dev_ops | test | prd | prd_ops |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| `BETTER_AUTH_SECRET` | ✓ | override | inherited | — | ✓ | inherited |
| `BETTER_AUTH_URL` | ✓ | override | inherited | — | ✓ | inherited |
| `GITHUB_APP_ID` | ✓ | inherited | inherited | — | ✓ | inherited |
| `GITHUB_APP_INSTALLATION_ID` | ✓ | inherited | inherited | — | ✓ | inherited |
| `GITHUB_APP_PRIVATE_KEY_PKCS8` | ✓ | inherited | inherited | — | ✓ | inherited |
| `SANDBOX_ACCESS_SECRET` | ✓ | override | inherited | — | ✓ | inherited |
| `SANDBOX_HOSTNAME` | ✓ | inherited | inherited | — | ✓ | inherited |
| `DATABASE_URL` | — | ✓ | — | — | — | — |
| `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | — | ✓ | — | — | — | — |
| `CLOUDFLARE_API_TOKEN` | — | — | ✓ | — | — | ✓ |
| `CLOUDFLARE_ACCOUNT_ID` | — | — | ✓ | — | — | ✓ |
| `NEON_API_KEY` | — | — | ✓ | — | — | ✓ |
| `NEON_REGION_ID` | — | — | ✓ | — | — | ✓ |
| `VIBEEASY_CLOUD_TEST_PLATFORM_URL` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_DATABASE_URL` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_GITHUB_APP_ID` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION` | — | — | — | ✓ | — | — |
| `VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8` | — | — | — | ✓ | — | — |

`dev_ops` / `prd_ops` inherit their root config values because they are branch configs; do not manually duplicate the inherited values.

---

# Manual setup checklist

1. Create Doppler project `vibeeasy-platform`.
2. Configure environments:
   - Development / `dev`
   - Test / `test`
   - Production / `prd`
3. Leave the fourth Developer-plan environment unused for future staging.
4. Confirm/enable your `dev_personal` personal config.
5. Create branch config `dev_ops` under Development.
6. Create branch config `prd_ops` under Production.
7. Add the `dev` root values from the table above.
8. Add your `dev_personal` overrides and local DB connection values.
9. Add `dev_ops` provider credentials/coordinates.
10. Add the `test` E2E values.
11. Do not populate production until you intentionally bootstrap production; when you do, use independent production secrets.
12. Do not create any `TF_VAR_*`, `VIBEEASY_RELEASE`, `VIBEEASY_HYPERDRIVE_ID`, or `DOPPLER_TOKEN` keys.
13. Do not delete the old ignored `.dev.vars` / `.env.cloud` files until Task 43 has cut the repository scripts over and the corresponding Doppler-backed commands are proven.

After Task 43 is implemented, the normal operational entry points become `pnpm secrets:*`, `pnpm dev:api`, `pnpm infra:*`, `pnpm platform:deploy:*`, and `pnpm test:cloud`; developers/agents should not need to manipulate these Doppler keys directly during routine work.
