# Task 140 — Development Custom-Domain Ingress and Sandbox Preview Routing

**Priority:** P0

## Task-size gate

One dominant outcome:

> Move the complete deployed development/test public ingress off canonical `*.workers.dev` URLs and onto the owned `vibeeasy.dev` zone, while preserving separate auth, API, and per-Project Sandbox preview origins and proving the real HTTPS/OAuth/MCP/preview/HMR paths.

This task owns the **development/test public hostname cutover** for the existing deployed Workers plus the Sandbox preview wildcard.

It does **not** own workspace persistence, production domains, generated-app deployment routing, browser screenshot semantics, or a redesign of the auth/API services.

## Why this task exists

The current development environment still mixes provider-owned `workers.dev` hostnames with the intended owned zone:

```text
authUrl         = https://auth-dev.vibeeasy.workers.dev
platformUrl     = https://api-dev.vibeeasy.workers.dev
sandboxHostname = sandbox-dev.vibeeasy.workers.dev
appsDomain      = apps.vibeeasy.dev
```

That is incomplete for the closed-beta environment.

Development/test public services must use the owned `vibeeasy.dev` zone consistently:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
sandbox-dev.vibeeasy.dev
*.sandbox-dev.vibeeasy.dev
```

The Sandbox wildcard has an additional provider requirement: nested `*.workers.dev` preview hosts are not a supported public wildcard origin, and deeper preview hostnames require explicit TLS coverage.

Real cloud acceptance already proved the old preview shape can fail TLS:

```text
project-<payload>.sandbox-dev.vibeeasy.workers.dev
→ ERR_SSL_VERSION_OR_CIPHER_MISMATCH
```

This is an edge/routing problem, not a Git/Sandbox reconstruction problem.

## Cloudflare behavior to re-check before implementation

Use current official Cloudflare documentation and the pinned Cloudflare provider/Wrangler versions immediately before coding.

Authoritative references:

```text
https://developers.cloudflare.com/workers/configuration/routing/
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
https://developers.cloudflare.com/workers/configuration/routing/routes/
https://developers.cloudflare.com/sandbox/guides/preview-urls-custom-domain/
https://developers.cloudflare.com/sandbox/concepts/preview-urls/
https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/
https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/
```

Current documented model to verify:

```text
exact hostname where a Worker is the origin
→ Worker Custom Domain
→ Cloudflare owns the DNS record + exact-host certificate lifecycle

wildcard Sandbox preview hostname
→ wildcard proxied DNS + Worker route
→ explicit certificate coverage when hostname depth exceeds Universal SSL coverage
```

Do not model `auth-dev.vibeeasy.dev` or `api-dev.vibeeasy.dev` as fake-origin Worker routes when the Worker itself is the origin unless current Cloudflare/provider evidence requires it.

## Locked development hostname architecture

Canonical development/test public hostnames:

```text
auth-dev.vibeeasy.dev
  → Worker service: auth-dev

api-dev.vibeeasy.dev
  → Worker service: api-dev

sandbox-dev.vibeeasy.dev
  → Worker service: api-dev
  → exact Sandbox/preview gateway hostname

<project-host>.sandbox-dev.vibeeasy.dev
  → Worker service: api-dev
  → per-Project preview origin

apps.vibeeasy.dev
  → generated-app deployment domain
  → unchanged by this task
```

Canonical configuration after cutover:

```text
development.authUrl         = https://auth-dev.vibeeasy.dev
development.platformUrl     = https://api-dev.vibeeasy.dev
development.sandboxHostname = sandbox-dev.vibeeasy.dev

test.authUrl                = https://auth-dev.vibeeasy.dev
test.platformUrl            = https://api-dev.vibeeasy.dev
test.sandboxHostname        = sandbox-dev.vibeeasy.dev
```

Service names remain:

```text
authServiceName     = auth-dev
platformServiceName = api-dev
```

Do not rename Workers merely because their canonical public hostnames change.

Reserved production/future hostnames remain outside this task:

```text
auth.vibeeasy.com
api.vibeeasy.com
sandbox.vibeeasy.com
sandbox.vibeeasy.dev   # reserved; do not consume for development
```

## Why these are separate hosts

Do not collapse development ingress onto one hostname.

The architecture intentionally preserves distinct security/origin boundaries:

```text
auth-dev.vibeeasy.dev
→ Better Auth / OAuth issuer and auth pages

api-dev.vibeeasy.dev
→ REST/MCP/control-plane API

*.sandbox-dev.vibeeasy.dev
→ isolated per-Project browser/preview origins
```

This keeps OAuth issuer identity, API resource identity, cookies, CORS, CSP, preview token binding, and Project-origin isolation explicit.

## Provider ownership model

### Exact Worker-owned domains

Prefer Cloudflare Worker Custom Domains for:

```text
auth-dev.vibeeasy.dev    → auth-dev
api-dev.vibeeasy.dev     → api-dev
sandbox-dev.vibeeasy.dev → api-dev
```

With the current Cloudflare Terraform/OpenTofu provider this is expected to use the existing provider resource equivalent of:

```hcl
resource "cloudflare_workers_custom_domain" "auth_dev" {
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = "auth-dev.vibeeasy.dev"
  service    = "auth-dev"
}
```

and analogous resources for `api-dev` and `sandbox-dev`.

Re-check the pinned provider schema before implementation; do not copy this example blindly if the exact schema changed.

Do **not** separately create conflicting A/CNAME records for exact Custom Domain hosts when Cloudflare manages those records as part of the Custom Domain resource.

### Sandbox Project wildcard

Custom Domains do not provide wildcard Worker matching for arbitrary Project preview hostnames.

Keep the narrow wildcard infrastructure for:

```text
*.sandbox-dev.vibeeasy.dev
```

Expected resources:

```text
proxied wildcard DNS:
  *.sandbox-dev.vibeeasy.dev

Worker route:
  *.sandbox-dev.vibeeasy.dev/* → api-dev

TLS:
  Active certificate explicitly covering *.sandbox-dev.vibeeasy.dev
```

Because this wildcard is deeper than `*.vibeeasy.dev`, Universal SSL alone is not sufficient for the Project hostname family. Preserve the explicit Advanced Certificate Manager path unless current verified provider behavior supports an equally deterministic managed mechanism and the human intentionally changes the design.

The existing RFC 5737 placeholder origin IP may remain for the wildcard proxied DNS record if current Cloudflare guidance/provider behavior still supports it.

## Human/environment prerequisite

Before apply, verify:

```text
vibeeasy.dev zone status = Active
zone belongs to the same Cloudflare account as development auth-dev/api-dev
exact Zone ID is known
DNS authority/nameservers are active
Cloudflare token used by OpenTofu can manage the required Worker domains/DNS/routes/certificate resources
Advanced Certificate Manager is available if advanced_pack remains selected
```

**STOP AND ASK THE HUMAN** if zone/account ownership cannot be established or the required certificate entitlement is unavailable.

Do not guess Zone IDs, silently switch accounts, or manually move DNS authority.

## Configuration ownership

The public hostnames are environment coordinates and must have one canonical owner in `@vibeeasy/config`.

Update `packages/config/src/environments.ts` so development/test use:

```text
authUrl         = https://auth-dev.vibeeasy.dev
platformUrl     = https://api-dev.vibeeasy.dev
sandboxHostname = sandbox-dev.vibeeasy.dev
```

Derived coordinates must then naturally become:

```text
MCP resource     = https://api-dev.vibeeasy.dev/mcp
auth issuer      = https://auth-dev.vibeeasy.dev/api/auth
auth JWKS        = https://auth-dev.vibeeasy.dev/api/auth/jwks
```

Do not hard-code duplicate URLs in deploy scripts or tests.

The zone ID is a provider coordinate, not a secret. Give it typed/configured ownership and project it to OpenTofu through the existing sanitized infrastructure environment path.

At minimum the infrastructure config needs deterministic ownership of equivalents of:

```text
cloudflare zone ID
zone domain = vibeeasy.dev
auth development hostname = auth-dev.vibeeasy.dev
platform development hostname = api-dev.vibeeasy.dev
sandbox base hostname = sandbox-dev.vibeeasy.dev
preview wildcard routing enabled = true
```

Prefer deriving hostnames from canonical environment coordinates where safe rather than storing multiple inconsistent copies.

Do not allow arbitrary ambient `TF_VAR_*` passthrough.

## Wrangler/deployer ownership

Audit both generated deploy configs:

```text
apps/auth/scripts/wrangler-config.ts
apps/platform/scripts/wrangler-config.ts
scripts/deploy-platform.ts
```

The generated Worker configuration must receive the new canonical environment URLs through `@vibeeasy/config`.

Do not create a second source of truth by hard-coding the new domains in generated Wrangler JSON.

### workers.dev after cutover

The canonical development surface after this task is `vibeeasy.dev`, not `vibeeasy.workers.dev`.

After the custom-domain acceptance is green, disable `workers_dev` for `auth-dev` and `api-dev` **unless** a currently supported repository workflow has a documented reason to keep it.

If `workers_dev` remains enabled temporarily, it must be treated as non-canonical and no product/config/test URL may depend on it.

Do not declare the task complete while `ENVIRONMENTS.development` or `ENVIRONMENTS.test` still references `workers.dev`.

## Existing implementation to reuse

The repository already has the Sandbox wildcard building blocks in:

```text
infra/modules/cloudflare-platform
```

Current resources include:

```text
preview wildcard DNS
preview base DNS
preview wildcard Worker route
preview base Worker route
Advanced Certificate Manager certificate pack
optional Total TLS mode
```

Refactor this module narrowly rather than creating parallel infrastructure.

Preferred final shape, subject to pinned-provider verification:

```text
cloudflare_workers_custom_domain
  auth-dev.vibeeasy.dev    → auth-dev
  api-dev.vibeeasy.dev     → api-dev
  sandbox-dev.vibeeasy.dev → api-dev

cloudflare_dns_record
  *.sandbox-dev.vibeeasy.dev

cloudflare_workers_route
  *.sandbox-dev.vibeeasy.dev/* → api-dev

cloudflare_certificate_pack
  includes *.sandbox-dev.vibeeasy.dev
```

If converting `sandbox-dev.vibeeasy.dev` from the existing fake-origin base DNS+route to a Custom Domain, remove the superseded base DNS/route resources cleanly. Do not leave two owners for the same hostname.

## Scope

Expected to change:

```text
packages/config/src/environments.ts
packages/config/src/load-node.ts when infrastructure projection requires it
packages/config tests
infra/environments/development/main.tf
infra/environments/development/variables.tf
infra/modules/cloudflare-platform/main.tf
infra/modules/cloudflare-platform/variables.tf
infra/modules/cloudflare-platform/tests/**
apps/auth/scripts/wrangler-config.ts if workers_dev/canonical route generation needs adjustment
apps/platform/scripts/wrangler-config.ts if workers_dev/canonical route generation needs adjustment
relevant deploy/config tests
docs/configuration.md
docs/platform-infrastructure.md
docs/local-development.md
tests/cloud auth/API/preview acceptance
```

May change:

```text
apps/platform/src/ide/preview-token.ts
preview-host contract/helpers
OAuth/CORS origin allowlists or exact-host assertions
```

**only if** they currently encode the old provider-owned hostname.

Do not change:

```text
workspace Git hydration/checkpoint semantics
Task-135 persistence simplification
Sandbox backup/restore
Browser screenshot/session public APIs
production hostnames
generated-app deployment domain apps.vibeeasy.dev
service names auth-dev/api-dev
```

## Implementation playbook

### Milestone 1 — Canonical environment coordinates + deterministic contracts

1. Re-check Cloudflare Custom Domain, Worker route, Sandbox preview, TLS, provider, and Wrangler behavior.
2. Verify `vibeeasy.dev` zone/account ownership.
3. Change development/test environment coordinates to:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
sandbox-dev.vibeeasy.dev
```

4. Confirm all derived auth/MCP URLs now use those hosts.
5. Add/update typed infrastructure projection for zone/hostname coordinates.
6. Audit generated Wrangler/deployer behavior and remove canonical `workers.dev` dependence.
7. Add deterministic tests proving:
   - development/test auth URL = `https://auth-dev.vibeeasy.dev`;
   - development/test platform URL = `https://api-dev.vibeeasy.dev`;
   - development/test sandbox hostname = `sandbox-dev.vibeeasy.dev`;
   - derived MCP/issuer/JWKS URLs use those hosts;
   - `apps.vibeeasy.dev` is unchanged;
   - production coordinates are unchanged;
   - reserved `sandbox.vibeeasy.dev` is not selected;
   - arbitrary ambient `TF_VAR_*` values cannot override canonical coordinates.

Focused validation:

```bash
corepack pnpm config:scan
corepack pnpm check:architecture
```

### Milestone 2 — Apply exact Custom Domains + Sandbox wildcard

Update/reuse the Cloudflare module so the plan owns exactly the intended resources.

Expected development resources:

```text
Custom Domain auth-dev.vibeeasy.dev    → auth-dev
Custom Domain api-dev.vibeeasy.dev     → api-dev
Custom Domain sandbox-dev.vibeeasy.dev → api-dev

proxied wildcard DNS *.sandbox-dev.vibeeasy.dev
wildcard route *.sandbox-dev.vibeeasy.dev/* → api-dev
Active certificate coverage for *.sandbox-dev.vibeeasy.dev
```

Run:

```bash
corepack pnpm infra:plan development
```

Review before apply.

The plan must not unexpectedly replace unrelated Neon, Hyperdrive, dispatch namespace, production-domain, or generated-app resources.

Then:

```bash
corepack pnpm infra:apply development
```

Do not manually create dashboard-only resources to get around an incomplete OpenTofu plan.

Provider evidence required after apply:

```text
auth-dev custom domain active and mapped to auth-dev
api-dev custom domain active and mapped to api-dev
sandbox-dev exact domain active and mapped to api-dev
wildcard DNS proxied
wildcard Worker route present
wildcard certificate status Active
wildcard certificate covers *.sandbox-dev.vibeeasy.dev
```

### Milestone 3 — Deploy and prove the complete public ingress

Deploy canonical development Workers through the repository deployer.

At minimum deploy both services whose public origins changed:

```bash
corepack pnpm deploy:development
```

Use the current canonical equivalent if the deploy CLI changed.

Do not deploy only `api-dev` and then claim the auth-domain migration passed.

Required real-cloud proof:

#### Auth origin

```text
https://auth-dev.vibeeasy.dev
→ valid HTTPS
→ Better Auth/OAuth endpoints reachable
→ issuer/JWKS metadata uses auth-dev.vibeeasy.dev
→ no redirect back to auth-dev.vibeeasy.workers.dev
```

#### API/MCP origin

```text
https://api-dev.vibeeasy.dev
→ valid HTTPS
→ health/API path reachable
→ protected MCP resource resolves at https://api-dev.vibeeasy.dev/mcp
→ auth challenge/resource metadata references canonical auth/API origins
→ no redirect/dependency on api-dev.vibeeasy.workers.dev
```

#### Sandbox Project preview origin

```text
projects.create → workspace.ensure
→ preview hostname ends with .sandbox-dev.vibeeasy.dev
→ HTTPS handshake succeeds
→ signed bootstrap/token flow reaches the Project preview
→ cleaned browser URL remains on the same Project origin
→ `/`, Vite client/assets and SPA route work
→ HMR WebSocket uses the same Project origin
→ malformed/sibling hosts fail closed
```

Use existing cloud acceptance suites; do not replace product-level proof with only provider API inspection.

Expected focused preview suite:

```bash
corepack pnpm test:cloud tests/cloud/preview-hmr.cloud.test.ts
```

Also run the existing auth-boundary/MCP cloud acceptance that exercises real deployed auth/API origins.

After Task 140 passes, Task 74 may resume Browser Run acceptance against the final canonical Project origin.

## OAuth/auth-specific audit

Because the auth origin changes, explicitly inspect and test:

```text
Better Auth base URL
OAuth issuer URL
JWKS URL
protected-resource metadata
redirect URIs
CIMD/DCR metadata
cookie Domain/SameSite/Secure behavior
CORS exact-origin handling
any host allowlists
cloud-test bootstrap URLs
```

Do not loosen origin validation to make the new domain work.

Replace exact old hostname coordinates with the new canonical values at the owning config layer.

## TLS model

Exact Custom Domains:

```text
Cloudflare-managed exact-host DNS + certificate lifecycle
```

Project wildcard:

```text
*.sandbox-dev.vibeeasy.dev
```

requires explicit deeper-wildcard coverage.

Default/locked wildcard choice for this task:

```text
Advanced Certificate Manager advanced certificate pack
```

Reason:

```text
- repository already models it;
- explicit wildcard SAN ownership is deterministic;
- *.sandbox-dev.vibeeasy.dev is deeper than Universal SSL wildcard coverage;
- it avoids changing preview hostname architecture again.
```

Do not switch certificate modes silently.

## Bad fixes explicitly prohibited

Do not:

```text
- migrate only sandbox-dev while leaving canonical auth/API URLs on workers.dev;
- put auth and API behind sandbox-dev.vibeeasy.dev;
- collapse auth/API/preview onto one hostname;
- route all *.vibeeasy.dev traffic to api-dev;
- create per-Project DNS records/certificates;
- create per-Project Workers;
- use a shared Project preview hostname that removes origin isolation;
- keep development ENVIRONMENTS.authUrl/platformUrl on workers.dev after acceptance;
- hard-code new domains separately in Wrangler, tests, and source code;
- create exact Worker-origin hostnames as fake upstream routes when Custom Domains are supported;
- create both a Custom Domain and a conflicting separately managed DNS record for the same exact hostname;
- bypass signed preview token/cookie bootstrap;
- weaken OAuth redirect/origin validation;
- disable TLS verification;
- accept HTTP instead of HTTPS;
- manually create unmanaged dashboard resources while OpenTofu remains unaware;
- guess the Zone ID;
- consume sandbox.vibeeasy.dev for development;
- change apps.vibeeasy.dev in this task;
- change production domains in this task;
- count an OpenTofu apply as acceptance before certificates/domains are active.
```

## Failure classification

Classify before editing code:

```text
auth-dev/api-dev DNS or Custom Domain inactive
→ exact Worker Custom Domain/OpenTofu/provider ownership

sandbox wildcard does not resolve
→ wildcard DNS/OpenTofu ownership

preview TLS ERR_SSL_VERSION_OR_CIPHER_MISMATCH
→ deeper wildcard certificate coverage/status

404/host rejected after valid preview TLS
→ wildcard Worker route or canonical preview host parsing

OAuth redirect points to workers.dev
→ environment/derived auth URL drift

401/403 auth bootstrap loop
→ issuer/JWKS/cookie/redirect exact-origin configuration

MCP metadata points to workers.dev
→ platform/auth derived coordinate drift

HTTP/assets work but HMR fails
→ Worker WebSocket proxy / Vite HMR configuration

only Browser Run fails while public Chromium route works
→ Task 74 / Browser Run provider path
```

Do not cross these boundaries without evidence.

## Tests

Deterministic:

```bash
corepack pnpm config:scan
corepack pnpm check:architecture
corepack pnpm check
```

Infrastructure:

```bash
corepack pnpm infra:plan development
corepack pnpm infra:apply development
```

Deploy:

```bash
corepack pnpm deploy:development
```

Real cloud must include all three public boundaries:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
<project>.sandbox-dev.vibeeasy.dev
```

At minimum run:

```bash
corepack pnpm test:cloud tests/cloud/auth-boundary.cloud.test.ts
corepack pnpm test:cloud tests/cloud/preview-hmr.cloud.test.ts
```

Use the current canonical MCP/golden cloud suite as necessary to prove `api-dev.vibeeasy.dev/mcp` and OAuth metadata end-to-end.

## Acceptance criteria

- [ ] development/test `authUrl` is exactly `https://auth-dev.vibeeasy.dev`;
- [ ] development/test `platformUrl` is exactly `https://api-dev.vibeeasy.dev`;
- [ ] development/test `sandboxHostname` is exactly `sandbox-dev.vibeeasy.dev`;
- [ ] development/test derived MCP, auth issuer, and JWKS URLs use the owned `vibeeasy.dev` origins;
- [ ] `apps.vibeeasy.dev` is unchanged;
- [ ] production hostname configuration is unchanged;
- [ ] exact Worker Custom Domain ownership exists for `auth-dev`, `api-dev`, and `sandbox-dev`;
- [ ] OpenTofu owns the wildcard Sandbox DNS + Worker route;
- [ ] an Active certificate covers `*.sandbox-dev.vibeeasy.dev`;
- [ ] real auth HTTPS/OAuth metadata works on `auth-dev.vibeeasy.dev`;
- [ ] real API/MCP HTTPS works on `api-dev.vibeeasy.dev`;
- [ ] no canonical auth/API metadata redirects or points back to `workers.dev`;
- [ ] a real generated Project preview uses `.sandbox-dev.vibeeasy.dev` and completes TLS successfully;
- [ ] signed preview bootstrap/cookie flow remains fail-closed and origin-isolated;
- [ ] HTTP/assets/SPA/HMR acceptance passes on the custom Project domain;
- [ ] malformed/sibling preview hosts fail closed;
- [ ] no conflicting dual DNS/Custom-Domain ownership exists;
- [ ] no canonical product/config/test path depends on development `workers.dev` URLs;
- [ ] `corepack pnpm check` is green;
- [ ] no workspace-persistence code changes are introduced.

## Completion report

Report exactly:

```text
Cloudflare research revalidated:
Zone/account proof:
Canonical auth hostname:
Canonical API hostname:
Canonical Sandbox hostname:
Typed config changes:
Derived OAuth/MCP coordinates:
Custom Domain resources:
Sandbox wildcard DNS/route:
Certificate type + wildcard SAN + Active evidence:
workers.dev final state:
OpenTofu plan summary:
Applied infrastructure:
Auth deployment + HTTPS/OAuth proof:
API deployment + HTTPS/MCP proof:
Real Project preview hostname:
Preview HTTPS/bootstrap proof:
HTTP/assets/HMR proof:
Fail-closed host proof:
Deterministic tests:
Cloud tests:
Human prerequisites encountered:
Deviations:
Follow-up unblocked:
```
