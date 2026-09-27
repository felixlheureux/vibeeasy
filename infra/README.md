# VibeEasy platform foundation

OpenTofu provisions the long-lived platform foundation only. Customer and app resources are created by the control plane through provider APIs. Worker source code is deployed by Wrangler/CI.

## Layout

- `modules/neon-postgres`: one control-plane Neon project.
- `modules/cloudflare-platform`: Hyperdrive, dispatch namespace, and a dedicated Sandbox backup R2 bucket with eight-day object lifecycle cleanup.
- `environments/{development,production}`: independent roots and state.

## Before applying

1. Bootstrap the private `vibeeasy-opentofu-state` R2 bucket once. The bucket cannot be managed by the stack whose state it stores. Creating it with Wrangler requires an account API token with R2 bucket write permission:

   ```sh
   CLOUDFLARE_ACCOUNT_ID=672764fb301314616907f08c99358164 \
     CLOUDFLARE_API_TOKEN='<account-token>' \
     corepack pnpm exec wrangler r2 bucket create vibeeasy-opentofu-state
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

The backup bucket is named `workspace-backups-dev` or `workspace-backups-prd`. Create R2 API credentials with Object Read & Write restricted to this bucket and store them as `R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID` and `R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY` in the matching Doppler `dev` or `prd` config. Deployment projects these to the Sandbox SDK's required `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` Worker secret names. These are separate from the OpenTofu state bucket credentials. Existing matching buckets must be imported into the environment state before applying.

## Remote state contract

All environment roots use Cloudflare R2 through OpenTofu's S3 backend. The non-secret backend configuration is committed in each environment's `backend.tf`:

| Environment | R2 object key |
| --- | --- |
| development | `development/terraform.tfstate` |
| production | `production/terraform.tfstate` |

OpenTofu also writes a sibling `.tflock` object while an operation holds the native S3 lock. R2 supports the conditional object writes needed by this lock. Do not configure an R2 retention lock on the active state or `.tflock` objects because OpenTofu must overwrite and delete them.

State contains sensitive database credentials. Keep the bucket private, keep S3 credentials out of the repository and command-line backend arguments, and never grant application Workers access to this bucket.

For local syntax/schema checks without a backend, run `tofu init -backend=false` and `tofu validate` in an environment root. This does not provision cloud resources.

CI runs `tofu fmt -check -recursive infra`, then initializes each environment root with `-backend=false -input=false -lockfile=readonly` and runs `tofu validate`. These checks download pinned providers but need no Cloudflare or Neon credentials and never plan or apply resources.

The committed backend configuration does not create the bucket or credentials. The R2 bucket and its bucket-scoped S3 credentials are explicit bootstrap prerequisites because OpenTofu state contains sensitive connection details.
