# Task 69 — Preview Wildcard Routing Infrastructure

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: provision the long-lived wildcard DNS + Worker Route needed for stable per-project preview origins.

```text
- OpenTofu/Cloudflare routing only
- <=2 milestones
- one provider/infrastructure failure model
- no preview application-code redesign
```

## Goal

Route `*.sandbox.<environment-domain>` over HTTPS to the platform Worker using one authoritative declarative Cloudflare infrastructure owner, with certificate coverage and route precedence proven for the chosen hostname depth.

## Why now / dependency

Depends on Tasks 67–68 so infrastructure points at a fail-closed project host/bootstrap implementation. Task 70 then proves HTTP/HMR through the real route.

## Required context

Read:

```text
tasks/27-per-project-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
tasks/68-preview-bootstrap-cookie-isolation.md
tasks/TEMPLATE.md engineering-quality gate
docs/platform-infrastructure.md
docs/external-dependency-research.md
infra/modules/cloudflare-platform/**
infra/environments/**
apps/platform/wrangler.jsonc and config generator
```

## Current implementation / starting map

Inventory existing DNS records, Worker routes/custom domains, zone ownership, environment hostnames, and generated Wrangler route config before editing. Do not assume dashboard state matches IaC.

## Current upstream research — revalidate before implementation

Current Cloudflare routing docs establish:

```text
- Worker Custom Domains are exact-host only and do not support wildcard DNS host matching;
- Workers Routes require an existing proxied DNS record for the hostname pattern;
- route matching uses Cloudflare-specific wildcard semantics, not regular expressions;
- more-specific routes win;
- same-zone Workers Routes have different fetch behavior from Custom Domains;
- wildcard preview hosts at deeper subdomain levels may not be covered by Universal SSL automatically;
- Cloudflare Sandbox custom-domain preview guidance explicitly calls out wildcard DNS + Worker Route + certificate-depth requirements.
```

Authoritative references to re-check:

```text
https://developers.cloudflare.com/workers/configuration/routing/routes/
https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/
https://developers.cloudflare.com/sandbox/guides/preview-urls-custom-domain/
pinned OpenTofu Cloudflare provider resource schemas
```

## Locked decisions / invariants

```text
- do not use Worker Custom Domain for `*.sandbox...`; current Custom Domains do not support wildcard matching;
- use proxied wildcard DNS + Worker Route for this stable per-project host model;
- exactly one system owns the Worker Route declaration (OpenTofu preferred if it already owns the zone/routing resources);
- long-lived DNS/routing resources are declarative and imported/reconciled before apply when pre-existing;
- preview base host is trusted environment config consumed by Task 67, not generated from request state;
- runtime product code never creates/deletes DNS routes;
- infrastructure must not accidentally catch API/auth/production hostnames through an overbroad wildcard;
- route/certificate coverage is proven at the exact deployed hostname depth.
```

## Implementation decisions still open

```text
- exact OpenTofu resource types supported by pinned provider;
- whether route ownership already exists in generated Wrangler config and must be migrated to OpenTofu, or vice versa, with exactly one final owner;
- exact placeholder record target when no real origin exists, following current Cloudflare guidance;
- exact certificate mechanism for `*.sandbox.<domain>` if Universal SSL does not cover that depth.
```

## Scope

### Expected to change

```text
infra/modules/cloudflare-platform/**
infra/environments/** if inputs are required
platform config projection/types only if trusted preview-base-host variable changes
focused IaC validation/provider-smoke support
```

### Do not change in this task

```text
preview token/cookie code
proxy/HMR logic
browser tooling
production application domains
dispatch Worker production routing
```

## External research questions

Before coding verify against the pinned Cloudflare provider and current official docs:

```text
1. Which exact DNS + Workers Route resources should own the wildcard in the pinned provider?
2. What proxied placeholder/origin record is appropriate if the platform Worker is effectively the route target with no upstream origin?
3. Does the chosen `*.sandbox.<environment-domain>` depth require Advanced Certificate Manager/Total TLS/custom certificate in this account?
4. What route patterns already overlap, and which one wins by Cloudflare's specificity rules?
5. What import identifiers/state are required for any existing dashboard-created record/route so first apply is non-destructive?
```

Record the plan consequence before applying anything.

## Engineering proof obligations

Prove:

```text
- IaC plan creates/updates only the intended wildcard DNS/route/certificate resources;
- no duplicate Wrangler/OpenTofu ownership remains;
- a canonical arbitrary preview hostname resolves through Cloudflare and reaches platform Worker;
- a non-preview sibling hostname is not accidentally captured;
- TLS handshake succeeds for the exact wildcard depth;
- Task-67 host classifier still rejects malformed/noncanonical project hostnames even though infrastructure wildcard routes them to the Worker;
- destroy/plan cannot delete unrelated zone records/routes due to broad resource selection.
```

# Implementation playbook

## Milestone 1 — authoritative declarative wildcard route

### Deliverable

Wildcard proxied DNS, Worker Route, and required certificate coverage have one declarative owner.

### Implementation direction

Inventory/import first. Use the narrowest route pattern that still covers every canonical project preview hostname. Avoid `*/*` at the whole zone unless current topology genuinely requires it; this is a preview subdomain, not a general SaaS dispatch router.

### Validate before continuing

Run repo-standard OpenTofu fmt/validate/plan. Human-readable plan must show no unrelated replacement/deletion.

**Gate:** do not apply an unexplained destructive or broad plan.

## Milestone 2 — deployed DNS/HTTPS routing smoke

### Deliverable

A real canonical preview hostname resolves, negotiates TLS, and reaches the platform Worker through the intended route.

### Implementation direction

Use a project-like canonical label plus negative sibling/malformed host probes. Provider smoke should identify DNS resolution, TLS, Worker route reachability, and returned platform host-classifier behavior separately.

### Validate before continuing

Explicit provider smoke passes in the designated non-production environment.

# Prohibited shortcuts specific to this task

```text
- dashboard-only manual configuration with no IaC representation;
- declaring the same route in both Wrangler and OpenTofu;
- using an unsupported wildcard Custom Domain because it is simpler;
- applying before importing/reconciling pre-existing resources;
- ignoring certificate hostname depth because DNS resolves;
- using an unnecessarily broad whole-zone wildcard route;
- treating a successful DNS lookup as proof the Worker Route/TLS works.
```

# Failure / recovery cases to implement

```text
resource already exists but is not imported
route ownership duplicated
route precedence overlaps another Worker
TLS certificate does not cover chosen hostname depth
wildcard DNS resolves but Worker Route is missing/wrong
partial provider apply requires safe re-plan/reconciliation
```

# Tests

IaC validation/plan is deterministic; deployed DNS/TLS/route smoke is explicit and must be reported accurately if unavailable.

# Verification ladder

```bash
# repo-standard OpenTofu fmt/validate/plan commands
corepack pnpm check

# explicit non-production DNS/TLS/route smoke
```

# Documentation impact

Update platform-infrastructure/local-development docs for final ownership, certificate requirement, and preview base-host configuration.

# Acceptance criteria

- [x] wildcard DNS and Worker Route have one declarative owner;
- [x] current wildcard routing mechanism matches Cloudflare's supported model;
- [x] pre-existing resources are imported/reconciled safely;
- [x] route scope does not capture unrelated hosts;
- [x] real canonical preview hostname resolves, negotiates TLS, and reaches platform Worker;
- [x] config projection matches the deployed base host;
- [x] `corepack pnpm check` is green and provider smoke is reported accurately.

# Stop condition

Stop when infrastructure routes canonical project preview hosts safely; do not debug HMR/application behavior here.

# Non-goals

```text
- No preview auth changes.
- No HMR proxy changes.
- No custom-domain product for customer production apps.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- IaC ownership/import state:
- route scope/precedence:
- TLS wildcard coverage:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
