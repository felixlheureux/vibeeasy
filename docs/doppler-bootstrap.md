# Doppler bootstrap guide

This guide defines the **Doppler secrets setup for VibeEasy Platform** under the centralized configuration architecture implemented in Task 43.

## Configuration architecture summary

VibeEasy uses a single, checked configuration boundary:
- **Secrets and operator credentials** live in Doppler (`platform` project).
- **Safe environment-specific coordinates and configuration** are committed as code in `packages/config/src/environments.ts`.
- **Derived values** (like release commit SHA, Hyperdrive ID from OpenTofu, OAuth URLs) are derived at runtime/deployment and never stored as copies in Doppler.
- **Child process projections** are strictly allowlisted by `packages/config/src/load-node.ts`; secrets are never blindly forwarded.

Verify your setup with:
```bash
corepack pnpm config:doctor --offline
corepack pnpm config:scan
```

---

## Doppler project

Use one Doppler project:

```text
platform
```

## Environments and configs

The Doppler topology is streamlined to 4 configs representing real trust/access boundaries:

```text
Development   slug: dev
  └── dev_personal    # Doppler personal config; local developer secret overrides
Test          slug: test   # Test-only credentials for cloud acceptance
Production    slug: prd    # Production secrets and operator credentials
```

### Doppler key naming rules

Doppler keys must use:

```text
UPPER_SNAKE_CASE
```

1. Use canonical uppercase names (e.g. `BETTER_AUTH_SECRET`, `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`).
2. Do **not** prefix keys with `DEV_` or `PRD_`; the Doppler config scope identifies the environment.
3. Do **not** store non-secret coordinates (e.g. `BETTER_AUTH_URL`, `GITHUB_APP_ID`, `SANDBOX_HOSTNAME`, `CLOUDFLARE_ACCOUNT_ID`, `NEON_REGION_ID`) in Doppler; these belong in `packages/config/src/environments.ts`.
4. Do **not** create `TF_VAR_*` keys in Doppler; `scripts/infra.ts` automatically projects coordinates into `TF_VAR_*` for OpenTofu subprocesses.
5. Preserve canonical VibeEasy secret names unchanged from Doppler through Wrangler/Worker secrets. Provider-specific aliases belong only inside the narrow provider adapter.

---

# 1. Development config: `dev`

| Key | Secret? | Destination | Description |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | Auth Worker | High-entropy auth session/token signing secret. |
| `GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | Platform Worker | Multiline PKCS#8 private key for the development GitHub App. |
| `SANDBOX_ACCESS_SECRET` | yes | Platform Worker | High-entropy secret for signing Sandbox preview tokens. |
| `TEMPLATE_PUBLISH_TOKEN` | yes | Platform Worker and operator command | Unique secret of at least 32 characters for explicit template publication. |
| `R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID` / `R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY` | yes | Platform Worker | Bucket-scoped Sandbox backup credentials. These names are preserved unchanged as Worker secrets; the Cloudflare Sandbox adapter translates them in-memory to the provider-specific `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` names required by the SDK. |
| `CLOUDFLARE_API_TOKEN` | yes | Deploy / Infra | Least-privilege token for Cloudflare deployment & infrastructure. |
| `NEON_API_KEY` | yes | Infra | Neon management API key for provisioning. |
| `DATABASE_URL` | yes | Local tooling | Direct PostgreSQL URL for Drizzle migrations / local Hyperdrive proxy. |

---

# 2. Local personal config: `dev_personal`

Doppler personal config inheriting from `dev`. Use for local developer overrides:
- `DATABASE_URL`: local PostgreSQL URL (e.g. `postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev`).
- `BETTER_AUTH_SECRET`: optional separate local secret.
- `SANDBOX_ACCESS_SECRET`: optional separate local secret.

---

# 3. Test config: `test`

The Test environment is **only for real-cloud acceptance**. Public URLs and IDs default to canonical development values from `packages/config/src/environments.ts`. Only test-specific credentials live here:

| Key | Secret? | Description |
| --- | --- | --- |
| `VIBEEASY_CLOUD_TEST_DATABASE_URL` | yes | Direct PostgreSQL URL for temporary cloud fixture setup/cleanup. |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN` | yes | Isolated-account API token for Container inspection and temporary cleanup-Worker deploy/delete. |
| `VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID` | yes | Cloudflare Container application UUID. |
| `VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | PKCS#8 private key for repository assertions/cleanup. |

---

# 4. Production config: `prd`

| Key | Secret? | Destination | Description |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | Auth Worker | Production Better Auth signing secret. |
| `GITHUB_APP_PRIVATE_KEY_PKCS8` | yes | Platform Worker | Production GitHub App PKCS#8 private key. |
| `SANDBOX_ACCESS_SECRET` | yes | Platform Worker | Production Sandbox preview token signing secret. |
| `TEMPLATE_PUBLISH_TOKEN` | yes | Platform Worker and operator command | Unique production template publication secret of at least 32 characters. |
| `R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID` / `R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY` | yes | Platform Worker | Production bucket-scoped Sandbox backup credentials. These names are preserved unchanged as Worker secrets; the Cloudflare Sandbox adapter translates them in-memory to the provider-specific SDK aliases. |
| `CLOUDFLARE_API_TOKEN` | yes | Deploy / Infra | Production Cloudflare deployment/infra token. |
| `NEON_API_KEY` | yes | Infra | Production Neon management API key for provisioning. |

---

# Commands

```bash
# Validate configuration and contract alignment
corepack pnpm config:doctor --offline
corepack pnpm config:scan

# Run cloud acceptance with Doppler test config
corepack pnpm test:cloud

# Deploy with automatic secret projection and allowlisted environments
corepack pnpm deploy:development
corepack pnpm deploy:production

# Infrastructure commands with sanitized child environments
corepack pnpm infra:plan
corepack pnpm infra:apply
```
