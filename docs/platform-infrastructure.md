# Platform infrastructure ownership

OpenTofu owns **long-lived VibeEasy platform infrastructure**. Runtime product code owns dynamic Project/application resources through provider APIs/SDKs where required.

For domain terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative.

## Long-lived OpenTofu ownership

OpenTofu owns resources such as:

```text
control-plane Neon PostgreSQL project
Cloudflare Hyperdrive connection
Auth-only OAuth KV namespace (`oauth-dev` / `oauth-prd`)
Workers for Platforms dispatch namespace
development Auth, API, dashboard, and preview-base Worker Custom Domains
development preview wildcard DNS and Worker route (*.vibeeasy.dev)
long-lived environment DNS/R2/platform resources when explicitly added
```

The development root enables the shared module's dispatch namespace explicitly,
matching the production root. Both roots export its exact name for Platform and
Dispatch configuration; application deployment requires that infrastructure to
exist before either Worker is published.

DirectoryBackup/R2 objects and PostgreSQL checkpoint metadata own durable Project source. OpenTofu provisions the private `snapshots-dev`/`snapshots-prd` bucket, bound to the Platform Worker as `DEVELOPMENT_DB_SNAPSHOTS` and `DEVELOPMENT_SOURCE_BACKUPS`. The latter stores immutable Project source backups under `development-source/v1/`. DirectoryBackupGateway grants the container access only to the active backup object, without R2 credentials. Incomplete multipart uploads use the bucket's enabled seven-day abort lifecycle; infrastructure owns changes to this policy. Completed-backup retention is not yet implemented. The R2 bucket used for OpenTofu state is separate and remains a required bootstrap dependency.

### Development ingress and preview wildcard routing

Stable Project preview origins (`p-<payload>.vibeeasy.dev`) and deployed-application origins (`prj_<payload>.vibeeasy.dev`) share first-level wildcard routing at Cloudflare's edge:

- **Authoritative owner**: The development OpenTofu root owns four exact Worker Custom Domains (`auth-dev.vibeeasy.dev`, `api-dev.vibeeasy.dev`, `dash.vibeeasy.dev`, and the `vibeeasy.dev` preview base), wildcard DNS, the wildcard Worker route, and reserved-host exclusions. Wrangler does not declare routes.
- **DNS**: Custom Domains own their exact DNS and certificates. The proxied `*.vibeeasy.dev` A record points to `192.0.2.0` as a dummy origin for the wildcard Worker route.
- **Route scope**: `*.vibeeasy.dev/*` maps to `sandbox-dev` (`apps/preview`). Its canonical production-host branch invokes Dispatch directly; other requests retain Platform's preview authorization/routing. Exact no-script routes keep auth, API, dashboard, the preview apex, and reserved service names outside wildcard routing. Cloudflare route patterns cannot match an infix hostname wildcard such as `prj_*`.
- **TLS**: Universal SSL covers both first-level host families. No deeper wildcard certificate pack or Total TLS resource is required. Exact Worker Custom Domains have provider-managed certificates.

The apex is dedicated to the Sandbox preview base for this closed-beta development environment. Hosting a separate website there requires a later domain/routing decision.

Worker code and Workflow implementations deploy through pnpm/Wrangler/CI. OpenTofu provisions their long-lived dependencies; runtime product code must never invoke `tofu apply` to create a Project.

## Runtime/provider ownership

Dynamic resources are created/reconciled through narrow provider APIs/SDKs, including as applicable:

```text
Project source backup objects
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

- `apps/auth` — Better Auth human identity/session connected to PostgreSQL through Hyperdrive, plus Cloudflare MCP OAuth authorization server using Auth-only OAUTH_KV.
- `apps/platform` — platform resource server/control plane: Projects, REST/MCP, headless IDE, Sandbox/provider adapters, deployments.
- `apps/control-panel` — human SPA and same-origin session adapter. `dash.vibeeasy.dev` currently binds to development Platform through a service binding; its public origin stays fixed at production cutover.
- `apps/preview` — shared first-level development ingress; canonical production hosts call Dispatch without contacting the control plane, and preview hosts call Platform.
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

## Native Project Sandbox migration ownership

Wrangler owns the native Containers application, image build and `PROJECT_SANDBOX` binding to the new SQLite `ProjectSandbox` class. Its environment-specific application uses `durable_object` scheduling. Native scheduling cannot be applied in place to an existing application: class, namespace and application are new. Applied v1–v4 migration tags remain unchanged; v5 adds only ProjectSandbox, preserving ProjectCoordinator and BrowserQuotaLedger.

OpenTofu continues to own long-lived shared infrastructure. Task 193 owns isolated account verification, development cutover and disposition of the old namespace/application after an explicit retained-data inventory. A passing local native fixture does not prove account support. The intermediate Tasks 189–192 migration must not be deployed.

## Production serving-plane route storage

OpenTofu owns the dedicated `production-routes-dev`/`production-routes-prd` Workers KV namespace with `prevent_destroy` and exports `production_route_kv_id`. Platform and Dispatch bind that exact ID as `PRODUCTION_ROUTES`. Deployment code writes strict Project route JSON through durable single-writer admission; infrastructure never selects candidates. Dispatch uses KV plus WfP only. KV propagation is eventual; no routing R2, second cache or control-plane request dependency exists. Apply the schema migration and reviewed infrastructure replacement before publishing both Workers. Development Task 255 explicitly authorizes retiring only the dedicated routing bucket; snapshot/state buckets remain separate.
