# Task 271 — Dedicated Live App Namespace and Legacy Production URL Cutover

**Status:** Complete — dedicated development Live namespace deployed; deterministic, Working/dashboard and real release acceptance passed with verified cleanup.

**Priority:** P0

**Depends on:** completed [270 — Dedicated Preview Namespace, TLS, and Hostname Cutover](270-dedicated-preview-namespace-tls-cutover.md), the existing KV-backed Dispatch serving path from Tasks 255/98, and the deployed development Workers-for-Platforms namespace.

**Successor:** [261 — Secure Embedded Working-App Viewer](261-secure-embedded-working-app-viewer.md).

## Task-size gate — explicit unsplittable migration exception

This task intentionally spans the canonical production hostname contract, typed environment configuration, Cloudflare TLS/DNS/Worker routing, the small development ingress boundary, and real-cloud acceptance because they form one public-origin cutover.

Splitting the migration would create invalid or misleading mixed states such as:

~~~text
new Live URL emitted before *.apps.vibeeasy.dev is routable
new apps wildcard routed before deep-wildcard TLS is active
Dispatch accepting the new host while Platform still publishes the old URL
legacy first-level production routing retained after the dedicated apps namespace works
apps/preview continuing to own production routing after edge traffic moved directly to Dispatch
~~~

The repository unsplittable-migration exception applies:

~~~text
[x] one dominant outcome:
    all canonical Live application URLs use the dedicated apps namespace
    and route directly to Dispatch

[x] one atomic invariant:
    URL builder/parser + EnvironmentConfig + TLS + DNS + Worker Route + Dispatch
    all describe the same exact production-application hostname family

[x] no live-customer backward-compatibility requirement
[x] no redirect or dual-host compatibility window
[x] temporary development Live-app interruption during cutover is acceptable
[x] <=3 milestones
[x] one primary failure/recovery model:
    certificate/route changes are inspect-first and the new path must be proven
    before obsolete provider resources are removed
[x] one coordinated reviewable migration diff
~~~

Do not split this into old/new compatibility phases. The explicit product decision is a clean cutover with no legacy production URL retained.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Post-270 inspection confirms the broad first-level DNS/route and nine protection exclusions are already removed. The independent preview ingress production branch remains until Task 271 publication. The pre-271 builder/config below are historical starting-state context, not the supported final hostname contract.

Current pre-271 production application URL path is:

~~~text
public Project ID
prj_<26-character canonical payload>

packages/config EnvironmentConfig.appsDomain
development/test = vibeeasy.dev
production       = vibeeasy.com
local            = apps.localhost

packages/contracts/src/production.ts
productionApplicationUrl(projectId, appsDomain)
→ https://<literal public Project ID>.<appsDomain>

projectIdFromProductionHost(hostname, appsDomain)
→ parse first label as literal public Project ID

Platform production observation
→ production_url

browser/client
→ public production hostname

development edge
→ broad first-level *.vibeeasy.dev DNS + Worker Route
→ apps/preview shared ingress
→ production-host classifier
→ DISPATCH service binding
→ apps/dispatch
→ PRODUCTION_ROUTES KV
→ exact immutable Workers-for-Platforms candidate
~~~

Current authoritative files include:

~~~text
packages/contracts/src/production.ts
packages/contracts/tests/production.test.ts

packages/config/src/environments.ts
packages/config/src/contract.ts
packages/config/tests/environments.test.ts
packages/config/tests/projections.test.ts

apps/dispatch/src/index.ts
apps/dispatch/tests/index.test.ts
apps/dispatch/scripts/wrangler-config.ts

apps/preview/src/index.ts
apps/preview/wrangler.jsonc
apps/preview/scripts/wrangler-config.ts

scripts/deploy-platform.ts

infra/modules/cloudflare-platform/**
infra/environments/development/**
infra/environments/production/**

tests/cloud/production-release.cloud.test.ts

docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
infra/README.md
~~~

Post-Task-270 paths may differ. Re-read actual current files before editing and preserve the landed preview namespace architecture.

## B. Target Live hostname contract — locked

Public Project IDs remain unchanged:

~~~text
prj_<26-character canonical payload>
~~~

The DNS-safe Project label is:

~~~text
prj-<same 26-character payload>
~~~

The mapping is direct and reversible:

~~~text
prj_<payload>
↕ replace only the fixed separator
prj-<payload>
~~~

Canonical Live application namespaces:

~~~text
local:
prj-<payload>.apps.localhost

development/test:
prj-<payload>.apps.vibeeasy.dev

production configuration:
prj-<payload>.apps.vibeeasy.com
~~~

Do not put the literal underscore-containing public Project ID into DNS.

Do not hash, encode, truncate, slugify, randomize or otherwise transform the payload.

### Canonical production-host parser

The production-host parser must require:

~~~text
exactly one Project label
+ exact configured appsDomain

Project label exactly:
prj- + 26 canonical Project payload characters

reconstruct:
prj_ + payload

then canonical parseProjectId()/parseId("project", ...)
then re-render the canonical host
then require exact equality
~~~

Reject at least:

~~~text
prj_<payload>.vibeeasy.dev
prj-<payload>.vibeeasy.dev
prj_<payload>.apps.vibeeasy.dev
p-<payload>.apps.vibeeasy.dev
project-<payload>.apps.vibeeasy.dev
sub.prj-<payload>.apps.vibeeasy.dev
prj-<payload>.preview.vibeeasy.dev
random.apps.vibeeasy.dev
uppercase/noncanonical payload
trailing-dot host
wrong apps domain
wrong public-ID prefix
~~~

The old first-level production hostname is not an alias. It must fail closed.

## C. Target development serving topology — locked

After Task 270, Working and Live traffic must have separate dedicated namespaces:

~~~text
Working · Private

*.preview.vibeeasy.dev
        │
        ▼
preview ingress
        │
        ▼
Platform / exact Project development runtime


Live · Public

*.apps.vibeeasy.dev
        │
        ▼
Dispatch
        │
        ▼
PRODUCTION_ROUTES KV
        │
        ▼
exact immutable WfP candidate
~~~

Development Live traffic must route directly to the existing Dispatch Worker.

It must not transit:

~~~text
apps/preview
Platform
PostgreSQL
Sandbox
dashboard
~~~

This does not change Dispatch's business/serving semantics:

~~~text
canonical Project identity
→ one PRODUCTION_ROUTES KV read using the existing cache policy
→ strict ProductionRoute parse
→ exact immutable candidate
→ candidate.fetch(request)
~~~

Do not add another routing store, cache, Durable Object, service, proxy or hostname registry.

## D. Legacy production URL removal — locked

There is no backward compatibility requirement.

After successful cutover, remove every active production-only owner of the old first-level path.

Expected removals, subject to inspection of post-270 main:

~~~text
old first-level production host grammar:
prj_<payload>.vibeeasy.dev

any active first-level variant that bypasses the canonical prj-<payload>.apps... grammar

broad *.vibeeasy.dev DNS/Worker Route
when Task 271 proves it has no remaining non-legacy owner

apps/preview production-host classifier/branch

apps/preview → DISPATCH service binding
when no remaining preview responsibility needs it

apps/preview APPS_DOMAIN projection
when no remaining preview responsibility needs it

reserved no-script exclusions whose only remaining purpose was protecting
service hosts from the broad first-level wildcard
~~~

Do not preserve:

~~~text
301/302 redirect from old Live URL
dual DNS
dual Worker Routes
dual parser grammar
compatibility flag
legacy/new union in contracts
fallback from new apps host to old ingress
temporary old URL support
~~~

Historical completed-task evidence may retain the old hostname when it is clearly a historical acceptance record. Active architecture/configuration/tests must not describe the legacy URL as supported.

## E. TLS design — Advanced Certificate Manager

Task 270 established Advanced Certificate Manager for the dedicated preview namespace. Task 271 inspected the exact pack and provider state before planning its replacement.

For the vibeeasy.dev zone, the desired active advanced-certificate host set after Task 271 includes:

~~~text
vibeeasy.dev
*.preview.vibeeasy.dev
*.apps.vibeeasy.dev
~~~

Cloudflare currently documents that Advanced Certificate Manager:

~~~text
- supports deep/multi-level subdomains;
- allows up to 50 hosts per advanced certificate;
- requires the zone apex among those hosts;
- requires an explicit wildcard for each wildcard level.
~~~

Official:
https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/

Advanced certificate packs cannot be updated in place. Cloudflare's documented rotation model is:

~~~text
create replacement pack with desired hostnames
→ wait until replacement is Active
→ only then remove the old pack
~~~

Official:
https://developers.cloudflare.com/ssl/reference/certificate-rotation/

Therefore:

~~~text
if Task 270's active pack already covers *.apps.vibeeasy.dev
→ reuse it; do not churn certificates

if Task 270's active pack does not cover *.apps.vibeeasy.dev
→ create the replacement pack with apex + preview wildcard + apps wildcard
→ inspect until Active
→ prove both Working and Live TLS
→ retire the superseded pack only after coverage is proven
~~~

Do not:

~~~text
delete preview TLS coverage during rotation
disable Universal SSL
enable Total TLS as a substitute for the deterministic apps wildcard
create one certificate per Project
treat pending/validation as Active
sleep blindly for certificate issuance
blindly repeat a certificate create after an unknown provider response
~~~

The vibeeasy.com production zone is a separate certificate scope. This task changes the canonical production environment hostname configuration to apps.vibeeasy.com, but it does not authorize a production-zone apply or production deployment. A future production-provider rollout must establish matching deep-wildcard TLS before serving that zone.

## F. DNS and Worker Route ownership

Development target:

~~~text
proxied wildcard DNS:
*.apps.vibeeasy.dev

Worker Route:
*.apps.vibeeasy.dev/*
→ current canonical development Dispatch Worker
~~~

Cloudflare Workers Routes require a proxied DNS record for the hostname family.

Cloudflare for Platforms currently recommends wildcard/subdomain routing through a dynamic dispatch Worker.

Official:
https://developers.cloudflare.com/workers/configuration/routing/routes/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/hostname-routing/

Reuse the repository's post-270 DNS placeholder convention when it remains current and supported. Do not introduce a second placeholder convention.

Do not rename the Dispatch Worker or dispatch namespace as part of this task merely to make the route prettier. Route to the current canonical deployed Dispatch script established by repository configuration.

The apps.vibeeasy.dev namespace apex is not a customer Project URL and does not need a user-facing application page.

## G. Configuration ownership

appsDomain is an environment/provider hostname coordinate and remains owned by EnvironmentConfig / CONFIG_CONTRACT.

Target values:

~~~text
local       = apps.localhost
development = apps.vibeeasy.dev
test        = apps.vibeeasy.dev
production  = apps.vibeeasy.com
~~~

VIBEEASY_APPS_DOMAIN remains the generated deployment projection used by the owners that genuinely need the Live namespace.

After removing production classification from apps/preview, remove the preview destination from the config contract if it has no remaining consumer.

Do not add an ambient override or another apps-domain environment variable.

The fixed prj- DNS label prefix is a correctness invariant in the production hostname contract, not an operator-tunable setting.

## H. Public/product contract ownership

The public production URL is derived product output, not provider identity.

Preserve:

~~~text
Project public ID = prj_<payload>
deployment public ID = dep_<payload>
ProductionResource production_url field semantics
Workers KV Project key = projects/<canonical public Project ID>
ProductionRoute project field = canonical public Project ID
immutable candidate naming
~~~

Only the public hostname representation changes.

Do not change:

~~~text
Project IDs
database IDs
deployment IDs
KV route keys
ProductionRoute JSON schema/version
candidate script names
activation generations
deployment status/step semantics
~~~

No PostgreSQL migration is expected.

## I. State, race, retry and unknown-outcome model

Application routing itself remains read-only at request time.

The mutable provider operations in this task are infrastructure/certificate changes.

Use inspect-first semantics:

~~~text
certificate create/rotation unknown
→ inspect certificate packs/state
→ do not blindly create another pack

DNS/Worker Route apply unknown
→ refresh provider/OpenTofu state and plan
→ reconcile exact intended resource
→ do not create a parallel route

Worker deployment response unknown
→ inspect deployed version/configuration before retry
~~~

Do not create application-level retries, fallback routing, or compatibility behavior to mask an uncertain infrastructure cutover.

## J. Security/trust boundary

The hostname is untrusted request input.

Dispatch must derive a Project ID only from the strict canonical host parser before reading the Project's KV route.

Malformed/random sibling hosts under *.apps.vibeeasy.dev must fail closed before a candidate lookup where practical.

Do not:

~~~text
treat wildcard DNS success as Project authorization
route arbitrary apps labels to latest
fall back to another Project/candidate
contact Platform to resolve a hostname
log raw customer request content to diagnose host parsing
~~~

---

# Prohibited shortcut implementations

Do not:

~~~text
keep the old production URL as an alias
redirect old → new
support both prj_ and prj- host labels
leave production classification in apps/preview after direct Dispatch routing works
keep broad *.vibeeasy.dev routing just in case
route Live traffic through Platform
add a hostname lookup table
derive host identity from mutable Project names/slugs
change ProductionRoute/KV activation semantics
rename Dispatch/dispatch namespace without an independent requirement
enable Total TLS instead of the explicit wildcard certificate
apply production vibeeasy.com infrastructure
add retry loops for certificate/DNS/route uncertainty
~~~

---

# Goal

Move Live applications to one dedicated, DNS-safe, reversible apps namespace and remove the legacy first-level production URL/routing path completely.

The resulting primary product model is:

~~~text
Your app
├── Working · Private
│   └── prj-<payload>.preview.vibeeasy.dev
└── Live · Public
    └── prj-<payload>.apps.vibeeasy.dev
~~~

with the same Live grammar reserved for production:

~~~text
prj-<payload>.apps.vibeeasy.com
~~~

## Why now

Task 270 separates Working previews into *.preview.vibeeasy.dev and establishes Advanced Certificate Manager for deep wildcard TLS.

The existing Live path still carries legacy design debt:

~~~text
literal underscore-containing Project ID in hostname
+
first-level wildcard routing shared with the old preview ingress
+
apps/preview production classifier
~~~

With no external users requiring compatibility, this is the narrow point to converge on a dedicated Live namespace before Task 261 and the Working/Live dashboard redesign make these URLs visible as the stable product model.

# Required context

Read current main after Task 270 completes:

~~~text
AGENTS.md
docs/task-authoring.md
tasks/TEMPLATE.md

docs/project-vocabulary.md
docs/code-architecture.md
docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md

tasks/255-workers-kv-production-routing-cutover.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/270-dedicated-preview-namespace-tls-cutover.md
tasks/261-secure-embedded-working-app-viewer.md

packages/contracts/src/ids.ts
packages/contracts/src/production.ts
packages/contracts/tests/production.test.ts

packages/config/src/environments.ts
packages/config/src/contract.ts

apps/dispatch/src/index.ts
apps/dispatch/scripts/wrangler-config.ts
apps/dispatch/tests/index.test.ts

apps/preview/**
scripts/deploy-platform.ts

infra/modules/cloudflare-platform/**
infra/environments/development/**
infra/environments/production/**

tests/cloud/production-release.cloud.test.ts
~~~

Do not copy pre-270 assumptions forward if Task 270 has already replaced the relevant preview/TLS infrastructure.

# Locked decisions

~~~text
public Project ID stays prj_<payload>

Live DNS label is prj-<same payload>

development/test Live namespace = apps.vibeeasy.dev
production Live namespace = apps.vibeeasy.com
local Live namespace = apps.localhost

development Live route goes directly to Dispatch

no old first-level production URL
no redirect
no alias
no dual parser/routing
no compatibility flag

KV/Dispatch/WfP activation semantics stay unchanged

Advanced Certificate Manager remains the deep-wildcard TLS mechanism
for vibeeasy.dev

Task 271 may rotate/replace the post-270 ACM pack when required to add
*.apps.vibeeasy.dev, but must preserve *.preview.vibeeasy.dev coverage

no production vibeeasy.com apply/deployment
~~~

# Scope

## Expected to change

Exact post-270 paths must be refreshed, but expected owners are:

~~~text
packages/contracts/src/production.ts
packages/contracts/tests/production.test.ts

packages/config/src/environments.ts
packages/config/src/contract.ts
config/environment/projection tests

apps/dispatch tests/config only as required by the new canonical host contract

apps/preview production-routing branch/binding/config removal

scripts/deploy-platform.ts only where the preview Worker still receives
production-only configuration/bindings

infra/modules/cloudflare-platform/**
infra/environments/development/**
infra infrastructure tests/outputs required by dedicated apps routing/TLS

tests/cloud/production-release.cloud.test.ts or the smallest existing
real release/route acceptance that proves the new public URL

docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
infra/README.md
active task/queue documentation when completion evidence is recorded
~~~

## May change if required

~~~text
provider/certificate inspection helper used by Task 270
production URL fixtures in Platform/control-panel tests
generated Wrangler configuration assertions
cloud-test safe diagnostics for exact host/TLS/routing proof
post-270 preview infrastructure tests when broad-route ownership changes
~~~

## Do not change

~~~text
Task 270 historical implementation/completion record
preview hostname grammar established by Task 270
Task 261 iframe implementation
Project/deployment public ID formats
ProductionRoute schema/version
Workers KV key format
KV activation algorithm/cache TTL
WfP candidate naming/publication
production D1/migrations
Workflow sequencing/retry semantics
dashboard Working/Live presentation
custom customer domains
Sentry
production vibeeasy.com infrastructure/provider state
~~~

# External research questions — re-check before coding

Record current official source + pinned-provider/runtime consequence for:

~~~text
1. What exact ACM pack exists after Task 270 and which SANs are Active?
2. Does pinned cloudflare/cloudflare 5.23.0 support the required create-before-destroy
   certificate rotation safely for the post-270 resource shape?
3. Does the current Cloudflare API/provider still require replacement rather than
   in-place hostname mutation for an advanced certificate pack?
4. Is [vibeeasy.dev, *.preview.vibeeasy.dev, *.apps.vibeeasy.dev] accepted by
   the current API/CA settings used by Task 270?
5. What exact proxied wildcard DNS placeholder convention did Task 270 land?
6. Can *.apps.vibeeasy.dev/* route directly to the deployed Dispatch Worker
   with the current Worker Route/provider schema?
7. Which broad *.vibeeasy.dev DNS/route/reserved exclusions remain after Task 270,
   and which have no owner once Live moves to *.apps.vibeeasy.dev?
8. Which production-specific bindings/config remain in apps/preview after Task 270?
9. Does any active client/test/doc still construct prj_<payload>.vibeeasy.dev
   or another first-level production host?
~~~

Do not infer provider ownership from resource names alone.

# Engineering proof obligations

## A. Canonical host contract

Prove:

~~~text
Project ID:
prj_<payload>

productionApplicationUrl(..., apps.vibeeasy.dev)
→ https://prj-<payload>.apps.vibeeasy.dev

parse canonical host
→ exact original Project ID

render(parse(host))
→ exact same lowercase host
~~~

Negative matrix includes all old, malformed, nested and foreign variants listed above.

## B. Typed configuration

Prove:

~~~text
development/test appsDomain = apps.vibeeasy.dev
production appsDomain = apps.vibeeasy.com
local appsDomain = apps.localhost

VIBEEASY_APPS_DOMAIN projects only to current legitimate owners
preview Worker receives no production-only apps-domain setting after its
production branch is removed
~~~

No handwritten duplicate hostname constants.

## C. Infrastructure plan

The reviewed development OpenTofu plan must show only the intended convergence from post-270 state.

Expected final state:

~~~text
active ACM coverage:
vibeeasy.dev
*.preview.vibeeasy.dev
*.apps.vibeeasy.dev

proxied DNS:
*.preview.vibeeasy.dev
*.apps.vibeeasy.dev

Worker Routes:
*.preview.vibeeasy.dev/* → preview ingress
*.apps.vibeeasy.dev/*    → Dispatch

old broad first-level production DNS/route:
absent when no other legitimate owner remains
~~~

Unrelated exact auth/API/dashboard resources, preview routing, KV, dispatch namespace, Hyperdrive, R2, D1 and production candidates remain unchanged.

## D. Certificate rotation / TLS

If the Task-270 pack lacks the apps wildcard:

~~~text
replacement pack created
→ replacement reaches Active
→ real TLS for Working still passes
→ real TLS for Live passes
→ superseded pack removed
~~~

If the Task-270 pack already has the apps wildcard, record that and perform no replacement.

A dashboard/API status alone is not TLS proof.

## E. Direct Live serving path

For at least one real development Project with a successful active deployment prove:

~~~text
production.inspect returns:
https://prj-<payload>.apps.vibeeasy.dev

DNS resolves
TLS succeeds
HTTP/HTML/assets/API reach the active WfP candidate through Dispatch
existing production D1 data remains intact
subsequent successful deployment keeps the same stable public URL
and changes only the active candidate behind the route
~~~

Do not create or migrate production data merely for the hostname cutover beyond the smallest existing acceptance fixture.

## F. Preview/Live separation

Prove:

~~~text
Working host
prj-<payload>.preview.vibeeasy.dev
→ preview ingress / Platform path

Live host
prj-<payload>.apps.vibeeasy.dev
→ Dispatch path

neither host is accepted by the other's canonical parser
~~~

Removing the production branch from apps/preview must not regress Working HTTP/assets/HMR.

## G. Legacy removal

After cutover:

~~~text
old prj_<payload>.vibeeasy.dev no longer serves the application
old first-level production grammar rejected by contracts
no redirect/alias/fallback
apps/preview has no production classification/Dispatch forwarding
broad first-level route/DNS removed if no current owner remains
production-only reserved exclusions removed when obsolete
no active config/tests/docs construct the legacy URL
~~~

Repository search must distinguish legitimate historical completion evidence from active architecture.

## H. Provider convergence

After apply/deploy/proof:

~~~text
refresh provider/OpenTofu state
second development plan = empty
exact new DNS/route/certificate identities recorded
no duplicate certificate packs left unless a provider-documented overlap is
temporarily required during the same rotation and removed before completion
~~~

# Implementation playbook

## Milestone 1 — contract/config + post-270 provider plan

Refresh main after Task 270.

Implement the canonical prj-<payload>.apps.<zone> builder/parser and typed apps-domain coordinates. Remove preview's production-only config ownership in code/config where the post-270 architecture permits it.

Inspect the exact ACM/DNS/Worker Route state and produce a reviewed development plan.

Gate:

~~~text
contracts/config/dispatch focused tests green
negative host matrix green
tofu fmt/validate/test green
reviewed plan contains only intended resources
Task-270 preview namespace remains unchanged
~~~

## Milestone 2 — certificate-first Live cutover and legacy removal

When required, rotate the ACM pack using create-active-retire ordering.

Then establish:

~~~text
*.apps.vibeeasy.dev DNS
*.apps.vibeeasy.dev/* → Dispatch
matching Platform/Dispatch appsDomain config
~~~

Publish the required development Worker/config changes once.

Prove the new Live hostname before removing the obsolete first-level production route and production forwarding from apps/preview.

Because there are no users requiring compatibility, do not preserve the old URL after the new route is accepted.

Unknown provider/deploy result:

~~~text
stop mutation
inspect exact state/version
reconcile
do not blindly repeat
~~~

## Milestone 3 — real Live/Working acceptance + convergence

Task 270 acceptance handoff (2026-10-06): its two-Project Working HTTP/assets/SPA/HMR and isolation cloud test passed. The dashboard cloud test failed on a stale `Production status is unavailable` expectation and still expects Open Preview to call workspace.ensure, contrary to the implemented warm-only Task-248 contract. Its owned cleanup completed. The operator deferred further acceptance to this task. Correct that fixture using real agent-started workspace readiness and the current preview-url endpoint before running dashboard acceptance; preserve the prior failure evidence and do not weaken product assertions or increase timeouts.

Run the smallest existing real development release/route acceptance that proves the new public Live URL, stable active deployment/data behavior and direct Dispatch routing.

Re-run Working preview HTTP/assets/HMR acceptance after ingress cleanup.

Then:

~~~text
verify old production URL is dead
verify no active legacy hostname references remain
verify post-apply OpenTofu plan is empty
update active architecture/configuration docs
record exact provider/cloud evidence
~~~

# Verification ladder

Focused deterministic:

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/config test
corepack pnpm --filter @vibeeasy/dispatch test
corepack pnpm --filter @vibeeasy/dispatch typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm docs:check
tofu fmt -check -recursive infra
git diff --check
~~~

Use the exact post-270 infrastructure test commands/scripts documented in the repository rather than inventing another runner.

Repository gate:

~~~bash
corepack pnpm check
~~~

Provider/development:

~~~text
current ACM/DNS/routes inspection
reviewed development OpenTofu plan
ACM replacement only if required
certificate Active proof
development apply
matching Worker publication
new Live HTTPS/route acceptance
Working preview HTTP/assets/HMR regression
legacy-host negative proof
second empty OpenTofu plan
owned fixture cleanup
~~~

Do not deploy production.

# Documentation impact

Update active documentation to describe:

~~~text
Working = prj-<payload>.preview.vibeeasy.dev
Live    = prj-<payload>.apps.vibeeasy.dev

production environment canonical Live namespace = apps.vibeeasy.com

public Project ID remains prj_<payload>
DNS representation uses prj-<payload>

Live routes directly to Dispatch
preview ingress no longer classifies/forwards production hosts
legacy first-level production URL is unsupported
~~~

Do not rewrite historical completed-task evidence merely to erase the old hostname from history.

# Acceptance criteria

- [x] canonical Live hostname is prj-<payload>.apps.vibeeasy.dev in development/test and maps reversibly to public Project ID prj_<payload>;
- [x] production environment configuration uses apps.vibeeasy.com with the same DNS-safe Project-label grammar, without applying production infrastructure;
- [x] the literal underscore-containing Project ID is never emitted as a DNS hostname label;
- [x] old first-level production hostname grammar is rejected with no redirect, alias, parser fallback or compatibility flag;
- [x] *.apps.vibeeasy.dev has active deep-wildcard TLS coverage while *.preview.vibeeasy.dev coverage remains intact;
- [x] *.apps.vibeeasy.dev uses proxied wildcard DNS and routes directly to the current development Dispatch Worker;
- [x] apps/preview no longer owns production-host classification/Dispatch forwarding once direct routing is live;
- [x] broad first-level wildcard routing/DNS and its protection exclusions are removed when post-270/provider inspection proves they have no remaining legitimate owner;
- [x] existing KV routing, activation, WfP candidate and production D1 semantics remain unchanged;
- [x] a real active development deployment serves through the new Live URL, retains production data, and preserves the stable URL across a later successful release;
- [x] Working preview HTTP/assets/HMR still pass on *.preview.vibeeasy.dev;
- [x] malformed/random/cross-namespace hosts fail closed;
- [x] post-apply development OpenTofu plan is clean;
- [x] full deterministic repository gate passes.

# Stop condition

Stop when the dedicated *.apps.vibeeasy.dev namespace is the only supported development Live hostname family, it routes directly to Dispatch with active TLS, and the old first-level production URL/routing path has been removed completely.

Do not continue into iframe/UI work, custom domains, production-zone rollout, deployment redesign or unrelated infrastructure cleanup.

# Non-goals

~~~text
No backward compatibility
No old-URL redirect
No custom customer domains
No Task-261 iframe implementation
No Working/preview namespace redesign
No production vibeeasy.com provider apply
No production deployment
No KV/activation redesign
No WfP candidate naming change
No D1 migration/change
No Dispatch rename
No generic routing abstraction
No Total TLS rollout
~~~

# Completion report

Append:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- hostname invariant:
- config/constant ownership:
- Dispatch path preserved:
- shortcuts explicitly avoided:

Post-270 starting state:
Task-270 preview hostname:
Task-270 ACM pack/hosts:
Broad first-level resources still present:

Final Live hostname grammar:
Project-ID mapping:
Development appsDomain:
Production appsDomain:

ACM research:
Pinned provider schema:
Certificate action:
Certificate Active evidence:
Working TLS preserved:
Live TLS evidence:

DNS/Worker Route cutover:
Direct Dispatch evidence:
Legacy first-level resources removed:
apps/preview production branch removed:

Production URL/API evidence:
Stable URL across release:
Production D1/data evidence:
Working preview/HMR regression:

OpenTofu first plan:
Post-apply empty plan:

Deterministic tests:
Cloud/provider tests:
Docs updated:
Historical legacy references intentionally retained:
Deviations:
Manual provider/billing action required:
Follow-ups intentionally not done:
- Task 261 secure embedded Working-app viewer
- production vibeeasy.com provider rollout
~~~

## Implementation evidence — 2026-10-06

- Authoritative path reused: shared production builder/parser → EnvironmentConfig → existing Platform deployment observation and tiny Dispatch KV/candidate path. No database migration, route-key/schema/activation changes, provider rename or compatibility path.
- Research: current [ACM rotation guidance](https://developers.cloudflare.com/ssl/reference/certificate-rotation/) requires replacement/create/Active/delete; the [pinned 5.23.0 schema](https://raw.githubusercontent.com/cloudflare/terraform-provider-cloudflare/v5.23.0/internal/services/certificate_pack/schema.go) lacks the newer documented wait_for_active_status field. Separate resource addresses and explicit Active/TLS gates are used. [WfP subdomain routing](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/hostname-routing/) supports proxied wildcard DNS pointing directly to Dispatch. Task-270 AAAA 100:: convention is reused.
- Starting provider state: pack 26696690-7312-45a1-8615-73f0dcec3fd2 active with apex + preview wildcard; preview DNS 8b2e80b4f77d51412d4798d593a8820d and route f902542ca776410486b44ae95254dcfc unchanged. Broad wildcard and exclusions absent. Unrelated exact-domain packs/Universal SSL remain provider-owned.
- Reviewed initial plan: three additions (replacement pack, apps DNS, apps route), zero changes/deletions. Certificate-only reviewed plan applied once: new pack 6fd5b869-699c-4674-b000-79e65b585d85; initial status initializing, subsequent exact GET pending_validation. Old pack retained until replacement Active and both real TLS paths pass.
- Focused contracts 52/52, config 31/31 (before additional ownership assertion), Dispatch 12/12 and typecheck, preview ingress 6/6, infrastructure mock tests 5/5 and development validate passed. Cloud tooling typecheck passed. Initial sandbox check was unable to start workerd on 127.0.0.1 (EPERM); unrestricted deterministic gate is running. No timeout, retry or scheduling change.
- Task-270 dashboard failure remains historical. Fixture now asserts cold preview disabled, real agent-started compute, explicit status refresh and warm preview-url issuance with zero browser ensure calls; production empty-state assertion matches the current deployed read surface.

## Development cutover evidence — 2026-10-06

- Certificate exact GET observed pending_validation → Active. Real TLS 1.3 for canonical Working and Live hosts presented SANs vibeeasy.dev, *.preview.vibeeasy.dev and *.apps.vibeeasy.dev with trusted hostname verification. Only afterward the separately reviewed retirement plan deleted pack 26696690-7312-45a1-8615-73f0dcec3fd2 (zero additions/changes, one deletion). Final exact inventory contains the replacement and unchanged Auth/API/dashboard/Universal SSL packs; no duplicate owned pack remains. Post-retirement Working and Live TLS passed again.
- Routing apply added exactly two resources: proxied AAAA 100:: apps DNS d4305838f658e6cfa766d0b8e033f617 and route fd212fb785184714859627d2ee01d5f6, *.apps.vibeeasy.dev/* → vibeeasy-dispatch. Existing preview DNS/route identities and other resources remain unchanged. Final development plan reports no changes.
- Matching development publication succeeded once through deploy:development --platform-only: Platform 6397955c-4100-49c2-ae5d-9b7ad7dd505a; Dispatch 6833a3fa-48be-456f-9ba4-ec57af210592; preview ingress 09170f3e-e387-4b3f-9b73-24aecda1adcc. Exact settings confirm Platform/Dispatch apps.vibeeasy.dev and matching retained KV/namespace; Dispatch has only APPS_DOMAIN, PRODUCTION_ROUTES and DISPATCHER. Preview has only its Working coordinates and PLATFORM service, with no Dispatch binding or apps-domain variable.
- Legacy prj_<payload>.vibeeasy.dev and prj-<payload>.vibeeasy.dev return DNS ENOTFOUND. Random/underscore/old-prefix apps labels return HTTP 404 without redirect. Contracts and ingress tests additionally reject nested/cross-namespace/noncanonical hosts before provider calls. Historical Tasks 98/255/270 evidence remains unchanged.
- Full deterministic repository gate passed: 26/26 tasks, 1,585 tests. Final additional config ownership assertion passed in the 32-test config suite; final contracts 52/52, PostgreSQL observation 8/8, AX 15/15, cloud/tooling typechecks, architecture/config/docs, format and diff checks passed. Final infrastructure mock tests 5/5 and development validate passed. Sandbox-only failures were local socket/provider startup restrictions; no product timeout/retry/scheduling policy changed.
- Corrected hosted dashboard preview acceptance passed in 68.85 seconds with owned cleanup receipt for prj_01m49k9z13fckv5d0dsmxyrw6h: cold preview disabled; real MCP ensure; explicit status refresh; warm-only preview capability; detached opener and isolated cookies. The old Task-270 failed fixture is preserved as historical evidence.
- Remaining in progress: real release stable-URL/data/HTML/assets/API and two-Project Working/HMR acceptance. No production-zone plan, apply, publication, database reset or schema migration was performed. No manual billing/permission action was needed.

## First cloud release failure — 2026-10-06

Combined acceptance run cloud-a8e9b4b1 failed at the existing private automatic safety-checkpoint RPC with HTTP 500, before any production release or Live request. Project prj_01m49kckp0ev4vfq5vkb8q8znj had completed hydration, source setup and development D1 insertion. Its receipt-owned Project/provider/account cleanup passed (CLOUD_RELEASE_CLEANUP verified=true, failures=0). The error body was not exposed; the cause remains unclassified. Preserve /private/tmp/task271-cloud.log. Dashboard passed; Working/HMR continues. No timeout/retry/scheduling change or weakened assertion is made; focused unchanged release reproduction after owned cleanup is required.

Combined cloud acceptance completed naturally: dashboard and two-Project Working HTTP/assets/SPA/HMR/isolation passed, release failed before deployment (2 passed, 1 failed). Working execution took 265.27 seconds; exact cleanup receipts were emitted for prj_01m49keyqyedfsnm633ht06yxt and prj_01m49kmetdfz7bwbpx9qzhv1ra. The unchanged release case is now running alone with fresh receipt-owned fixtures after cleanup.


## Completion report — 2026-10-06

Implemented: dedicated development Live namespace, strict reversible DNS-safe hostname contract, direct Dispatch ingress, certificate-first rotation, and complete removal of preview ingress production forwarding.

Engineering evidence:
- Authoritative path: packages/contracts production builder/parser → packages/config EnvironmentConfig → existing Platform observation and Dispatch. Public Project IDs remain prj_<payload>; DNS labels are prj-<payload>. Legacy, noncanonical and cross-namespace hosts fail closed.
- Configuration: development/test apps.vibeeasy.dev; local apps.localhost; production apps.vibeeasy.com. Only Platform/Dispatch receive production-domain coordinates. No production provider rollout.
- Dispatch retains one canonical KV get and immutable candidate invocation. KV namespace/key/schema, activation, candidate naming and production D1 identity are unchanged. No aliases, redirects, fallback, generic routing abstraction, migration, reset or timeout/retry policy change.

Post-270 state and provider cutover: existing Working namespace prj-<payload>.preview.vibeeasy.dev and its DNS/route identities were retained. The old pack 26696690-7312-45a1-8615-73f0dcec3fd2 covered apex + preview; replacement 6fd5b869-699c-4674-b000-79e65b585d85 covers apex + preview + apps. ACM/current official routing research and pinned provider behavior are linked above. Replacement Active and trusted real TLS on both namespaces were proven before deleting the old pack. Apps DNS d4305838f658e6cfa766d0b8e033f617 and route fd212fb785184714859627d2ee01d5f6 send *.apps.vibeeasy.dev/* directly to vibeeasy-dispatch. Previously retired broad first-level resources/exclusions remain absent. Preview publication has neither production classification nor Dispatch binding. Initial plan: three additions, no changes/deletions; final development plan: no changes.

Real release proof: unchanged isolated run cloud-1f5a11b0 passed in 624.16 seconds after receipt-owned cleanup of the first failed run. Project prj_01m49kr0hxec2v665vwtqdbrqa served canonical Live HTML/assets/API through the new namespace; a later successful exact-checkpoint release retained the same URL and production D1 row/database. Hosted queue/supersession, failure preservation, lost-response observation and same-deployment retry passed. Both owned Projects, including blocker prj_01m49kxnq4f0m8jb05q88rpyvr, emitted cleanup receipts; CLOUD_RELEASE_CLEANUP verified=true, failures=0. Evidence: /private/tmp/task271-release-isolated.log. The initial HTTP 500 remains unclassified; an isolated pass does not establish or fix its cause. No automatic retry, timeout increase, scheduling change or weakened assertion was introduced.

Cloud regression: dashboard warm-only preview acceptance passed (68.85 seconds); two-Project Working HTTP/assets/SPA/HMR/cross-Project isolation passed (265.27 seconds). All fixture cleanup verified. The initial combined command reported two passes and one pre-release checkpoint failure, preserved above; the unchanged focused release subsequently passed.

Deterministic validation: full repository gate 26/26 tasks and 1,585 tests passed. Final additional config ownership assertion passed in the 32-test config suite. Contracts 52, Dispatch 12, ingress 6, PostgreSQL observation 8, AX 15 and infrastructure mock tests 5 passed; development validate, tooling typechecks, architecture/config/docs, format and diff checks passed. Restricted-sandbox startup failures and first cloud failure remain recorded above.

Docs impact: updated active README, architecture, configuration, local development, platform infrastructure, resource naming, testing and infrastructure setup docs; task queue now advances to 261. Historical completed-task legacy URL/provider evidence is intentionally retained.

Deviations: first cloud release attempt failed before deployment; unchanged isolated reproduction after cleanup passed. No manual billing/permission action was required. Follow-ups deliberately excluded: Task 261 embedded Working viewer, production vibeeasy.com certificate/DNS/routing/publication, custom domains and deployment redesign.
