# Doppler bootstrap guide

This guide defines the **Doppler secrets setup for VibeEasy Platform** under the centralized configuration architecture implemented in Task 43.

## Configuration architecture summary

VibeEasy uses a single, checked configuration boundary:
- **Secrets and operator credentials** live in Doppler (`platform` project).
- **Public hostnames** are committed in `packages/config/src/environments.ts`; provider IDs are held in the relevant Doppler config and projected through `@vibeeasy/config`.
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

Development deployment and infrastructure use the `dev_ops` config. Cloud acceptance uses `test`; local application secrets use `dev` or `dev_personal`. Production deployment uses `prd_ops`.

```text
Development   slug: dev
  └── dev_ops         # deployment/infrastructure credentials and provider coordinates
  └── dev_personal    # Doppler personal config; local developer secret overrides
Test          slug: test   # Test-only credentials for cloud acceptance
Production    slug: prd    # Production secrets and operator credentials
  └── prd_ops         # production deployment/infrastructure credentials
```

### Doppler key naming rules

Doppler keys must use:

```text
UPPER_SNAKE_CASE
```

1. Use canonical uppercase names (e.g. `BETTER_AUTH_SECRET`, `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`).
2. Do **not** prefix keys with `DEV_` or `PRD_`; the Doppler config scope identifies the environment.
3. Keep canonical URLs and hostnames in `packages/config/src/environments.ts`. Store provider IDs (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, `NEON_REGION_ID`) in the selected Doppler config. Infrastructure and deployment scripts validate them before use.
4. Do **not** create `TF_VAR_*` keys in Doppler; `scripts/infra.ts` automatically projects coordinates into `TF_VAR_*` for OpenTofu subprocesses.
5. Preserve canonical VibeEasy secret names unchanged from Doppler through Wrangler/Worker secrets. Provider-specific aliases belong only inside the narrow provider adapter.

---

# 1. Development config: `dev`

| Key | Secret? | Destination | Description |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | Auth Worker | High-entropy auth session/token signing secret. |
| `SANDBOX_ACCESS_SECRET` | yes | Platform Worker | High-entropy secret for signing Sandbox preview tokens. |
| `PRODUCTION_WFP_API_TOKEN` | yes | Platform Worker | Optional account-scoped Workers Scripts Write token for immutable candidate publication; requires an existing OpenTofu dispatch namespace. |
| `PRODUCTION_D1_API_TOKEN` | yes | Platform Worker | Optional dedicated account-scoped D1 Write token; required by deployment database provisioning, unused by development workspace operations. |
| `CLOUDFLARE_API_TOKEN` | yes | Deploy / Infra | Least-privilege token for Cloudflare deployment & infrastructure. |
| `NEON_API_KEY` | yes | Infra | Neon management API key for provisioning. |
| `DATABASE_URL` | yes | Local tooling | Direct PostgreSQL URL for Drizzle migrations / local Hyperdrive proxy. |

Generated App authentication also requires `VIBEEASY_APP_AUTH_ROOT_SECRET`
in the deployed environment's operator config (`dev_ops` / `prd_ops`). This is a
high-entropy Platform-only secret, optional only where App auth is unused. The
canonical secret loader validates at least 32 UTF-8 bytes and projects it only
to Platform. Keep it out of Auth, dashboard, Dispatch, cloud-test configuration,
MCP and infrastructure. Provision it before App acceptance; preserve its exact
value across releases. Replacing it invalidates generated App sessions and
account-signing identity; beta has no rotation protocol. Local development may
use a separate root in `dev` / `dev_personal`. Never print or commit the root or
its derived keys.

Development deployment currently assigns `PRODUCTION_D1_API_TOKEN` and
`PRODUCTION_WFP_API_TOKEN` in `dev_ops` through same-config Doppler references to
`CLOUDFLARE_API_TOKEN`. The secret projection retains both canonical runtime names;
there is no runtime fallback or production-config change.

<!-- TODO: Replace these development references with account-scoped D1 Write and
Workers Scripts Write credentials before narrowing the general deployment token. -->

---

# 2. Local personal config: `dev_personal`

Doppler personal config inheriting from `dev`. Use for local developer overrides:
- `DATABASE_URL`: local PostgreSQL URL (e.g. `postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres`).
- `BETTER_AUTH_SECRET`: optional separate local secret.
- `SANDBOX_ACCESS_SECRET`: optional separate local secret.

---

# 3. Test config: `test`

The Test environment is **only for real-cloud acceptance**. Public URLs use canonical development values from `packages/config/src/environments.ts`; provider IDs come from test-scoped Doppler keys.

| Key | Secret? | Description |
| --- | --- | --- |
| `VIBEEASY_CLOUD_TEST_DATABASE_URL` | yes | Direct PostgreSQL URL for temporary cloud fixture setup/cleanup. |
| `VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN` | yes | Test-account API token for Container inspection, temporary cleanup-Worker deploy/delete and disposable D1 contract fixtures (D1 Write). |
| `VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID` | yes | Cloudflare Container application UUID. |

---

# 4. Production config: `prd`

| Key | Secret? | Destination | Description |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | Auth Worker | Production Better Auth signing secret. |
| `SANDBOX_ACCESS_SECRET` | yes | Platform Worker | Production Sandbox preview token signing secret. |
| `PRODUCTION_WFP_API_TOKEN` | yes | Platform Worker | Dedicated account-scoped Workers Scripts Write token for inactive candidate publication; configure before enabling releases. |
| `PRODUCTION_D1_API_TOKEN` | yes | Platform Worker | Dedicated account-scoped D1 Write token for production database provisioning; configure before enabling releases. |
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
