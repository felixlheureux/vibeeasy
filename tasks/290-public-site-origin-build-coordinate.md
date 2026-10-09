# Task 290 — Canonical Public Site-Origin Build Coordinate

**Status:** Complete — 2026-10-08.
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
- [x] one canonical public build coordinate exists;
- [x] value uses existing production URL contract;
- [x] source/customer cannot override it;
- [x] coordinate is projected narrowly, not broad Env;
- [x] coordinate participates in build provenance where output correctness requires;
- [x] Working/preview capabilities are never exposed;
- [x] build environment secret exclusion is proven;
- [x] Vite and Astro build regressions pass;
- [x] full deterministic gate passes.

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

## Execution record — 2026-10-08

Authoritative path: DeploymentBuilder loads the authorized deployment/checkpoint
from PostgreSQL; trusted composition derives the public URL from canonical Project
ID and committed appsDomain. Existing deployment-scoped runner receipt binds it
before execution; descriptor/fingerprint binds it after execution. No DB transaction
spans compute. Lost responses inspect the existing receipt/artifact without replay.
Customer output remains untrusted and bounded by existing quotas; native owned
compute, R2 fixtures, temporary directories and test databases require teardown.
Docs impact: architecture.md + configuration.md + testing.md.

Research: pinned Astro 6.4.8, adapter 13.7.0, Vite 7.3.7, Sandbox 1.0.0 and
Wrangler 4.147.0 inspected. Official [Astro environment guidance](https://docs.astro.build/en/guides/environment-variables/),
[Vite precedence](https://vite.dev/guide/env-and-mode),
[Node child process environment](https://nodejs.org/api/child_process.html) and
[Astro pinned release](https://github.com/withastro/astro/releases/tag/astro%406.4.8)
checked. Explicit child env replaces inherited environment; process env has
precedence over source .env files. Arbitrary customer code still owns its own
output; it cannot change the platform's recorded build identity.

First focused run: process projection passed; unit negative test expected the
private cause in the public error message, corrected to canonical failure/cause
assertions. Actual Astro build blocked at local inspector listen with EPERM;
PostgreSQL preflight cannot access Docker in the restricted execution sandbox.
Hypothesis: execution permissions prevent local sockets/runtime access, rather
than product failure. Next experiment: same focused tooling/PostgreSQL cases
outside execution sandbox; no provider network or hosted resource required.
Fixture cleanup ran; no accepted artifact or external side effect was admitted.

Costly native validation question: does the production runner actually project
this coordinate into both Vite and Astro compilation while excluding secrets,
retaining exact-source restore, lost-response inspection and owned cleanup?
New evidence: focused tests exercise projection and provenance. They cannot prove
native RPC/container isolation. Target: local offline deployment-build suite;
rebuild only the existing owned test image with changed runner bytes. Existing
teardown owns fixture containers/R2 objects and temporary image tags; retain the
normal named build image. No hosted deployment or provider credentials.

Focused results: tooling 12/12 (real Astro canonical metadata, source env priority,
child-process secret exclusion), artifact/reader 11/11, real PostgreSQL
builder/publication 27/27, Platform TypeScript, architecture, docs and config scan
passed. Sandbox-permission hypothesis confirmed by the unchanged focused tests
passing with local socket/Docker access. The only correction was test error
assertion framing; no product timeout or retry changed.

Final gate question: does this clean production-build change preserve every
ordinary deterministic repository owner? New evidence is focused/native proof;
those checks cannot cover the complete repository graph. Required command:
`corepack pnpm check --summarize`, with cache disabled by existing task policy.
Target is local PostgreSQL/workerd/browser/build fixtures; their existing teardown
owns resources. Inspect tracked/untracked changes and remove owned scratch files.
No cloud/provider mutation is required by Task 290.

Native first-failure evidence: 6/9 passed; all three real build cases completed
compile, projection, metadata/artifact verification and drift rejection, then
failed the existing 30-second test-helper eviction clock at line 224 with active
references. No product deadline expired. Cleanup verified 10 creations, zero
residue. Only added pre-eviction boundary was a rejected RPC; prior test ordering
performed rejection assertions after eviction. Pinned Vitest plugin forwards
`evictDurableObject` to workerdUnsafe.evict; official
[RPC lifecycle](https://developers.cloudflare.com/workers/runtime-apis/rpc/lifecycle/)
and [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/)
checked. Hypothesis: added RPC rejection retains a runtime reference in the test
request. Correction: preserve real physical eviction/recovery first and exercise
URL drift against that restarted receipt afterward, alongside existing rejected
RPC checks. This retains all assertions and strengthens durable receipt proof.
Smallest experiment: only native Astro case unchanged except assertion ordering;
no image rebuild/product change/timeout increase. Pass supports test-order cause;
same eviction failure rejects it. Complete native suite remains required afterward.

Focused native Astro passed: 1 selected case, 8 deliberately unselected, 23.35
seconds; 4 owned creations, zero residue. Moving only new rejected-RPC assertions
after real eviction confirms the test ordering hypothesis; no product correction
or timeout change. All real compile/projection/env-conflict/metadata checks and
restarted receipt drift fencing retained. Next: complete native 9-case suite on
clean candidate, then one fresh full deterministic gate. No scratch probes added.

Complete native suite passed: 9/9, 63.60 seconds; Vite with/without DB, Astro
static metadata, exact backup restore, env conflict, unprivileged compilation,
receipt inspection/eviction/reuse, URL drift and unknown cleanup/storage cases.
Cleanup verified 10 owned creations, zero residue. Normal local build image is
intentionally retained; temporary tags/containers removed by fixture teardown.
No temporary debug code/probe/config or scratch file remains. Fresh repository
acceptance now runs on this candidate.

## Completion report

- Derived owner: trusted deployment composition resolves the authorized PostgreSQL
  deployment Project through a narrow public-URL capability.
- Public URL helper reused: `formatProjectId` + `productionApplicationUrl`, with
  committed `EnvironmentConfig.appsDomain`; no caller/source override.
- Build RPC/projection: `BuildProvenance.publicUrl` reaches runner stdin, then only
  the fixed compilation command receives `VIBEEASY_PUBLIC_URL`. Installation,
  Working compute and runtime bindings receive no new coordinate.
- Provenance change: pre-execution durable runner identity and immutable PostgreSQL
  artifact descriptor/fingerprint include the exact public URL. Existing descriptor
  JSON owns it; no migration, second build ID or configuration inventory entry.
- Drift behavior: verification rejects a different expected URL; native receipt
  inspection stays unknown and build rejects identity drift without replay.
  Publication consumes the verified stored coordinate. Historical descriptors
  lacking the coordinate fail closed rather than claiming new provenance.
- Secret exclusion: actual child-process/native builds exclude platform tokens,
  database connection, Sandbox secret, provider identity and preview URL.
- Vite regression: actual offline DB-backed and source-only builds/recovery passed.
- Astro fixture: real static canonical metadata contains the trusted URL despite a
  conflicting committed `.env.production`; actual on-demand workerd health retained.
- Tests: focused tooling 12/12, artifact/reader 11/11, PostgreSQL builder/publication
  27/27; complete native 9/9, zero fixture residue. TypeScript/static checks passed.
- Full gate: fresh `corepack pnpm check --summarize`, 29/29 tasks successful, zero
  cached, 2m45.094s. Summary: `.turbo/runs/3KR0huw6jf9nKAS1GPF3MtpS8oR.json`.
- Docs impact: architecture.md, configuration.md and testing.md updated.
- Provider tests: not required; local real native RPC/compute and pinned framework
  fixtures establish the relevant boundary. No hosted resources were mutated.
- Cleanup: owned scratch files removed, no untracked files or debug probes; native
  teardown verified all owned containers/temp image tags removed. Normal named
  local build image and ordinary ignored test outputs intentionally retained.
- Deviations: none in product scope. New rejection assertions follow eviction to
  respect observed native test-helper RPC lifetime; all assertions retained.

Next executable: [Task 291](291-website-starter-source.md).
