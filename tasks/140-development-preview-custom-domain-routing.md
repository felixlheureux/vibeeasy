> Historical hostname architecture: Task 270 supersedes this task’s flat preview namespace. The acceptance record below is preserved.

# Task 140 — Development Custom-Domain Ingress and Flat Preview Routing

**Priority:** P0

## Status

**Completed 2026-09-29.** The deployed ingress and real-cloud auth/API/preview/HMR acceptance passed. The development OpenTofu plan had no changes after provider-state reconciliation.

Completion evidence: `tests/cloud/auth-boundary.cloud.test.ts` and `tests/cloud/preview-hmr.cloud.test.ts` passed against the owned domains; the latter verified two distinct first-level Project origins, HTTPS bootstrap/cookie isolation, assets, SPA requests, and same-origin WebSocket HMR after a live source edit. The cloud preview smoke passed DNS, TLS, and fail-closed routing for an unissued `p-*` host. Cloudflare inventory found only `auth-dev.vibeeasy.dev`, `api-dev.vibeeasy.dev`, and `vibeeasy.dev` Worker Custom Domains; the wildcard route and explicit exclusions are present. No nested `sandbox-dev` DNS, Custom Domain, or certificate SAN remains. Cloudflare-generated certificates for the three exact Custom Domains remain provider-managed and are separate from an ACM deeper-wildcard subscription.

## One dominant outcome

Move the complete deployed development/test public ingress onto the owned `vibeeasy.dev` zone and prove the final flat preview architecture end-to-end:

```text
auth-dev.vibeeasy.dev
  → auth-dev Worker

api-dev.vibeeasy.dev
  → api-dev Worker

vibeeasy.dev
  → api-dev Worker only as the Sandbox `exposePort()` preview base/origin required to generate first-level preview hosts

p-<project-payload>.vibeeasy.dev
  → api-dev Worker wildcard preview route
  → exact Project Sandbox preview

apps.vibeeasy.dev
  → generated-app domain
  → unchanged
```

The final development Project preview shape is:

```text
p-<project-payload>.vibeeasy.dev
```

Not:

```text
*.sandbox-dev.vibeeasy.dev
*.sandbox-dev.vibeeasy.workers.dev
project-<payload>.sandbox-dev.vibeeasy.dev
```

## Why the architecture changed

The earlier Task-140 design used:

```text
<project>.sandbox-dev.vibeeasy.dev
```

That is a deeper subdomain. On a normal full Cloudflare zone, Universal SSL covers the apex and first-level subdomains only, so that design requires explicit deeper wildcard certificate coverage such as Advanced Certificate Manager.

Cloudflare's Sandbox guidance explicitly recommends running the preview base on the zone apex when you want generated `exposePort()` URLs to stay first-level and be covered by Universal SSL.

Current official references to re-check before final implementation/acceptance:

```text
https://developers.cloudflare.com/sandbox/guides/preview-urls-custom-domain/
https://developers.cloudflare.com/sandbox/concepts/preview-urls/
https://developers.cloudflare.com/workers/configuration/routing/
https://developers.cloudflare.com/workers/configuration/routing/routes/
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/
https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/
```

Verified provider model when this task was revised:

```text
- `.workers.dev` does not support the wildcard Sandbox preview model.
- Sandbox preview URLs need wildcard DNS + Worker routing.
- Universal SSL on a full zone covers `vibeeasy.dev` + `*.vibeeasy.dev` but not deeper names such as `*.sandbox-dev.vibeeasy.dev`.
- Cloudflare specifically documents using the apex preview base to keep Sandbox preview hosts at the first level.
- Worker Custom Domains are appropriate where the Worker itself is the exact hostname origin.
- Custom Domains do not support arbitrary wildcard matching.
- Worker Routes are evaluated before a Custom Domain on the same request path.
- More-specific Worker routes win over a broader wildcard route.
- A Worker route with no script can be used to negate/exclude a more-general route.
```

## Locked development/test coordinates

After completion:

```text
development.authUrl         = https://auth-dev.vibeeasy.dev
development.platformUrl     = https://api-dev.vibeeasy.dev
development preview base    = vibeeasy.dev
development preview prefix  = p-
development.appsDomain      = apps.vibeeasy.dev

test.authUrl                = https://auth-dev.vibeeasy.dev
test.platformUrl            = https://api-dev.vibeeasy.dev
test preview base           = vibeeasy.dev
test preview prefix         = p-
test.appsDomain             = apps.vibeeasy.dev
```

Derived coordinates must be:

```text
MCP resource = https://api-dev.vibeeasy.dev/mcp
auth issuer  = https://auth-dev.vibeeasy.dev/api/auth
auth JWKS    = https://auth-dev.vibeeasy.dev/api/auth/jwks
```

Service names stay:

```text
auth-dev
api-dev
```

Production host grammar remains unchanged by this task.

## Important architectural trade-off

The free first-level preview design consumes the `vibeeasy.dev` apex as the Sandbox preview base for the Platform Worker.

That is acceptable for the current closed-beta development environment, but it means the apex cannot simultaneously become an unrelated marketing/site origin without another routing/domain decision.

Do not hide this fact in infrastructure comments. Document it explicitly.

If VibeEasy later needs a separate website at `vibeeasy.dev`, choose intentionally between:

```text
- paid/deeper wildcard preview hostname;
- a separate preview domain/zone;
- another provider-supported preview hostname design.
```

That future decision is not part of Task 140.

# Implementation review — completed checklist

The following review findings were resolved during the migration and final acceptance.

## 1. Remove every stale nested-domain assumption

Search the branch, not only changed files, for at least:

```text
sandbox-dev.vibeeasy.dev
*.sandbox-dev.vibeeasy.dev
sandbox-dev.vibeeasy.workers.dev
*.sandbox-dev
preview_subdomain
advanced_pack
certificate_mode
certificate_authority
2nd-level wildcard
second-level wildcard
project-<payload>.sandbox-dev
```

Classify each result:

```text
runtime behavior
unit/integration test
automation/smoke script
OpenTofu resource/variable/test/output
configuration contract
documentation
task/release-gate prose
historical migration/comment that should remain historical
```

Update or remove every live assumption.

Known stale locations at review time include at least:

```text
tasks/140-development-preview-custom-domain-routing.md
tasks/27-per-project-preview-origins.md
tasks/74-browser-screenshot-and-real-loop-acceptance.md
tasks/README.md
docs/local-development.md
docs/platform-infrastructure.md
infra/README.md
apps/platform/scripts/preview-routing-smoke.ts
infra/modules/cloudflare-platform/main.tf
infra/modules/cloudflare-platform/variables.tf
infra/modules/cloudflare-platform/tests/preview_routing.tftest.hcl
```

Do not close Task 140 while task/docs/tests still describe the abandoned paid nested-domain architecture.

## 2. Fix the preview routing smoke script

`apps/platform/scripts/preview-routing-smoke.ts` is currently stale. At review time it still:

```text
- defaults to sandbox.vibeeasy.dev;
- generates `project-<payload>.<baseHost>`;
- calls parsePreviewHost without the development `p-` prefix;
- describes a second-level wildcard TLS certificate;
- tests the old wildcard-depth model.
```

Rewrite it around the canonical development contract:

```text
preview base = vibeeasy.dev
prefix       = p-
canonical    = p-<payload>.vibeeasy.dev
TLS          = Universal SSL first-level coverage
```

The smoke must fail, not merely print a warning, when a required cloud-enabled DNS/TLS/route probe fails.

When cloud probing is explicitly disabled, report SKIPPED accurately and do not count it as acceptance.

Negative host probes must include at least:

```text
project-<payload>.vibeeasy.dev
p-<payload>.sandbox-dev.vibeeasy.dev
sandbox-dev.vibeeasy.dev
random.vibeeasy.dev
apps.vibeeasy.dev
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
malformed p- payload
trailing-dot host
wrong base domain
```

## 3. Clean up routing/runtime legacy assumptions

Audit:

```text
apps/platform/src/routing.ts
apps/platform/src/routing.test.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/ide/** preview URL construction
apps/platform/src/env.ts
```

Known review findings:

### `routing.ts`

At review time it still derives control-plane hosts from legacy prefixes:

```text
sandbox.*     → api.*
sandbox-dev.* → api-dev.*
```

That derivation is no longer the authoritative development model because the development preview base is now `vibeeasy.dev`.

Prefer canonical `PLATFORM_URL` / typed configuration over hostname guessing. Remove legacy inference unless a currently exercised local/production contract actually requires it and has a focused test proving why.

### `preview_shared`

The current host classifier treats `SANDBOX_HOSTNAME` itself as a `preview_shared` host. In development `SANDBOX_HOSTNAME` currently resolves to `vibeeasy.dev`, so the zone apex becomes the legacy shared-preview route.

Do not leave that accidental.

Determine from the pinned Sandbox SDK and current `exposePort()` path whether the apex request must be routed through the preview application at runtime.

Then either:

```text
A. keep an explicitly named/documented apex Sandbox gateway classification with focused tests;
```

or:

```text
B. remove the legacy `preview_shared` behavior if it is no longer needed.
```

Do not keep the word "legacy" around a path that is now required by the new architecture.

### Runtime naming

`sandboxHostname = "vibeeasy.dev"` works mechanically but is semantically confusing because it is now the **preview base domain**, not a `sandbox-dev` service hostname.

Preferred cleanup while Task 140 already owns the hostname migration:

```text
EnvironmentConfig.previewBaseHostname
Worker env PREVIEW_BASE_HOSTNAME (or one existing canonical equivalent)
```

Keep provider-specific naming only at the narrow SDK boundary if the Sandbox SDK itself calls the option `hostname`/sandbox hostname.

If the rename is judged too invasive for the remaining Task-140 diff, document the semantics explicitly and create one small follow-up before final API audit. Do not leave ambiguous documentation.

## 4. Fix configuration ownership for `PREVIEW_HOST_PREFIX`

The branch currently introduces:

```text
PREVIEW_HOST_PREFIX
```

as Worker runtime configuration, but at review time it is not owned by `CONFIG_CONTRACT`.

That violates the repository's configuration-ownership rules.

Choose one authoritative design:

```text
preferred:
preview prefix is a typed environment/config invariant and the generated Worker config projects it deterministically;

or:
if it can be derived from an existing immutable environment contract, do not expose a freely mutable runtime variable at all.
```

If the Worker environment variable remains, add it to the canonical config contract, generated-config tests, config scan, docs, and allowed projections.

Do not allow an arbitrary ambient env var to silently change trusted preview-host grammar.

## 5. Reconcile the wildcard Worker route with exact Custom Domains

The current branch creates a broad route:

```text
*.vibeeasy.dev/* → api-dev
```

while also creating exact Custom Domains for service hosts.

Cloudflare documents that Worker Routes run before a matching Custom Domain. Therefore exact script routes such as:

```text
auth-dev.vibeeasy.dev/* → auth-dev
api-dev.vibeeasy.dev/*  → api-dev
```

may make the exact Custom Domain path redundant and change the intended request chain.

Do not leave both mechanisms merely because tests can make them pass.

Research and choose one coherent final ownership model.

Preferred model to validate against the pinned provider:

```text
Custom Domain auth-dev.vibeeasy.dev → auth-dev
Custom Domain api-dev.vibeeasy.dev  → api-dev
Custom Domain vibeeasy.dev          → api-dev (Sandbox preview base)

wildcard proxied DNS *.vibeeasy.dev
wildcard Worker Route *.vibeeasy.dev/* → api-dev

more-specific no-script route exclusions for exact non-preview hosts that would otherwise be captured by the wildcard, where required by Cloudflare matching semantics
```

At minimum reserve/exclude all first-level names that must never dispatch as Project previews, including:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
apps.vibeeasy.dev
www.vibeeasy.dev
sandbox.vibeeasy.dev
sandbox-dev.vibeeasy.dev
production/future reserved service hosts already modeled by the repo
```

Do not route all first-level VibeEasy services through `api-dev` and rely solely on application code to sort them out.

After implementation, prove with real requests which Worker receives `auth-dev`, `api-dev`, apex, one valid `p-*` preview, and one reserved sibling host.

## 6. Remove obsolete ACM / nested-preview infrastructure from code

The free architecture must not retain dormant paid-certificate machinery as if it were still part of the development design.

At review time the reusable Cloudflare module still contains legacy resources/variables equivalent to:

```text
cloudflare_certificate_pack.preview_wildcard
cloudflare_total_tls.preview
preview_subdomain
certificate_mode
certificate_authority
```

and comments referring to `*.sandbox.<domain>` / second-level wildcard coverage.

Remove Task-140-only obsolete resources, variables, outputs, tests, and comments if no other environment currently owns them.

Do not leave:

```text
certificate_mode = "none"
```

as a permanent switch whose only purpose is disabling architecture we decided not to use.

If a certificate abstraction is genuinely shared with an active production design, prove that with current references and keep only the reusable portion under an accurate name.

Universal SSL itself is provider-managed and should not require a Task-140 certificate-pack resource.

## 7. Reconcile/destroy provider resources from the abandoned nested-domain attempt

Before final apply, inventory **both OpenTofu state and the Cloudflare account** for resources created during the previous `sandbox-dev.vibeeasy.dev` implementation attempt.

Check at least:

```text
Custom Domain sandbox-dev.vibeeasy.dev
DNS sandbox-dev.vibeeasy.dev
DNS *.sandbox-dev.vibeeasy.dev
Worker Route sandbox-dev.vibeeasy.dev/*
Worker Route *.sandbox-dev.vibeeasy.dev/*
Advanced Certificate Manager certificate packs/SAN requests
Total TLS resource/settings created specifically for the abandoned design
any stale Worker domain mapping created manually during debugging
```

For every stale resource:

```text
state-owned
→ remove through the reviewed OpenTofu diff/apply

provider resource exists but state ownership is missing
→ inspect/import/reconcile intentionally before deletion where required

manual/unmanaged experiment
→ document and remove it explicitly
```

Do not delete unrelated zone resources.

Required final evidence:

```text
- no active/pending `sandbox-dev.vibeeasy.dev` preview resource remains unless explicitly reserved with no routing side effect;
- no Advanced Certificate Manager resource/subscription is required by development previews;
- no Task-140 Total TLS resource remains;
- final OpenTofu plan after reconciliation is empty.
```

If account subscription billing cannot be changed through OpenTofu, report the exact manual billing/product cleanup required; do not claim it was removed automatically.

## 8. Update deterministic tests to the flat host contract

Existing tests must not merely avoid failing; they must explicitly prove the new architecture.

### Contract/parser tests

Prove:

```text
p-<valid-payload>.vibeeasy.dev → valid Project preview
project-<payload>.vibeeasy.dev → rejected in development
p-<payload>.sandbox-dev.vibeeasy.dev → rejected
random.vibeeasy.dev → rejected
malformed p-* → rejected
auth-dev/api-dev/apps → not Project previews
production project-*.sandbox.vibeeasy.com grammar unchanged
```

### Routing tests

Use a canonical **development** test env for the new host grammar instead of relying primarily on local `sandbox.vibeeasy.dev` fixtures.

Keep separate focused local/production tests where behavior intentionally differs.

Remove comments/tests whose only purpose was the old nested `sandbox-dev` model.

### Config tests

Prove development/test exact coordinates:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
vibeeasy.dev
p-
apps.vibeeasy.dev
```

and derived OAuth/MCP URLs.

### OpenTofu tests

Update module tests to prove the **final provider ownership**, including wildcard route exclusions and absence of nested/ACM resources.

Do not keep a test that asserts a resource exists merely because the current implementation created it.

## 9. Strengthen real-cloud preview acceptance

At review time `tests/cloud/preview-hmr.cloud.test.ts` only loosely checks that the returned preview URL is HTTPS and contains `/s/`.

Add explicit hostname assertions before Browser Run:

```text
hostname starts with p-
hostname ends exactly with .vibeeasy.dev
hostname has exactly one label before vibeeasy.dev
hostname does not contain sandbox-dev
hostname does not end in workers.dev
second Project gets a distinct first-level p-* origin
```

Then prove:

```text
real TLS handshake succeeds through Universal SSL
bootstrap token establishes the host-only preview cookie
clean redirect remains on the same p-* origin
HTML/assets/SPA load
Vite HMR WebSocket reconnect/update works on that origin
cross-Project origin isolation remains intact
malformed/sibling hosts fail closed
```

Do not use Task 74 Browser Run as a substitute for Task-140 HTTP/HMR acceptance. Task 74 starts only after this edge contract is green.

## 10. Prove auth + API cutover, not only preview routing

Task 140 owns all development ingress.

Real acceptance must include:

```text
https://auth-dev.vibeeasy.dev
https://api-dev.vibeeasy.dev
https://p-<project>.vibeeasy.dev
```

Prove auth:

```text
valid HTTPS
Better Auth/OAuth endpoints reachable
issuer/JWKS use auth-dev.vibeeasy.dev
redirect flow never returns to auth-dev.vibeeasy.workers.dev
cookie/origin behavior remains correct
```

Prove API/MCP:

```text
valid HTTPS
health/API reachable
MCP resource = https://api-dev.vibeeasy.dev/mcp
protected-resource/auth metadata points to owned domains
no canonical metadata/reference returns api-dev.vibeeasy.workers.dev
```

Do not close Task 140 based solely on a working Project preview.

## 11. Remove `workers.dev` as canonical dependency

After owned-domain acceptance is green:

```text
ENVIRONMENTS.development/test must contain no canonical workers.dev URL
cloud tests must contain no required workers.dev origin
OAuth/MCP metadata must contain no workers.dev URL
Task/docs must not instruct humans/agents to use workers.dev
```

Disable `workers_dev` for `auth-dev` and `api-dev` if no current repository workflow requires it.

If it remains temporarily enabled as a provider fallback, document it as **non-canonical**, prove nothing depends on it, and do not surface it in product responses.

## 12. Documentation/task cleanup is part of acceptance

Update at least:

```text
tasks/140-development-preview-custom-domain-routing.md
tasks/27-per-project-preview-origins.md
tasks/74-browser-screenshot-and-real-loop-acceptance.md
tasks/README.md
docs/configuration.md
docs/platform-infrastructure.md
docs/local-development.md
infra/README.md
```

Final docs must describe:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
vibeeasy.dev as Sandbox preview base
p-<payload>.vibeeasy.dev previews
Universal SSL first-level coverage
broad wildcard route + explicit reserved-service behavior
no Advanced Certificate Manager requirement for development
```

## 13. Remove unrelated diff noise

Review the branch for changes not necessary to Task 140.

Known example at review time:

```text
packages/config/src/policy.ts
```

contains substantial quote/style-only churn unrelated to ingress migration.

Revert formatting-only or unrelated changes unless they are required by the final implementation and can be explained in the completion report.

Also review:

```text
infra/modules/cloudflare-platform/.terraform.lock.hcl
```

A reusable module-local provider lock file is not automatically desirable when environment roots already own lock files. Keep it only if the repository's module-test workflow intentionally requires it and document why; otherwise remove it.

# Infrastructure target

Subject to final pinned-provider verification, the intended final development shape is:

```text
Cloudflare zone: vibeeasy.dev

exact Worker origins:
  auth-dev.vibeeasy.dev → auth-dev
  api-dev.vibeeasy.dev  → api-dev
  vibeeasy.dev          → api-dev preview base

wildcard preview ingress:
  DNS *.vibeeasy.dev → proxied Cloudflare placeholder
  Route *.vibeeasy.dev/* → api-dev

specific service/reserved exclusions:
  modeled explicitly so broad wildcard preview routing cannot steal non-preview names

TLS:
  Universal SSL only for Task-140 development preview routing
  no deeper preview wildcard
  no Task-140 Advanced Certificate Manager dependency
```

Do not create per-Project DNS records, Workers, or certificates.

# Validation ladder

Do not skip stages and do not call SKIPPED a pass.

## Stage 1 — deterministic repository checks

Run focused tests for:

```text
preview contract/parser
platform routing
preview token/cookie binding
config environment coordinates
config projections
Wrangler generation
OpenTofu module tests
cloud-test config generation
```

Then:

```bash
corepack pnpm check
```

## Stage 2 — OpenTofu static validation

Run the repository-standard equivalents of:

```text
tofu fmt -check
tofu init -backend=false
tofu validate
tofu test
```

for the changed development/module roots.

## Stage 3 — provider/state reconciliation

Before apply:

```text
inspect current state
inspect current Cloudflare DNS/Worker domains/routes/cert resources
identify stale nested-domain resources
review plan
```

Apply only the reviewed development ingress changes.

Then run a second plan.

Required result:

```text
No changes.
```

## Stage 4 — DNS/TLS/provider proof

Prove with real provider state and HTTPS requests:

```text
auth-dev.vibeeasy.dev → valid cert + auth-dev
api-dev.vibeeasy.dev → valid cert + api-dev
vibeeasy.dev → intended preview-base Worker ownership
one real p-<payload>.vibeeasy.dev → valid Universal SSL + api-dev preview route
reserved sibling host → does not dispatch as Project preview
```

Record certificate issuer/SAN only as evidence; do not depend on a specific Universal SSL CA.

## Stage 5 — auth/API product proof

Run current deployed auth/MCP boundary acceptance on the owned domains.

## Stage 6 — Project preview/HMR product proof

Run the canonical preview/HMR cloud test with explicit flat-host assertions.

## Stage 7 — final cleanup audit

Search again for stale live references:

```text
sandbox-dev.vibeeasy.dev
sandbox-dev.vibeeasy.workers.dev
*.sandbox-dev
advanced_pack
2nd-level wildcard
```

Any remaining occurrence must be either:

```text
historical evidence intentionally labeled historical
or
an active supported production/local path with a documented reason.
```

Then rerun:

```bash
corepack pnpm check
```

# Prohibited shortcuts

Do not:

```text
- pay for/require Advanced Certificate Manager merely to preserve the abandoned nested dev hostname;
- retain dormant ACM/Total-TLS Task-140 resources behind `certificate_mode = none`;
- leave stale nested-domain docs/tests because the runtime happens to use p-* now;
- route auth-dev/apps/reserved service names through the preview app accidentally;
- rely only on application fail-closed parsing when Cloudflare routing can express a safer service exclusion;
- weaken host/parser/token/cookie validation to support the broad wildcard;
- accept any arbitrary first-level *.vibeeasy.dev hostname as a Project preview;
- manually create/delete provider resources without reconciling OpenTofu ownership;
- count a successful apply as proof before the second plan is empty;
- claim Universal SSL passed without hitting a real p-* hostname;
- keep workers.dev as the canonical auth/API origin;
- change production domains in this task;
- change apps.vibeeasy.dev in this task;
- touch workspace Git/checkpoint semantics;
- add a new snapshot/cold-start optimization.
```

# Acceptance criteria

- [x] development/test auth URL is `https://auth-dev.vibeeasy.dev`;
- [x] development/test API URL is `https://api-dev.vibeeasy.dev`;
- [x] development/test preview base is the first-level Universal-SSL design on `vibeeasy.dev`;
- [x] canonical Project preview is exactly `p-<payload>.vibeeasy.dev`;
- [x] production preview grammar remains unchanged;
- [x] old nested `sandbox-dev` development preview hosts are rejected and no longer documented as canonical;
- [x] `PREVIEW_HOST_PREFIX` has canonical typed/config ownership or has been eliminated as an independently mutable runtime variable;
- [x] legacy `sandbox-dev` hostname derivation/shared-preview logic is removed or explicitly justified by current runtime behavior;
- [x] broad wildcard routing cannot steal auth/API/apps/reserved service hostnames;
- [x] exact Custom Domain vs Worker Route ownership is intentional and covered by tests;
- [x] obsolete Task-140 ACM/Total-TLS/nested-preview IaC is removed;
- [x] all stale provider resources from the abandoned nested-domain attempt are reconciled/removed;
- [x] final OpenTofu plan is empty after apply;
- [x] no development Advanced Certificate Manager dependency remains;
- [x] real HTTPS works for auth-dev, api-dev, and a real p-* Project preview;
- [x] OAuth issuer/JWKS and MCP metadata use only owned canonical domains;
- [x] preview bootstrap/cookie/project-origin isolation remains fail-closed;
- [x] real HTML/assets/SPA/HMR passes on p-*.vibeeasy.dev;
- [x] malformed and reserved sibling hosts fail closed;
- [x] no canonical development/test path depends on workers.dev;
- [x] stale task/docs/test/smoke assumptions are removed;
- [x] unrelated formatting/noise is removed from the PR;
- [x] `corepack pnpm check` is green;
- [x] required real-cloud suites pass, not skip.

# Completion report

Report exactly:

```text
Cloudflare docs/provider behavior revalidated:
Final hostname architecture:
Apex preview-base trade-off documented:
Canonical config ownership:
PREVIEW_HOST_PREFIX decision:
Routing/runtime legacy cleanup:
Exact Custom Domain ownership:
Wildcard route + reserved-host behavior:
Obsolete ACM/nested-IaC removed:
Old provider resources discovered:
Old provider resources removed/reconciled:
OpenTofu first plan summary:
OpenTofu post-apply empty plan evidence:
Auth HTTPS/OAuth proof:
API HTTPS/MCP proof:
Real p-* preview hostname:
Universal SSL proof:
Preview bootstrap/cookie proof:
HTTP/assets/HMR proof:
Fail-closed sibling/old-host proof:
workers.dev final state:
Deterministic tests:
Cloud tests:
Docs/tasks updated:
Unrelated diff removed:
Human/manual provider cleanup required:
Deviations:
Follow-up unblocked:
```
