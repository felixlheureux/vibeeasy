# Platform infrastructure ownership

OpenTofu owns **long-lived VibeEasy platform infrastructure**. Runtime product code owns dynamic Project/application resources through provider APIs/SDKs where required.

For domain terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative.

## Long-lived OpenTofu ownership

OpenTofu owns resources such as:

```text
control-plane Neon PostgreSQL project
Cloudflare Hyperdrive connection
Workers for Platforms dispatch namespace
preview wildcard and base DNS records (*.sandbox.<domain>, sandbox.<domain>)
preview Workers routes (*.sandbox.<domain>/*, sandbox.<domain>/*)
preview certificate packs (ACM 2nd-level wildcard coverage)
long-lived environment DNS/R2/platform resources when explicitly added
```

OpenTofu owns a dedicated `workspace-backups-dev` or `workspace-backups-prd` R2 bucket and its lifecycle rule. Sandbox backup archives and metadata live under `backups/`; they expire by Sandbox TTL after seven days and R2 deletes objects after eight days. These backups accelerate workspace recovery; GitHub remains durable Project source truth. The Platform Worker alone receives the bucket binding and bucket-scoped object read/write credentials.

### Preview wildcard routing infrastructure (Task 69)

Stable per-project preview origins (`project-<payload>.sandbox.<domain>`) require long-lived wildcard routing at Cloudflare's edge:

- **Authoritative owner**: OpenTofu is the single declarative owner for preview DNS records and Workers Routes. Wrangler configurations do not declare routes.
- **DNS records**: Proxied `A` records for `*.sandbox` and `sandbox` point to `192.0.2.0` (RFC 5737 TEST-NET-1 dummy origin). Cloudflare edge proxies the traffic and intercepts requests via Workers Routes before any origin connection is attempted.
- **Route precedence & scope**: Route pattern `*.sandbox.<domain>/*` matches only subhosts of `sandbox.<domain>`. It does not match `api.<domain>`, `auth.<domain>`, or apex `<domain>`, preventing accidental capture of control-plane or production traffic.
- **TLS certificate coverage**: Because preview origins are 2nd-level wildcards (`*.sandbox.<domain>`), Cloudflare's 1st-level Universal SSL (`*.domain`) does not cover them. OpenTofu provisions an Advanced Certificate Manager pack (`cloudflare_certificate_pack` covering the apex domain, `*.sandbox.<domain>`, and `sandbox.<domain>`) or activates Total TLS (`cloudflare_total_tls`).

Worker code and Workflow implementations deploy through pnpm/Wrangler/CI. OpenTofu provisions their long-lived dependencies; runtime product code must never invoke `tofu apply` to create a Project.

## Runtime/provider ownership

Dynamic resources are created/reconciled through narrow provider APIs/SDKs, including as applicable:

```text
Project managed GitHub repository
Project Sandbox/development runtime
Project-owned production D1
Project development snapshot objects
immutable deployment-specific Workers-for-Platforms candidates
other future Project/customer runtime resources
```

Use **Project** for ownership/identity of these resources. Use **application/User Worker** when referring to executable deployed software.

Provider names follow [`resource-naming.md`](resource-naming.md). Names are not ownership proof; PostgreSQL ownership + stable provider identity remain authoritative.

## Deployable Worker applications

Current deployable application directories include:

- `apps/auth` — Better Auth identity/session/OAuth authorization server, connected to PostgreSQL through Hyperdrive.
- `apps/platform` — platform resource server/control plane: Projects, REST/MCP, GitHub App, headless IDE, Sandbox/provider adapters, deployments.
- `apps/preview` — development preview ingress/routing application.
- `apps/dispatch` — production hostname router to Workers-for-Platforms User Workers.

The monorepo directory name `apps/` is legitimate application terminology: these are executable/deployable software applications, not VibeEasy Project resources.

## State and credentials

The environment roots live under [`infra/`](../infra/README.md). Provider versions are pinned.

The Neon provider is community-maintained; review current provider behavior/changelog before upgrading.

Hyperdrive origin credentials, Neon credentials, and other provider secrets can enter OpenTofu state even when values are marked sensitive. Every environment uses the private `vibeeasy-opentofu-state` R2 bucket through the S3 backend with a distinct state key and native lock file.

The state bucket is a bootstrap dependency. Its R2/S3 credentials are shell/CI secrets, not source-controlled values.

Never commit:

```text
OpenTofu state
plan files
provider credentials
backend credentials
secret tfvars
```

## Existing-resource safety

Before applying a stack to an environment with pre-existing provider resources, reconcile/import the exact resource identity into the matching state rather than creating a duplicate or assuming a matching name proves ownership.

Do not rename/delete a live provider resource merely because a naming document changed. Use stable provider identity and an explicit migration/adoption plan.

## Validation

CI/local infrastructure validation may run formatting and backend-free initialization/validation with committed provider lockfiles.

Validation must not provision resources and does not prove remote provider behavior.
