# Task 290 — Canonical Public Site-Origin Build Coordinate

**Status:** Queued — execute after Task 289.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Task 289 supported Astro production build profile.
**Successor:** [291 — Website Starter Source](291-website-starter-source.md)

## Task-size gate
```text
[x] one dominant outcome: supply one canonical public Live URL as a trusted build input
[x] deployment build/provenance only
[x] no Website source/catalog
[x] no runtime/provider binding
[x] <=3 milestones
```

## Goal
Give static/site builds the canonical Live application origin at production build time so SEO metadata can be generated correctly without hard-coding Project identity into immutable starter source.

## Coordinate
Add exactly one public-safe build coordinate:
```text
VIBEEASY_PUBLIC_URL
```

Value:
```text
canonical Live URL for the Project being built
https://prj-<payload>.apps.<environment-domain>
```

Use the existing canonical productionApplicationUrl/Project-ID helpers. Do not reconstruct hostname grammar independently in build tooling.

## Trust / ownership
The value is trusted platform-derived public configuration.

It is NOT:
```text
customer input
preview URL
signed capability
provider ID
secret
credential
control-plane endpoint
```

Compute it in trusted Platform deployment composition from authorized deployment Project identity + committed appsDomain.

Do not accept an environment override from customer source or package scripts.

## Build-runtime projection
Pass the exact trusted value through the narrow deployment-build RPC/input and expose it only to the customer build process environment as:
```text
VIBEEASY_PUBLIC_URL=<exact canonical Live URL>
```

Do not forward the Platform Worker environment wholesale.

The build environment must remain otherwise credential-free except existing fixed safe process variables.

## Provenance requirement
Because this coordinate can change generated static bytes, it must be represented in durable build provenance/fingerprint/verification at the narrowest correct layer.

A deployment artifact built for one canonical URL must not be accepted as though it were built for another.

If the same deployment is reconciled after a domain/config change:
```text
stored build provenance remains authoritative
→ mismatch is detected truthfully
→ do not silently rebuild/accept drift under the same deployment identity
```

Follow current DeploymentBuilder lost-response/inspection semantics; do not invent a second build-id mechanism.

## Local/Working behavior
This task does not inject a Live URL into the development Sandbox.

Website source must handle absence of VIBEEASY_PUBLIC_URL safely during local/Working development, expected behavior:
```text
production build → canonical metadata emitted
Working/local → omit public canonical metadata or use explicitly development-only behavior
```

Do not put signed Working URL into canonical/social metadata.

## Scope
Expected owners after inspection:
```text
BuildProvenance / BuildArtifact verification as needed
Deployment build composition
build-runner RPC/input
runner command environment allowlist
focused build tooling tests
configuration docs for generated-app public build coordinate
```

Do not add this to general Platform RuntimeConfig/secret inventory if it is a derived deployment value rather than environment configuration.

## Security regression
Prove customer build does NOT receive:
```text
CLOUDFLARE_API_TOKEN
PRODUCTION_D1_API_TOKEN
PRODUCTION_WFP_API_TOKEN
DATABASE_URL
SANDBOX_ACCESS_SECRET
preview capability URLs
provider resource IDs
```

## Testing
Prove:
```text
canonical URL derived from exact Project public ID + appsDomain
build process receives exactly VIBEEASY_PUBLIC_URL
artifact generated with URL A is provenance-bound to A
mismatched URL/provenance fails verification
Vite build still works when coordinate is unused
Astro fixture can consume coordinate into generated static metadata
no secret leakage into build env
```

No real provider is required unless current build-runtime RPC behavior cannot be established locally; use the highest-fidelity existing native build fixture.

## Acceptance criteria
- [ ] one canonical public build coordinate exists;
- [ ] value uses existing production URL contract;
- [ ] source/customer cannot override it;
- [ ] coordinate is projected narrowly, not broad Env;
- [ ] coordinate participates in build provenance where output correctness requires;
- [ ] Working/preview capabilities are never exposed;
- [ ] build environment secret exclusion is proven;
- [ ] Vite and Astro build regressions pass;
- [ ] full deterministic gate passes.

## Stop condition
Stop when production site builds can safely know their canonical public origin. Do not implement Website source here.

## Non-goals
```text
No custom domain support
No Website template
No preview canonical URL
No runtime Worker binding
No generic customer build env API
No arbitrary environment variables
```

## Completion report
```text
Derived owner:
Public URL helper reused:
Build RPC/projection:
Provenance change:
Drift behavior:
Secret exclusion:
Vite regression:
Astro fixture:
Tests:
Full gate:
Deviations:
```
