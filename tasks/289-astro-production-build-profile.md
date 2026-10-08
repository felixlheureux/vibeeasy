# Task 289 — Supported Astro Production Build Profile

**Status:** Complete — 2026-10-08.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** optional DB production support complete; existing Vite build profile remains green.
**Successor:** [290 — Canonical Public Site-Origin Build Coordinate](290-public-site-origin-build-coordinate.md)

## Task-size gate
```text
[x] one dominant outcome: add one explicit trusted Astro build/output profile to production builder
[x] build runner + normalized artifact only
[x] no Website source/catalog yet
[x] <=3 milestones
```

## Goal
Allow exact checkpoint source using Astro to build into the same internal BuildArtifact/publisher pipeline without weakening the current exact-source, fixed-command production build contract.

## Current authoritative build path
```text
exact release checkpoint
→ DeploymentBuilder
→ deployment-owned build runtime
→ build-tooling/runner.mjs
→ materialize exact Git SHA
→ frozen pnpm install
→ exact source selects Vite or Astro/Cloudflare profile
→ fixed pnpm exec vite build or astro build with immutable config validation
→ collect dist/client + validated framework Worker output
→ normalized BuildArtifact
→ existing publisher
```

Materialization validates the fixed package manager/runtime, exact profile build
script and committed lockfile. The Astro profile additionally validates pinned
dependencies and its Cloudflare/static/default-output configuration.

## Locked profile model
Support exactly two known build profiles:
```text
vite-worker-v1
astro-cloudflare-v1
```

Profile selection is derived deterministically from committed exact source using the narrowest stable marker established during implementation, expected to include the exact package build script and required framework dependency/config validation.

Accepted build scripts:
```text
vite build
astro build
```

Do not execute arbitrary package scripts.

Do not accept user-controlled shell strings/argv.

Do not create a generic framework plugin registry.

## Existing Vite profile
Preserve current requirements and normalized output unchanged for App/Basic/Game:
```text
Node 24
pnpm 12.5.1
build = vite build
current Vite output collector
```

All existing build/provider tests remain regression gates.

## Astro profile research — mandatory
At implementation, inspect exact selected/pinned Astro and `@astrojs/cloudflare` versions, current official docs, package source/types, and a real fixture build.

Current planning facts from official Astro 6 docs:
- default output is static;
- routes/endpoints may opt out of prerendering when an adapter is configured;
- Cloudflare is an official adapter;
- Astro build output is adapter-defined.

Official references:
- https://v6.docs.astro.build/en/guides/on-demand-rendering/
- https://v6.docs.astro.build/en/reference/configuration-reference/
- https://v6.docs.astro.build/en/guides/integrations-guide/cloudflare/

Do not hard-code an output path from model memory. Build a pinned minimal Astro+Cloudflare fixture and record exact emitted assets/server entry/config before implementing collection.

## Astro source contract
The supported Website profile should require:
```text
packageManager = pnpm@12.5.1
engines.node = 24.x
scripts.build = astro build
pinned compatible astro + @astrojs/cloudflare + Cloudflare tooling
committed lockfile
Cloudflare-targeting Astro config
```

Reject unsupported adapters or output modes that cannot normalize safely.

Do not support Node/Vercel/Netlify Astro adapters.

## Build execution
The trusted runner chooses the binary from the validated profile:
```text
Vite → /opt/pnpm/pnpm exec vite build
Astro → /opt/pnpm/pnpm exec astro build
```

Same constraints remain:
```text
unprivileged build user
frozen lockfile
bounded source/files/output/logs
o control-plane/provider secrets
one absolute deployment deadline
owned cleanup
exact checkpoint source only
```

No lifecycle hooks or arbitrary build script execution beyond framework build itself.

## Output normalization
Astro output must be normalized into the existing BuildPayload/BuildArtifact model:
```text
modules
assets
compatibility date/flags where applicable
one canonical Worker entry module when on-demand routes exist
index.html/static routes as assets
```

Do not change WfP publisher to understand Astro internals.

The build adapter/collector owns framework-specific output parsing; publisher remains framework-neutral.

Reject:
```text
missing/ambiguous entrypoint
unsafe paths/symlinks/hardlinks
unexpected provider config that attempts bindings
unsupported compatibility settings
artifact quota overflow
multiple ambiguous server outputs
```

Customer Astro/Wrangler/provider config must not be allowed to select DB or other production provider resources; platform publication still owns bindings.

## Static + on-demand Website requirement
The intended Website starter will prerender ordinary pages and include a tiny on-demand health/server seam. Therefore the supported Astro profile must prove a mixed static + Cloudflare Worker output, not only a purely static directory.

Pure static Astro support may fall out naturally, but do not create a separate assets-only production serving architecture in this task.

## Testing
Add a minimal retained test fixture representing the supported Astro profile and prove:
```text
materialize exact SHA
frozen install
astro build
collect normalized modules/assets
static page asset present
on-demand health Worker path present
unsafe/unsupported adapter rejected
arbitrary build command rejected
Vite fixture unchanged
artifact bounds unchanged
```

Use actual pinned Astro build output in at least one integration/tooling proof rather than a hand-written fake directory as the only evidence.

## Acceptance criteria
- [x] Vite remains a strict supported profile with unchanged behavior;
- [x] Astro+Cloudflare is one explicit additional profile;
- [x] arbitrary build commands/adapters remain rejected;
- [x] trusted runner invokes exact framework binary, not arbitrary customer script;
- [x] actual Astro mixed static/on-demand build normalizes into existing BuildArtifact;
- [x] publisher needs no Astro-specific branch;
- [x] binding/provider authority remains platform-owned;
- [x] build security/bounds/deadline invariants remain intact;
- [x] focused and full deterministic gates pass.

## Stop condition
Stop when the deployment builder can safely produce the existing normalized artifact from exact Astro source. Do not create Website template source/catalog here.

## Non-goals
```text
No arbitrary framework build commands
No Next/Remix support
No Website starter
No public URL coordinate yet
No publisher rewrite
No static-hosting side service
```

## Completion report
```text
Astro/version research: official Astro 6 adapter/configuration/on-demand/upgrade docs and pinned source/types.
Selected adapter/version: Astro 6.4.8 + @astrojs/cloudflare 13.7.0; Wrangler 4.147.0; adapter-specific Vite plugin override 1.57.0.
Observed real build output: dist/client assets; dist/server/entry.mjs + relative chunks + wrangler.json.
Profile detection: exact package build script + pinned dependencies; immutable wrapper validates Cloudflare/static/default output.
Trusted command: fixed pnpm exec vite build or astro build with code-owned --config; frozen install --ignore-scripts.
Output normalization: bounded existing payload; canonical index.js forwarder, unchanged publisher.
Rejected profiles/commands: arbitrary scripts, unsupported adapters/output paths, extra provider bindings/vars, unsupported flags, links/ambiguous output/quota overflow.
Vite regression: real native DB-backed and source-only builds and deterministic deployment regressions passed.
Security/bounds proof: actual UID 1000, immutable tooling, source/credential exclusion, throwing install hooks disabled, artifact quotas and owned cleanup.
Tests: focused tooling 11/11; complete native build suite 9/9; tooling typecheck and static/docs/architecture passed.
Full gate: corepack pnpm check --summarize — 29/29 successful, zero cached; summary 3KQtVjAzauCl8vZBEakkL0Vi1XC.
Deviations: source selects documented Node prerender because native workerd prerender failed its loopback fetch; on-demand output remains Cloudflare Worker.
Hosted provider tests: not run; no publisher/provider wire change or hosted acceptance required by this task.
Debug residues: removed; all owned diagnostic/native containers and temporary tags settled with zero residue. Rebuilt local build image intentionally retained as test infrastructure.
```

## Implementation and validation record

Docs impact: architecture.md + app-standard.md + testing.md. No public API,
database, provider-binding authority or deployment state transition changes.

Research: official versioned Astro 6 Cloudflare/on-demand/configuration docs and
pinned package source inspected. Selected Astro 6.4.8 + Cloudflare 13.7.0;
adapter peers require Astro ^6.3.0 and Wrangler ^4.83.0. The unconstrained
transitive Cloudflare Vite plugin resolved to 1.63.1, which rejected repository
Wrangler 4.147.0; a source-owned adapter-specific override retains tested
1.57.0. No platform Wrangler upgrade. The adapter source confirms automatic KV
sessions and Images bindings; the fixture explicitly avoids both.

Observed real output: dist/client/index.html and _headers; dist/server/entry.mjs,
relative ES module chunks and generated wrangler.json with main entry.mjs,
ASSETS ../client, compatibility date 2026-09-18 and nodejs_compat. Immutable
tooling adds an index.js forwarder under the existing quotas. Publisher unchanged.

Focused first failure: new synthetic test used obsolete astro/astro.js; corrected
to pinned bin/astro.mjs. Subsequent compile failure was ConfigNotFound: pinned
Astro joins --config to root instead of resolving an absolute path. Tooling now
derives a relative immutable wrapper path from canonical cwd (macOS /var aliases
require realpath). A function-exporting config was also unsupported; the wrapper
exports the validated object. Evidence contains no customer data or credentials.

Focused artifact/workerd proof: 11/11 passed. Static asset content, normalized
module graph and actual health response verified. On macOS, the runner's Linux
process-group cleanup returned EPERM after successful compile; the ordinary
fixture now uses bounded execFileSync, while native tests own the real runner.
Process inspection showed no remaining owned Node/workerd descendants.

First native run: 8/9 passed; Vite DB-backed/source-only and all prior failure
cases passed. Astro failed before artifact upload (storeArtifact count zero),
not at the lost-upload reconciliation boundary. Teardown verified 10 owned
creations, zero residue. No timeout changed. Next hypothesis: the standalone
fixture's actual offline install or compile differs from workspace tooling.
Cheapest discriminating experiment is one --network none, --rm local container
with the exact lockfile and fixture, normal build user, cached frozen install
and direct compile. This exposes synthetic phase output without modifying
product logging or repeating backup/receipt/recovery orchestration. Expected:
install vs compile failure identifies the owning correction. No provider state.

Direct offline Linux experiment passed frozen install and Astro compile. A second
owning-boundary experiment used the runner's exact clean environment and confirmed
collection: 10 modules, 3 assets, no binding/flag difference. Both --rm containers
retired. This disproves offline dependency/output-layout failure. The next selected
native Astro case includes the safe phase cause in its assertion (no raw logs),
and verifies deliberately throwing lifecycle hooks are not executed and the
Astro wrapper is immutable. No Vite/cloud journey repetition is needed to locate
the remaining native boundary.

Selected native retry reports build_compile_rejected (19 seconds; no timeout).
It again verified zero cleanup residue. Direct compilation had omitted the
native source's isolation assertions, so the next narrow experiment includes
those exact assertions under UID 1000 and the exact clean environment. This
distinguishes a real credential/tooling/source isolation violation from a
process-lifecycle difference; no full gate or native recovery repetition yet.

Direct exact runner (including detached UID/GID process execution, clean source
materialization and isolation assertions) also passed in ordinary Docker. The
remaining variable is native Sandbox container execution/network mediation.
No product correction is supported yet. A temporary independently selected
native compile fixture exposes at most 12 KiB of synthetic stderr via a probe
inside its disposable container; repository/image product logging stays unchanged.
Its owned container is destroyed in finally and the temporary test is removed
after preserving the redacted failure. This replaces another full journey retry.

Native diagnostic identified the first failing boundary: the adapter's default
workerd prerender runtime fails fetching its local server with ECONNREFUSED
127.0.0.1:<ephemeral port>, after successful server bundle generation. The same
runner succeeds in ordinary Docker; no credential/source/tooling assertion failed.
All three diagnostic-native containers retired with zero residue. Use the
official documented `prerenderEnvironment: node` option for static generation,
preserving Cloudflare Worker output/on-demand health. This is an upstream
supported build mode, not a mocked build or loosened network/trust boundary.
The temporary test/probe is removed. Next cheapest proof: focused actual tooling
and only the native Astro case with the source-owned adapter option; unchanged
Vite regression evidence remains valid. No deadline or output quota changed.

Correction confirmed: clean focused tooling 11/11 passed; selected native Astro
passed (including throwing pre/post-install hooks, unprivileged immutable-wrapper
checks, exact source, lost R2 response, eviction reconciliation and physical
cleanup). Native teardown verified 4 owned creations, zero residue. The final
complete native suite now runs on the clean candidate, followed by the required
fresh repository gate. Temporary fixture tests, container patches and generated
local outputs are removed. Retain the rebuilt local build image as normal test
infrastructure; no hosted/provider mutation was performed.

Final complete native proof passed: 9/9 tests, 63.74 seconds; all Vite DB-backed
and source-only cases, Astro mixed output, exact backups, artifacts and uncertain
outcome/cleanup cases retained. Teardown verified 10 owned creations, zero residue.
Tooling typecheck, architecture, docs and static checks passed. Fresh uncached
`corepack pnpm check --summarize` now runs as final acceptance.

Costly native validation question: does the changed runner preserve the real
unprivileged Vite build and produce Astro through offline frozen installation,
DirectoryBackup and physical cleanup? New evidence is a real mixed fixture and
strict normalized collector; Node tooling cannot prove container isolation,
offline install or cleanup. Target is a local owned Docker build image and
existing workerd native suite; no hosted deployment/resources. Image preparation
prefetches only exact retained fixture lockfile dependencies. The existing
receipt-owned teardown retires test containers and temporary image tags.

Final gate question: do the cleaned candidate and added fixture dependency graph
preserve all deterministic repository owners? Required fresh full `pnpm check`
after focused/native proof; narrower checks cannot certify unrelated owners.
Target is local test infrastructure, no cloud credentials. Existing fixture
teardown owns browsers/containers/databases; inspect worktree and scratch data.

Final acceptance complete: fresh repository gate 29/29 successful, zero cached.
All criteria checked; no Website source/catalog or public-origin work included.
Next executable: Task 290.
