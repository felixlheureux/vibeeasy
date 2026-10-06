# VibeEasy platform foundation

OpenTofu provisions the long-lived platform foundation only. Customer and app resources are created by the control plane through provider APIs. Worker source code is deployed by Wrangler/CI.

## Layout

- `modules/neon-postgres`: one control-plane Neon project.
- `modules/cloudflare-platform`: Hyperdrive, Auth-only OAuth KV, private development-DB snapshot R2 bucket, dispatch namespace, and dedicated Working/Live routing infrastructure.

Development Working previews use `prj-<payload>.preview.vibeeasy.dev`; Live applications use `prj-<payload>.apps.vibeeasy.dev`. OpenTofu owns separate proxied AAAA wildcards pointing to `100::`: preview routes to `sandbox-dev`, apps routes directly to `vibeeasy-dispatch`. One ACM pack covers the apex and both deep wildcards. Exact Auth/API/dashboard Custom Domains remain separate. No broad first-level wildcard, reserved exclusions, legacy production alias or preview-to-Dispatch forwarding remains.

Provision TLS before changing traffic:

```bash
corepack pnpm infra:plan development -target='module.cloudflare_platform.cloudflare_certificate_pack.application_namespaces[0]' -out=/private/tmp/application-certificate.tfplan
corepack pnpm infra:apply development /private/tmp/application-certificate.tfplan
# Inspect the exact pack with the Cloudflare API until status is active.
corepack pnpm infra:plan development -out=/private/tmp/preview-routing.tfplan
corepack pnpm infra:apply development /private/tmp/preview-routing.tfplan
corepack pnpm infra:plan development
```

Inspect ACM quota/entitlement and existing packs before creating; after an unknown response inspect provider and state rather than repeat creation. Certificate pending/validation is not readiness. DNS/route preconditions require active status. Never commit plan/state files. For rotation with pinned provider 5.23.0 (which has no wait_for_active_status), add a separately addressed replacement pack, apply only its reviewed create plan, then inspect exact status until Active. Apply DNS/routes and prove both namespaces with real TLS before removing the superseded resource and applying its reviewed deletion plan. Never mutate hosts on the existing pack and assume create_before_destroy waits for issuance. No Total TLS or per-Project certificate/DNS records are used.

- `environments/{development,production}`: independent roots and state.

## Before applying

1. Bootstrap the private `vibeeasy-opentofu-state` R2 bucket once. The bucket cannot be managed by the stack whose state it stores. Creating it with Wrangler requires an account API token with R2 bucket write permission:

   ```sh
   doppler run -p platform -c dev_ops -- corepack pnpm exec wrangler r2 bucket create vibeeasy-opentofu-state
   ```

2. In the Cloudflare dashboard, create R2 S3 credentials with **Object Read & Write** access scoped only to `vibeeasy-opentofu-state`. Export them through the shell or CI secret store; the ordinary Cloudflare API token is not an S3 access key:

   ```sh
   export AWS_ACCESS_KEY_ID='<r2-access-key-id>'
   export AWS_SECRET_ACCESS_KEY='<r2-secret-access-key>'
   ```

3. Provide the Neon API key as `NEON_API_KEY` and the Cloudflare provider token as `CLOUDFLARE_API_TOKEN`. For local use, copy [`.env.tofu.example`](../.env.tofu.example) to the git-ignored `.env.tofu`, populate it, then export its values before invoking OpenTofu:

   ```sh
   set -a
   source .env.tofu
   set +a
   ```

   In CI, use the CI secret store instead. Do not put secrets in `.tf`, `.tfvars`, CLI arguments, or committed backend config files.
4. Set `cloudflare_account_id` and `neon_region_id` for the selected environment. Inspect existing resources and import them first if they already exist.
5. From the selected environment root, run `tofu init -reconfigure`, `tofu plan`, review the plan, and only then `tofu apply`. If state already exists locally, use `tofu init -migrate-state` instead and verify the migration before deleting any local state.
6. Feed the resulting Hyperdrive ID into the control-plane Wrangler configuration and deploy Worker code separately.

The Auth-only `oauth-dev` / `oauth-prd` KV namespace is protected against destruction and exported as `oauth_kv_id`. The deploy launcher resolves this output into `VIBEEASY_OAUTH_KV_ID` only for Auth's generated `OAUTH_KV` binding; Platform and Dispatch receive no KV coordinate or binding. Provision dependencies before Worker deployment. Public OAuth routing remains Better Auth until the sequenced cutover.

The former workspace backup bucket and lifecycle rule are no longer declared. Existing buckets in OpenTofu state require a reviewed plan before any apply because removal would delete provider resources. The private `snapshots-dev` bucket is bound only to the Platform Worker for development-D1 snapshots and the DirectoryBackup source foundation, with separate typed bindings and object prefixes. Its enabled default multipart abort rule covers all prefixes after seven days. The separate R2 bucket used for OpenTofu state remains required.

## Remote state contract

All environment roots use Cloudflare R2 through OpenTofu's S3 backend. The development R2 endpoint is derived from the Doppler account ID as `AWS_ENDPOINT_URL_S3` by the sanitized infrastructure child environment. The production backend remains on its existing state account. Each root commits the bucket/key configuration in `backend.tf`:

| Environment | R2 object key |
| --- | --- |
| development | `development/terraform.tfstate` |
| production | `production/terraform.tfstate` |

OpenTofu also writes a sibling `.tflock` object while an operation holds the native S3 lock. R2 supports the conditional object writes needed by this lock. Do not configure an R2 retention lock on the active state or `.tflock` objects because OpenTofu must overwrite and delete them.

State contains sensitive database credentials. Keep the bucket private, keep S3 credentials out of the repository and command-line backend arguments, and never grant application Workers access to this bucket.

For local syntax/schema checks without a backend, run `tofu init -backend=false` and `tofu validate` in an environment root. This does not provision cloud resources.

CI runs `tofu fmt -check -recursive infra`, then initializes each environment root with `-backend=false -input=false -lockfile=readonly` and runs `tofu validate`. These checks download pinned providers but need no Cloudflare or Neon credentials and never plan or apply resources.

The committed backend configuration does not create the bucket or credentials. The R2 bucket and its bucket-scoped S3 credentials are explicit bootstrap prerequisites because OpenTofu state contains sensitive connection details.

The dedicated production-routing KV namespace (`production-routes-dev`/`production-routes-prd`) is OpenTofu-owned with destruction protection and exported as `production_route_kv_id`. Platform and Dispatch bind the same namespace. PostgreSQL owns business activation truth; KV is an eventual serving projection. Snapshot/source/build and state R2 buckets are separate. Task 255 authorizes only the development dedicated routing-R2 retirement and KV replacement.
