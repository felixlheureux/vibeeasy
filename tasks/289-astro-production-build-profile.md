# Task 289 — Supported Astro Production Build Profile

**Status:** Queued — execute after Task 288 and before Website source work.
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
→ hard-coded pnpm exec vite build
→ collect dist/client + Vite Worker output
→ normalized BuildArtifact
→ existing publisher
```

Current materialization also requires package scripts.build == `vite build`.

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
- [ ] Vite remains a strict supported profile with unchanged behavior;
- [ ] Astro+Cloudflare is one explicit additional profile;
- [ ] arbitrary build commands/adapters remain rejected;
- [ ] trusted runner invokes exact framework binary, not arbitrary customer script;
- [ ] actual Astro mixed static/on-demand build normalizes into existing BuildArtifact;
- [ ] publisher needs no Astro-specific branch;
- [ ] binding/provider authority remains platform-owned;
- [ ] build security/bounds/deadline invariants remain intact;
- [ ] focused and full deterministic gates pass.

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
Astro/version research:
Selected adapter/version:
Observed real build output:
Profile detection:
Trusted command:
Output normalization:
Rejected profiles/commands:
Vite regression:
Security/bounds proof:
Tests:
Full gate:
Deviations:
```
