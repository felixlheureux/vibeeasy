# Platform infrastructure ownership

OpenTofu owns long-lived VibeEasy infrastructure: the control-plane Neon project, its Cloudflare Hyperdrive connection, and the Workers for Platforms dispatch namespace. VibeEasy runtime operations use provider APIs and SDKs for app repositories, Sandboxes, User Workers, and future customer D1/R2/KV resources. Runtime code must never invoke `tofu apply`.

Worker code and Workflow implementations deploy through pnpm/Wrangler and CI. OpenTofu provisions only their long-lived dependencies. The deployed Worker applications include:
- `apps/auth`: Authentication and OAuth 2.0 authorization server (Better Auth, JWKS, sign-in, consent), connected to PostgreSQL via Hyperdrive.
- `apps/platform`: Platform resource server and headless IDE (Hono REST, MCP, Sandbox execution), connected to PostgreSQL via Hyperdrive, GitHub App, and Cloudflare Sandbox.
- `apps/dispatch`: Production hostname router to customer Workers for Platforms scripts.
- `apps/preview`: Development preview ingress router.

The initial modules and environment roots are under [`infra/`](../infra/README.md). Provider versions are pinned. The Neon provider is community-maintained, so review its changes before upgrading. The Hyperdrive origin password and Neon project credentials enter OpenTofu state even when variables and outputs are marked sensitive. Every environment uses the private `vibeeasy-opentofu-state` R2 bucket through OpenTofu's S3 backend, with a distinct state key and native lock file. The bucket is a one-time bootstrap dependency; its R2 S3 credentials are bucket-scoped secrets supplied through the shell or CI secret store. Never commit state, plans, variable values, or backend credentials.

The infrastructure stack has not been applied. Existing Neon or Cloudflare resources must be imported into the matching environment state before an apply to avoid duplicate long-lived resources.

CI checks OpenTofu formatting and validates each environment root after backend-free initialization with the committed provider lockfiles. It does not plan or apply infrastructure and needs no Cloudflare or Neon credentials.
