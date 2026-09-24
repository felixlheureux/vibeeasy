# Task 69 — Preview Wildcard Routing Infrastructure

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: provision the long-lived wildcard DNS + Worker Route needed for per-app preview origins.

```text
- OpenTofu/Cloudflare routing only
- <=2 milestones
- one provider/infrastructure failure model
- no preview application code changes beyond config projection if unavoidable
```

## Goal

Route `*.sandbox.<environment-domain>` over HTTPS to the platform Worker using one authoritative Cloudflare infrastructure owner.

## Why now / dependency

Depends on Tasks 67–68 so infrastructure points at a fail-closed host/bootstrap implementation. Task 70 then proves HTTP/HMR through the real route.

## Required context

Read:

```text
tasks/27-per-app-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
tasks/68-preview-bootstrap-cookie-isolation.md
docs/platform-infrastructure.md
docs/external-dependency-research.md
infra/modules/cloudflare-platform/**
infra/environments/**
apps/platform/wrangler.jsonc and config generator
```

## Current implementation / starting map

Inventory existing DNS records, Worker routes/custom domains, zone ownership, and generated Wrangler route config before applying changes.

## Locked decisions / invariants

```text
- wildcard Worker Custom Domain is not used;
- use proxied wildcard DNS + Worker Route;
- exactly one system owns the route declaration;
- long-lived DNS/routing infrastructure is declarative/imported before apply when pre-existing;
- preview base host remains trusted config, not runtime-generated DNS;
- no runtime API creates/deletes DNS routes.
```

## Implementation decisions still open

```text
- whether Worker Route ownership lives in OpenTofu with DNS or generated Wrangler config, with exactly one owner;
- exact environment/base-host variables.
```

## Scope

### Expected to change

```text
infra/modules/cloudflare-platform/**
infra/environments/** if inputs required
platform config projection/types only if base-host variable changes
focused IaC validation/smoke helpers
```

### Do not change in this task

```text
preview token/cookie code
proxy/HMR logic
browser tooling
production app domains
```

## External research questions

Verify current pinned Cloudflare provider resources and official Cloudflare guidance for wildcard proxied DNS, Worker Routes, TLS/certificate coverage, and import behavior.

# Implementation playbook

## Milestone 1 — authoritative declarative wildcard route

Inventory/import existing resources where required, then declare wildcard DNS and Worker Route with one owner. Validate plan contains no accidental takeover/deletion of unrelated records.

**Gate:** formatting/validation/plan review is clean before apply.

## Milestone 2 — deployed DNS/HTTPS smoke

In the designated environment, prove an arbitrary canonical `app-<valid-payload>` hostname resolves over HTTPS to the platform Worker and malformed/unknown routing remains governed by Task 67.

# Failure / recovery cases to implement

```text
resource already exists but is not imported
route ownership duplicated
TLS certificate not covering chosen hostname depth
wildcard DNS resolves but Worker Route missing
```

# Tests

IaC validation is deterministic; deployed provider smoke is explicit and must be reported accurately if unavailable.

# Verification ladder

```bash
# current OpenTofu fmt/validate/plan commands from repo docs
corepack pnpm check
```

Then run configured DNS/HTTPS smoke.

# Documentation impact

Update platform-infrastructure/local-development docs for final ownership and preview base-host configuration.

# Acceptance criteria

- [ ] wildcard DNS and Worker Route have one declarative owner;
- [ ] no wildcard Custom Domain is used;
- [ ] existing resources are imported/reconciled safely;
- [ ] real canonical preview hostname resolves over HTTPS to platform Worker;
- [ ] config projection is consistent;
- [ ] `corepack pnpm check` is green;
- [ ] provider smoke is reported accurately.

# Stop condition

Stop when infrastructure routes arbitrary canonical app preview hosts; do not debug HMR/application behavior here.

# Non-goals

```text
- No preview auth changes.
- No HMR proxy changes.
- No custom-domain product.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
