# Task 270 — Dedicated Preview Namespace, TLS, and Hostname Cutover

**Status:** Complete — development cutover and deterministic gate passed; two-Project HTTP/HMR acceptance passed. Remaining dashboard acceptance deferred to Task 271 by explicit operator instruction on 2026-10-06.

**Priority:** P0

**Follow-up to:** completed Task 140 development preview ingress.

**Depends on:** current deployed development preview routing, completed Task 140, and completed Task 258 readiness work.

**Successor:** [271 — Dedicated Live App Namespace and Legacy Production URL Cutover](271-dedicated-live-app-namespace-cutover.md), then Task 261.

## Task-size gate — explicit unsplittable migration exception

This task intentionally spans hostname contracts, Cloudflare routing/TLS, config projection, runtime parsing and real-cloud acceptance because they form one atomic public-origin migration.

Splitting would create invalid mixed states such as:

~~~text
new hostname emitted while old wildcard route is still authoritative
new wildcard route active before certificate coverage exists
dashboard/preview code parsing different host grammars
Task 261 CSP targeting a namespace not yet routable
old broad *.vibeeasy.dev preview route left active after dedicated namespace cutover
~~~

The repository unsplittable-migration exception applies:

~~~text
[x] one dominant outcome:
    all development Project previews move from p-<payload>.vibeeasy.dev
    to prj-<payload>.preview.vibeeasy.dev
[x] one atomic invariant:
    parser + URL issuer + DNS + Worker route + TLS all describe the same exact namespace
[x] no live-customer zero-downtime compatibility requirement
[x] development downtime during cutover is acceptable
[x] <=3 milestones
[x] one primary failure/recovery model:
    certificate-first provider cutover with fail-closed host parsing
[x] one coordinated reviewable migration diff
~~~

Do not split this into a legacy/new dual-routing compatibility phase unless a real live-user requirement appears before implementation.

---

# Engineering-quality gate — mandatory before coding

## A. Pre-migration authoritative path (superseded by implementation below)

Current development/test preview grammar:

~~~text
public Project ID:
prj_<26-character canonical payload>

preview base:
vibeeasy.dev

preview prefix:
p-

canonical preview host:
p-<payload>.vibeeasy.dev
~~~

Current route/config path:

~~~text
EnvironmentConfig
→ sandboxHostname / previewHostPrefix

packages/contracts preview host builder/parser
→ buildPreviewHost()
→ parsePreviewHost()

createPreviewUrlIssuer()
→ public Project ID
→ current preview base + prefix
→ signed preview capability URL

Cloudflare development infrastructure
→ proxied first-level wildcard DNS *.vibeeasy.dev
→ Worker Route *.vibeeasy.dev/* → sandbox-dev
→ explicit reserved-host no-script exclusions
→ exact Custom Domains for auth/api/dashboard/apex

shared development ingress
→ Project preview host parser
→ Platform preview Worker path
→ exact Project Sandbox
~~~

Primary current files:

~~~text
packages/contracts/src/ids.ts
packages/contracts/src/preview.ts
packages/contracts/tests/preview.test.ts
packages/config/src/environments.ts

apps/platform/src/ide/preview-token.ts
apps/platform/src/routing.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/scripts/preview-routing-smoke.ts

apps/preview/src/index.ts
apps/preview/scripts/wrangler-config.ts

infra/modules/cloudflare-platform/main.tf
infra/modules/cloudflare-platform/variables.tf
infra/modules/cloudflare-platform/outputs.tf
infra/modules/cloudflare-platform/tests/preview_routing.tftest.hcl
infra/environments/development/**

tests/cloud/preview-hmr.cloud.test.ts
tests/cloud/control-panel-preview.cloud.test.ts

docs/configuration.md
docs/platform-infrastructure.md
docs/local-development.md
infra/README.md
tasks/140-development-preview-custom-domain-routing.md
tasks/261-secure-embedded-working-app-viewer.md
~~~

Refresh all paths from current main before editing.

## B. Target hostname contract — locked

The dedicated development preview namespace is:

~~~text
preview.vibeeasy.dev
~~~

Each Project preview hostname is:

~~~text
prj-<26-character Project ID payload>.preview.vibeeasy.dev
~~~

Example:

~~~text
Project ID:
prj_01k8abc...

Preview host:
prj-01k8abc....preview.vibeeasy.dev
~~~

This is a direct reversible DNS-safe representation of the public Project ID:

~~~text
prj_<payload>
↕ replace the fixed separator only
prj-<payload>
~~~

Do not put the literal underscore-containing public ID in DNS.

Reason:

~~~text
public VibeEasy Project ID prefix uses underscore
normal HTTPS/DNS hostname labels use DNS-safe label characters
the payload itself is already canonical lowercase 26-character Crockford-style encoding
~~~

No hashing, base64 wrapper, random hostname alias or slug is needed.

### Canonical parser rule

For development/test:

~~~text
hostname must be exactly one Project label
+ .preview.vibeeasy.dev

label must be exactly:
prj- + 26 canonical Project payload characters

parser reconstructs:
prj_ + payload

then calls canonical parseProjectId()
then re-renders host
then requires exact equality
~~~

Reject:

~~~text
p-<payload>.vibeeasy.dev
project-<payload>.vibeeasy.dev
prj_<payload>.preview.vibeeasy.dev
prj-<payload>.vibeeasy.dev
sub.prj-<payload>.preview.vibeeasy.dev
prj-<payload>.other.vibeeasy.dev
uppercase/trailing-dot/noncanonical payload
auth/api/apps/dashboard hosts
arbitrary *.preview.vibeeasy.dev labels
~~~

Production/local preview grammar remains unchanged unless current code proves a shared helper can express the new development grammar without behavior drift.

## C. Why the namespace changes now

Task 261 embeds untrusted generated applications in the dashboard.

With the current flat architecture, CSP cannot express only hosts whose label begins with p-; it can only express a full wildcard host source such as:

~~~text
https://*.vibeeasy.dev
~~~

That is broader than the desired iframe namespace.

After this migration Task 261 can use:

~~~text
frame-src https://*.preview.vibeeasy.dev
~~~

while its application-level URL validator still proves the exact selected Project host.

Do not implement full-document dashboard navigation merely to vary CSP per Project.

## D. Current external provider facts — re-check before coding

Current Cloudflare documentation establishes:

### Dedicated Sandbox preview hostnames

Cloudflare Sandbox guidance recommends serving previews on their own hostname family using proxied wildcard DNS plus a wildcard Worker Route and a DNS-safe label parser.

Official:
https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/

### Deeper wildcard TLS

Cloudflare Universal SSL normally covers the zone apex and first-level wildcard only.

A hostname family such as:

~~~text
*.preview.vibeeasy.dev
~~~

is one level deeper and requires certificate coverage beyond the current Universal SSL wildcard.

Cloudflare documents Advanced Certificate Manager as one supported mechanism:
https://developers.cloudflare.com/sandbox/sdk/guides/preview-urls-custom-domain/
https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/

### Advanced certificate capability

Current Advanced Certificate Manager supports certificates that cover more than one subdomain level, contain up to 50 hostnames, and include the zone apex among the certificate hosts.

Current API accepts advanced certificate packs with:

~~~text
vibeeasy.dev
*.preview.vibeeasy.dev
~~~

Official:
https://developers.cloudflare.com/api/resources/ssl/subresources/certificate_packs/methods/create/

### Pinned Terraform provider

Development currently pins:

~~~text
cloudflare/cloudflare = 5.23.0
~~~

Before coding inspect the exact pinned provider schema for:

~~~text
cloudflare_certificate_pack
cloudflare_total_tls
cloudflare_dns_record
cloudflare_workers_route
~~~

Do not implement from latest docs alone if the pinned schema differs.

Current Cloudflare Terraform docs expose cloudflare_certificate_pack for advanced certificate packs. Certificate packs cannot be updated in place, so provider lifecycle must be planned deliberately.

Official:
https://developers.cloudflare.com/api/terraform/resources/ssl/
https://registry.terraform.io/providers/cloudflare/cloudflare/latest/docs/resources/certificate_pack

## E. TLS design — locked product decision, provider mechanism revalidated at implementation

VibeEasy will pay for/use Advanced Certificate Manager for the development preview namespace.

Desired certificate coverage:

~~~text
vibeeasy.dev
*.preview.vibeeasy.dev
~~~

Use one wildcard certificate for the entire Project preview namespace.

Do not create one certificate per Project.

Do not use Total TLS as the default design merely because it is bundled with ACM; the deterministic wildcard namespace needs one deterministic wildcard certificate.

Before apply:

~~~text
verify ACM add-on/entitlement is active for vibeeasy.dev
verify current API token has SSL and Certificates Read/Write if IaC owns the certificate
verify pinned provider can own the certificate pack correctly
~~~

If the add-on requires a one-time human billing purchase that cannot be done through repository tooling:

~~~text
stop before destructive routing cutover
report the exact required Cloudflare subscription step
resume only after entitlement is confirmed
~~~

Do not fall back silently to the old flat namespace.

### Certificate lifecycle

Certificate must be active before preview DNS/route cutover is considered complete.

If provider behavior requires replacement/rotation:

~~~text
new certificate active first
→ route/DNS cutover
→ unrelated certificates remain untouched
~~~

Do not delete Universal SSL or unrelated certificate packs.

## F. DNS and Worker Route design

Target development routing:

~~~text
DNS:
*.preview.vibeeasy.dev
→ proxied wildcard placeholder

Worker Route:
*.preview.vibeeasy.dev/*
→ sandbox-dev shared ingress
~~~

Use the repository's existing placeholder-IP convention only if current Cloudflare guidance still supports it with the pinned architecture.

The preview namespace is dedicated, so the old broad first-level preview route is no longer required.

After the new route is active and verified, remove development preview ownership for:

~~~text
DNS *.vibeeasy.dev used only for Project previews
Worker Route *.vibeeasy.dev/* used only for Project previews
Task-140 preview-only reserved no-script exclusions whose sole purpose was preventing that broad wildcard from stealing auth/api/apps/dashboard hosts
~~~

Do not remove exact Custom Domains or routing needed by auth-dev.vibeeasy.dev, api-dev.vibeeasy.dev, dash.vibeeasy.dev, apps.vibeeasy.dev, production dispatch, or an internal Sandbox base that still has a current provider role.

The implementing agent must inspect actual provider/routing ownership before removing any exclusion/resource.

No dual old/new preview routing remains at task completion.

## G. Preview base / Sandbox SDK boundary

Current development sandboxHostname = vibeeasy.dev exists partly because Sandbox exposePort used the apex as its base to produce first-level p-* hosts.

This task must re-check the pinned current Sandbox 1.0 runtime/API and determine the narrowest supported way to front:

~~~text
prj-<payload>.preview.vibeeasy.dev
~~~

Preferred architecture:

~~~text
VibeEasy owns the public preview hostname deterministically
→ wildcard preview ingress owns browser traffic
→ exact Project host parser selects Project Sandbox
→ Sandbox runtime stays an internal provider boundary
~~~

Do not distort the public hostname contract merely to preserve a provider-generated URL shape.

If a provider-specific base hostname remains necessary internally, give it a truthful name and keep it behind the preview URL issuer/runtime port.

## H. Configuration ownership

Move the dedicated preview namespace into typed environment configuration.

Preferred conceptual development/test values:

~~~text
previewDomain = preview.vibeeasy.dev
previewProjectLabelPrefix = prj-
~~~

Use names consistent with the repository's current config architecture after inspection.

Do not leave the important namespace as an ambient environment variable.

The Project label prefix is a security/correctness invariant, not an operator tuning knob.

Remove/deprecate the old development previewHostPrefix = p- configuration if it has no remaining supported consumer.

Do not change production values accidentally.

## I. Host contract ownership

Prefer the canonical contract to make development grammar explicit rather than retaining a misleading generic prefix union forever.

Current:

~~~text
PreviewHostPrefix = project- | p-
~~~

Target direction:

~~~text
development/test:
prj-<payload>.preview.vibeeasy.dev

production/local:
preserve current supported grammar where still needed
~~~

The exact helper API may be refactored, but one canonical builder/parser pair must own the public preview hostname contract.

Do not duplicate parsing in Platform, dashboard, shared ingress or tests.

## J. Auth/token/cookie invariants

Hostname migration must not weaken the existing preview authorization model.

Preserve:

~~~text
signed purpose-scoped preview token
Project ID binding
expiry
bootstrap to HttpOnly host-only cookie
clean redirect
ordinary browsing requires valid cookie
cross-Project token rejection
no preview capability in logs/telemetry
~~~

New host isolation improves cookie isolation because each Project remains on a distinct hostname.

Do not change token semantics unless a currently failing invariant proves necessary.

## K. State / race / unknown provider outcomes

Before apply:

~~~text
inspect OpenTofu state
inspect Cloudflare DNS/routes/certificate packs
identify manually-created or stale resources
review exact development plan
~~~

Unknown provider response:

~~~text
do not blindly repeat certificate/DNS/route create
refresh provider/OpenTofu state
inspect exact resource
re-plan
~~~

After apply:

~~~text
run second plan
required result: no unexplained changes
~~~

Certificate pending/validation state is not success.

Do not route beta acceptance through the new namespace until the wildcard certificate is active and a real TLS handshake succeeds.

Do not solve issuance delay with arbitrary sleeps; poll documented provider state under a bounded scenario deadline.

## L. Trust boundary

Trusted:

~~~text
canonical public Project ID from VibeEasy
typed preview domain config
OpenTofu-owned DNS/route identity
certificate pack identity
~~~

Untrusted:

~~~text
incoming Host header
arbitrary *.preview.vibeeasy.dev label
preview capability token until verified
provider response until validated
~~~

The wildcard route may receive arbitrary labels. Only the canonical Project-host parser can authorize Project routing.

Unknown/malformed labels fail closed without starting or selecting arbitrary compute.

---

# Prohibited shortcuts

~~~text
Do not use literal prj_<payload> in DNS
Do not keep p-<payload>.vibeeasy.dev as fallback
Do not dual-route old/new hostnames after acceptance
Do not create per-Project DNS records
Do not create per-Project certificates
Do not use frame-src *.vibeeasy.dev as the final Task-261 design
Do not force full dashboard reloads to obtain exact per-Project CSP
Do not enable Total TLS as a substitute for the deliberate wildcard cert without evidence
Do not use Worker Custom Domains for wildcard matching
Do not keep broad *.vibeeasy.dev preview routing just in case
Do not weaken host parsing because wildcard DNS routes correctly
Do not change preview token/cookie authorization semantics
Do not change production application routing
Do not delete unrelated Cloudflare certificates/routes/DNS
Do not call a pending certificate active
Do not sleep blindly for certificate issuance
~~~

## Goal

Move all development/test Project previews to the dedicated TLS-backed prj-<payload>.preview.vibeeasy.dev namespace and remove the old broad first-level preview routing.

## Why now

Task 261 needs a secure embedded Working-app iframe.

The current flat p-<payload>.vibeeasy.dev architecture forces dashboard CSP to allow the entire *.vibeeasy.dev first-level family because CSP cannot match only labels beginning with p-.

A dedicated *.preview.vibeeasy.dev namespace gives VibeEasy:

~~~text
narrow iframe CSP boundary
clear preview security namespace
direct reversible Project identity
no SPA full-page reload workaround
no exposure of unrelated auth/api/apps hosts to frame-src
~~~

The migration must land before Task 261.

## Required context

~~~text
AGENTS.md
docs/task-authoring.md
docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
docs/testing.md
docs/external-dependency-research.md
tasks/27-per-project-preview-origins.md
tasks/69-preview-wildcard-routing-infrastructure.md
tasks/70-preview-http-hmr-cloud-acceptance.md
tasks/140-development-preview-custom-domain-routing.md
tasks/248-warm-only-dashboard-preview.md
tasks/261-secure-embedded-working-app-viewer.md
packages/contracts/src/ids.ts
packages/contracts/src/preview.ts
packages/config/src/environments.ts
apps/platform/src/ide/preview-token.ts
apps/platform/src/routing.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/scripts/preview-routing-smoke.ts
apps/preview/src/index.ts
apps/preview/scripts/wrangler-config.ts
infra/modules/cloudflare-platform/**
infra/environments/development/**
tests/cloud/preview-hmr.cloud.test.ts
tests/cloud/control-panel-preview.cloud.test.ts
~~~

## Locked decisions

~~~text
preview namespace = preview.vibeeasy.dev
Project hostname = prj-<canonical 26-char public-ID payload>.preview.vibeeasy.dev
mapping is reversible to prj_<payload>
one wildcard certificate covers *.preview.vibeeasy.dev
Advanced Certificate Manager is accepted product cost
one wildcard proxied DNS record
one wildcard Worker Route
old p-*.vibeeasy.dev preview grammar removed
old broad *.vibeeasy.dev preview route removed when no longer needed
no compatibility fallback
no production routing change
Task 261 later uses frame-src https://*.preview.vibeeasy.dev
~~~

## Implementation decisions still open

~~~text
exact advanced certificate CA
validation method and validity period supported/recommended now
exact Terraform lifecycle expression for certificate replacement
exact config field names for preview domain after current config review
exact internal Sandbox provider base-coordinate handling
exact provider smoke helper organization
~~~

Do not re-open the hostname namespace, Project-ID mapping, wildcard-certificate choice, or removal of old broad routing.

## Scope

This task includes:

~~~text
canonical preview hostname contract migration
typed development/test preview-domain config
preview URL issuer/parser/routing changes
Advanced Certificate Manager entitlement preflight
advanced wildcard certificate provisioning
dedicated wildcard DNS + Worker Route
old development broad preview route/DNS cleanup
provider-state reconciliation
deterministic + real development TLS/HTTP/assets/HMR acceptance
active docs/task updates required by the new hostname
Task 261 dependency/assumption update
~~~

### Expected to change

~~~text
packages/contracts/src/preview.ts
packages/contracts preview tests
packages/config/src/environments.ts
config tests/docs
apps/platform/src/ide/preview-token.ts
apps/platform/src/routing.ts
apps/platform preview routing/security tests
apps/platform/scripts/preview-routing-smoke.ts
apps/preview/src/index.ts or config if ingress grammar requires it
infra/modules/cloudflare-platform/**
infra/environments/development/**
tests/cloud/preview-hmr.cloud.test.ts
tests/cloud/control-panel-preview.cloud.test.ts
docs/configuration.md
docs/platform-infrastructure.md
docs/local-development.md
infra/README.md
tasks/261-secure-embedded-working-app-viewer.md
tasks/README.md
~~~

### May change if required

~~~text
Cloudflare API/provider preflight helper
configuration doctor/scan expectations
generated Wrangler config/types
Task-140 historical doc with a short superseded-hostname note
~~~

### Do not change

~~~text
production app dispatch / apps domain
production D1/deployment semantics
preview token cryptographic format unless strictly required
dashboard iframe implementation itself
Working/Live UI
Browser Run
Sentry
~~~

# External research questions

Before coding, record exact answers from official current sources and the pinned provider:

~~~text
1. Is Advanced Certificate Manager entitlement active on vibeeasy.dev?
2. Does pinned cloudflare/cloudflare 5.23.0 support cloudflare_certificate_pack create/delete/import exactly as needed?
3. Which CA/validation/validity settings are currently supported for an advanced wildcard certificate?
4. Is [vibeeasy.dev, *.preview.vibeeasy.dev] a valid advanced certificate host set in the current API?
5. What exact DNS placeholder record does current Sandbox/Workers guidance recommend for a wildcard Worker Route?
6. Does the existing shared ingress Worker remain the clean route target for *.preview.vibeeasy.dev?
7. Which old *.vibeeasy.dev DNS/routes/exclusions have no remaining non-preview consumer?
8. Does pinned Sandbox 1.0 require an internal base hostname that must remain distinct from the public preview namespace?
~~~

For each material result record official source, pinned version/runtime, guarantee/constraint, and implementation consequence.

# Engineering proof obligations

## A. Contract

~~~text
Project ID prj_<payload>
→ build host prj-<payload>.preview.vibeeasy.dev
→ parse host
→ exact same Project ID/internal ID

all malformed/old/foreign variants
→ null/fail closed
~~~

## B. Infrastructure

OpenTofu plan shows only intended development changes:

~~~text
new wildcard certificate
new *.preview.vibeeasy.dev proxied DNS
new *.preview.vibeeasy.dev/* Worker Route
old preview-only broad *.vibeeasy.dev wildcard resources removed
unrelated auth/api/dashboard/apps/production resources unchanged
~~~

## C. TLS

Real canonical Project hostname:

~~~text
DNS resolves
TLS handshake succeeds
certificate covers *.preview.vibeeasy.dev
HTTPS reaches intended ingress
~~~

Do not count apex/certificate dashboard status alone as proof.

## D. Preview product path

For two distinct Projects prove:

~~~text
distinct prj-<payload>.preview.vibeeasy.dev origins
signed bootstrap
host-only preview cookie
clean redirect
HTML
JS/assets
SPA requests
same-origin HMR websocket
live source edit updates app
cross-Project token/origin isolation
~~~

## E. Negative routing

Prove these do not become valid Project previews:

~~~text
old p-<payload>.vibeeasy.dev
prj_<payload>.preview.vibeeasy.dev
wrong payload
random.preview.vibeeasy.dev
nested label
uppercase/trailing-dot host
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
dash.vibeeasy.dev
apps.vibeeasy.dev
~~~

## F. Cleanup

After migration:

~~~text
old broad preview DNS/route no longer present if preview-only
old preview-specific reserved exclusions removed when unnecessary
new namespace/certificate in provider state
second OpenTofu plan clean
no stale old hostname in active config/docs/tests
~~~

Historical task evidence may mention the old architecture when clearly labeled historical.

# Implementation playbook

## Milestone 1 — hostname contract + planned infrastructure

Revalidate provider/Sandbox docs and pinned schemas; implement the deterministic Project-host mapping; update typed preview config/tests; define the advanced wildcard certificate and dedicated wildcard DNS/route; produce a reviewed non-destructive development plan.

Gate:

~~~text
contracts/config/routing tests green
tofu fmt/validate/test green
plan shows only intended resources
ACM entitlement confirmed
~~~

Do not cut traffic before certificate entitlement/configuration is valid.

## Milestone 2 — certificate-first development cutover

Provision/confirm the wildcard certificate; inspect provider state until active; apply dedicated wildcard DNS/route; deploy/update Platform/shared ingress config for the new grammar; prove one canonical HTTPS preview; remove old preview-only broad wildcard routing; re-plan to convergence.

Temporary development preview interruption is acceptable.

Do not keep a dual hostname compatibility window after acceptance.

## Milestone 3 — real HTTP/HMR/security acceptance

Run exact development cloud acceptance for two Projects, negative host matrix, cookie/token isolation and HMR.

Then Task 261 can use:

~~~text
dashboard frame-src https://*.preview.vibeeasy.dev
exact selected-Project host validator
preview frame-ancestors exact dashboard origin
~~~

# Verification ladder

Focused deterministic:

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/config test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm docs:check
tofu fmt -check -recursive infra
git diff --check
~~~

Repository gate:

~~~bash
corepack pnpm check
~~~

Provider/development:

~~~text
reviewed development OpenTofu plan
certificate entitlement/status inspection
development apply
second empty plan
DNS/TLS route smoke
preview HTTP/assets/HMR cloud suite
control-panel preview cloud suite if applicable
~~~

Do not deploy production.

# Documentation impact

Update active docs to describe:

~~~text
preview domain = preview.vibeeasy.dev
canonical host = prj-<payload>.preview.vibeeasy.dev
public Project ID mapping = prj_<payload> ↔ prj-<payload>
ACM wildcard TLS requirement
dedicated wildcard DNS/route ownership
old p-*.vibeeasy.dev architecture retired
~~~

Task 140 remains historical completion evidence. Add only a concise note that Task 270 supersedes its hostname architecture; do not rewrite its old acceptance record.

# Acceptance criteria

- [x] canonical development/test Project preview hostname is prj-<payload>.preview.vibeeasy.dev;
- [x] hostname maps reversibly and canonically to public Project ID prj_<payload>;
- [x] malformed/old/arbitrary preview labels fail closed;
- [x] ACM entitlement is confirmed and one active advanced wildcard certificate covers *.preview.vibeeasy.dev;
- [x] dedicated proxied wildcard DNS and Worker Route are declaratively owned;
- [x] old p-<payload>.vibeeasy.dev grammar is rejected and no compatibility fallback remains;
- [x] old broad *.vibeeasy.dev preview routing/resources are removed when no non-preview owner remains;
- [x] Auth/API/dashboard exact routes remain unchanged; removal of shared development application ingress is explicitly operator-authorized, with dedicated Live routing assigned to Task 271;
- [x] real HTTPS/TLS, bootstrap cookie, assets, SPA and HMR pass on the new hostname for at least two Projects;
- [x] cross-Project isolation and negative-host tests pass;
- [x] post-apply OpenTofu plan is clean;
- [x] Task 261 preview prerequisite is complete with frame-src https://*.preview.vibeeasy.dev; Task 261 remains blocked on Task 271;
- [x] full deterministic gate passes.

# Stop condition

Stop when the dedicated preview namespace is the only active development/test Project-preview hostname family and Task 261 can embed it without full dashboard reloads.

# Non-goals

~~~text
No Task-261 iframe implementation
No production app-domain migration
No production preview-domain decision
No per-Project DNS/certificates
No Total TLS rollout
No preview auth redesign
No custom-domain product feature
~~~

# Completion report

Append:

~~~text
Cloudflare/Sandbox docs revalidated:
Pinned provider schema:
ACM entitlement:
Certificate resource/settings:
Certificate active evidence:
Final hostname grammar:
Project-ID mapping:
Typed config:
OpenTofu first plan:
DNS/Worker Route cutover:
Old broad route cleanup:
Post-apply empty plan:
Real preview hostname(s):
TLS evidence:
Bootstrap/cookie evidence:
HTML/assets/SPA/HMR evidence:
Negative-host evidence:
Cross-Project isolation:
Deterministic tests:
Cloud tests:
Docs/tasks updated:
Deviations:
Manual billing/provider action required:
Follow-ups intentionally not done:
- Task 261 iframe implementation
~~~
## Implementation evidence — 2026-10-06

- Research: current [Sandbox separate-hostname guidance](https://developers.cloudflare.com/sandbox/previews/serve-previews-on-their-own-hostnames/) recommends proxied wildcard DNS and direct `getTcpPort` forwarding. The pinned Sandbox 1.0.0 ProjectSandbox already uses this mechanism; `exposePort` and a provider base hostname have no runtime role.
- Pinned provider: cloudflare/cloudflare 5.23.0 schema/source supports advanced packs, apex + wildcard host sets, create/delete/import and computed status. [Pinned resource documentation](https://raw.githubusercontent.com/cloudflare/terraform-provider-cloudflare/v5.23.0/docs/resources/certificate_pack.md) warns that packs cannot update in place. Google/TXT/90 days matches the current [CA constraints](https://developers.cloudflare.com/ssl/reference/certificate-authorities/). Rotation requires explicit active-first two-phase ownership; create-before-destroy is only the creation ordering primitive.
- ACM entitlement: exact zone quota returned 100 allocated, 4 used before creation. Certificate creation succeeded with the existing dev_ops token; no additional permission was needed. Required zone permission is SSL and Certificates Edit. Subscription inspection returned 403, but subscription access is unnecessary to inspect quota/create the certificate.
- Certificate `26696690-7312-45a1-8615-73f0dcec3fd2`: created once via certificate-only OpenTofu plan; observed initializing → pending_validation → active through exact read-only API inspection. Hosts are `vibeeasy.dev`, `*.preview.vibeeasy.dev`; Google/TXT/90 days. No blind repeated create, Total TLS or per-Project resources.
- Reviewed development plan: replaces first-level A wildcard with dedicated proxied AAAA `100::`, updates route to `*.preview.vibeeasy.dev/*`, removes old apex preview Custom Domain and nine old no-script exclusions. Existing Auth/API/dashboard exact domains and other platform resources are unchanged. Apply: one DNS addition, one route change, eleven old resource removals. Second plan reports no changes.
- Direct human scope correction: remove all legacy preview routing/fallbacks, permit development breakage, and operate only on development infrastructure. The first-level wildcard had also served deployed applications; it is removed as explicitly requested rather than retained. Dispatch/public application-host contracts remain unchanged, but first-level development application ingress now requires separate provisioning before hosted production-path acceptance. No production-environment plan/apply/publication was performed.
- Canonical development/test host is `prj-<payload>.preview.vibeeasy.dev`; typed `previewDomain` projects as `PREVIEW_BASE_HOST`. No SANDBOX_HOSTNAME coordinate, p-prefix parser, shared-host issuer/router, v1 token or legacy-cookie authorization remains. Current v2 Project/purpose/signature/expiry and host-only bootstrap cookie semantics remain.
- Real random canonical Project host: DNS resolution, TLS 1.3 with the exact wildcard SAN and fail-closed unissued-host HTTP response passed. Random, legacy-prefix, underscore and invalid-ID namespace labels returned 404. This is ingress/TLS proof, not yet real application/HMR acceptance.
- Focused contracts 52/52, config 30/30, Platform preview 38/38, readiness/security 32/32, dashboard 112/112, ingress 5/5, hydration/PostgreSQL 21/21 and AX 15/15 passed. Infrastructure mock tests 3/3 and development validate passed with pinned provider.
- Initial full checks exposed retained shared-host readiness/URL fixtures. Fixtures now use the actual canonical router/builder; no product test or assertion was weakened. The corrected full deterministic gate passed: 26 tasks, 1,579 tests.
- Docs impact: architecture, configuration, infrastructure, resource naming, testing, local setup, infra runbook and Task 261 coordinate assumptions updated; Task 140 evidence remains historical.

## Closeout — 2026-10-06

- Matching development publication completed for Auth, Platform, Dispatch, preview ingress and dashboard. Production-environment infrastructure/publication was excluded. Final development OpenTofu plan returned no changes; exact API inspection confirmed the active certificate, dedicated wildcard DNS/route and canonical Platform/ingress variables. Auth/API readiness and dashboard HTTP checks passed.
- Real-cloud run finished naturally without interruption on operator instruction, including owned fixture cleanup. The two-Project preview test passed: distinct canonical origins, signed bootstrap, host-only cookies, clean redirects, HTML/assets/SPA, same-origin WebSockets, persistent-page HMR and cross-Project capability/source isolation. Both Project cleanup worlds completed through their awaited finally paths.
- The dashboard cloud test failed before opening preview on its stale `Production status is unavailable` expectation; its explicit CLOUD_CLEANUP receipt was emitted. The suite also still expects Open Preview to call workspace.ensure, contrary to Task 248's warm-only preview-url contract. Preserve that first failure; update the fixture to real agent-started compute/current dashboard semantics during Task 271 acceptance. The combined cloud command exited 1 (one passed, one failed), not an aggregate acceptance pass.
- The operator explicitly directed skipping further acceptance because Task 271 must repeat it, and letting the in-flight run finish cleanup. Remaining dashboard acceptance is deferred, not passed; no further acceptance run or timeout/retry change was made.
- Full deterministic gate passed (26 tasks, 1,579 tests). An earlier unchanged production Workflow integration poll failed with status running instead of errored at its default 1,000ms bound; the unchanged isolated case and subsequent normal full gate passed. Cause remains unclassified; no timeout/retry/scheduling policy was changed. Final configuration inventory metadata checks passed after the gate.
- Provider permission/billing action: none needed. Existing Cloudflare token successfully performed certificate/DNS/route provisioning and Worker publication. Certificate management requires Zone → SSL and Certificates → Edit scoped to vibeeasy.dev; existing token already had it.
- Follow-ups: Task 271 owns dedicated Live ingress and combined Working/Live acceptance; Task 261 owns the iframe. Task 270 introduces no iframe or production-environment deployment.
