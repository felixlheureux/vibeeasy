# VibeEasy platform foundation

OpenTofu provisions the long-lived platform foundation only. Customer and app resources are created by the control plane through provider APIs. Worker source code is deployed by Wrangler/CI.

## Layout

- `modules/neon-postgres`: one control-plane Neon project.
- `modules/cloudflare-platform`: one Hyperdrive config and one dispatch namespace.
- `environments/{development,staging,production}`: independent roots and state.

## Before applying

1. Provision an encrypted remote state backend. Configure each root separately with a distinct state key. Do not use local state for these resources: Neon credentials and the Hyperdrive origin password can be present in state.
2. Provide Cloudflare and Neon provider credentials through their supported environment variables or a secure CI secret store. Do not put secrets in `.tf`, `.tfvars`, CLI arguments, or backend config files committed to Git.
3. Set `cloudflare_account_id` and `neon_region_id` for the selected environment. Inspect existing resources and import them first if they already exist.
4. Run `tofu init -backend-config=<secure-backend-config>`, `tofu plan`, review the plan, and only then `tofu apply`.
5. Feed the resulting Hyperdrive ID into the control-plane Wrangler configuration and deploy Worker code separately.

For local syntax/schema checks without a backend, run `tofu init -backend=false` and `tofu validate` in an environment root. This does not provision cloud resources.

CI runs `tofu fmt -check -recursive infra`, then initializes each environment root with `-backend=false -input=false -lockfile=readonly` and runs `tofu validate`. These checks download pinned providers but need no Cloudflare or Neon credentials and never plan or apply resources.

No remote backend configuration or cloud resources are created by this repository alone. The state backend is an explicit prerequisite because OpenTofu state contains sensitive connection details.
