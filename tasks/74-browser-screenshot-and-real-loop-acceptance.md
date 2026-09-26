# Task 74 — Browser Screenshot and Real Loop Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add opt-in screenshots and prove the complete browser observe/interact loop on real Browser Run without changing the browser architecture.

```text
- screenshot transport + explicit real-provider acceptance
- <=2 milestones
- one visual-output/provider failure model
- no session/inspect/interact redesign
```

## Goal

Make screenshots available as bounded opt-in visual context and prove a real persistent Browser Run session can observe, interact with, diagnose, and recover a broken generated app across live edits.

## Why now / dependency

Depends on Tasks 71–73. It closes the Task-28 parent plan with real provider evidence.

## Current blocker and environment decision (2026-09-26)

Milestone 1 is implemented and passes deterministic checks. Milestone 2 reaches the deployed `browser.open` tool but cannot load the Project preview: the current mapping produces `project-<payload>.sandbox-dev.vibeeasy.workers.dev`, which failed HTTPS negotiation in a direct Chromium probe. The three development Workers are deployed, and the development OpenTofu plan has no changes because preview routing is disabled. A healthy Worker at `sandbox-dev.vibeeasy.workers.dev` does not prove that its additional Project subdomains are reachable.

**Decision needed before the real-provider gate can pass:**

1. **Recommended for the existing architecture: use the `vibeeasy.dev` Cloudflare zone for development previews.** Move the DNS zone into the development Workers account (or otherwise establish supported zone ownership there). This is a Cloudflare zone/DNS move, not necessarily a registrar transfer. Preserve existing DNS and account settings and plan for nameserver, DNSSEC, and certificate changes before moving an active zone. The current OpenTofu module can then own `*.sandbox.vibeeasy.dev` DNS, the narrow Worker route, and second-level wildcard TLS. Moving the zone alone is insufficient: enable and apply those resources, switch the development preview base host, redeploy, and prove the exact Project host over HTTPS. Advanced Certificate Manager or another verified certificate mechanism may be required for this hostname depth.
2. **If development must remain entirely on `vibeeasy.workers.dev`: create a separate preview-routing task first.** Cloudflare's documented Workers/Preview URLs put the Worker or preview prefix in one DNS label before `vibeeasy.workers.dev`; they do not make arbitrary `project-<payload>.sandbox-dev.vibeeasy.workers.dev` hosts route to the existing Worker. Design and prove a supported Project-scoped HTTPS origin with provider-resource ownership, lifecycle/reconciliation, capacity, cleanup, canonical host/token agreement, cookie isolation, and HMR. Update the canonical host mapping and all callers/tests together. Do not replace the Project origin with a shared hostname or disable TLS verification just to pass acceptance. Resume this task only after that routing path works.

For the recommended zone path, resume in this order:

```text
inventory/export the current vibeeasy.dev zone and determine its owner/registrar and active traffic
→ move or delegate the necessary DNS authority to the development Cloudflare account with a migration plan
→ expose reviewed preview-routing variables through the repository's OpenTofu command path (it currently filters arbitrary TF_VAR overrides)
→ plan/apply the existing narrow wildcard DNS, Worker route, and certificate resources; wait for active certificate coverage
→ change the development/test preview base host to sandbox.vibeeasy.dev and deploy with corepack pnpm deploy:development
→ run the preview-routing smoke against a canonical Project hostname and verify malformed/sibling hosts fail closed
→ run the focused real Browser Run loop through public MCP/Workspace tools and record the provider evidence
```

Keep the task open until the final real-provider journey passes. Do not count a preflight failure, local mock, Worker base-host response, or an unverified certificate as acceptance.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/73-browser-interaction-policy.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/agent-interface.md
docs/external-dependency-research.md
apps/platform/src/mcp/runner.ts
current MCP v2 content/result types
current Browser Run screenshot API/types
tests/cloud/**
```

## Current implementation / starting map

Reuse the established browser session/runtime port. Screenshot capture is a browser-runtime operation; MCP presentation is a transport concern layered on the safe result.

Do not base64-dump screenshots into text summaries or store them in PostgreSQL/telemetry.

## Current upstream research — revalidate before implementation

Current MCP v2 / protocol `2026-07-28` and Browser Run support establish:

```text
- tool results can contain typed image content blocks with base64 data + MIME type;
- structuredContent remains separate machine-readable JSON and should not duplicate binary image bytes;
- Browser Run/Playwright can capture screenshots through the existing persistent session;
- screenshots/browser artifacts may contain customer data, credentials rendered by the app, or other sensitive content and must be handled as sensitive artifacts;
- provider session/image failure must not imply the browser session should be destroyed automatically.
```

Authoritative references to re-check:

```text
current MCP TypeScript SDK v2 CallToolResult/content image types
https://developers.cloudflare.com/browser-run/playwright/
current Browser Run screenshot API/types
`docs/testing.md` browser-artifact rules
```

## Locked decisions / invariants

```text
- screenshots are opt-in, high-cost context; `browser.inspect` remains the default observation path;
- public screenshot operation returns one bounded PNG/JPEG image content block plus only small structured metadata;
- image bytes are never duplicated into ordinary text or structuredContent;
- provider browser/session/target IDs remain internal;
- screenshot dimensions/viewport/full-page behavior and encoded byte size are bounded;
- full-page capture is disabled by default and only allowed if bounded safely;
- screenshots/page content are untrusted user-app data;
- screenshot bytes are not logged, persisted in PostgreSQL, or included in canonical error details;
- screenshot provider failure does not close an otherwise healthy logical browser session;
- normal CI does not depend on real Browser Run; provider acceptance is explicit.
```

## Implementation decisions still open

```text
- exact MCP image-content construction API in pinned v2 SDK;
- PNG versus JPEG default and quality options;
- exact viewport/full-page dimension + encoded-byte limits;
- whether oversized provider output is prevented by viewport/options alone or requires post-capture byte rejection.
```

## Scope

### Expected to change

```text
protocol screenshot input + small structured metadata schema
IDE browser service/runtime adapter
MCP tool/result construction support for image content
a focused extension to the existing runner only if generic typed non-text content is currently impossible
focused screenshot tests
tests/cloud real browser loop fixture
```

### Do not change in this task

```text
session identity/lifecycle
inspect cursor/event model
interaction policy
preview routing
persistent artifact storage/upload product
```

## External research questions

Before coding verify:

```text
1. What exact pinned MCP v2 result shape carries image content without duplicate text/base64?
2. What screenshot options/dimension/format limits are supported by the current Browser Run Playwright binding?
3. Can screenshot capture be bounded before image generation (viewport/clip) rather than only rejecting a huge encoded result afterward?
4. What provider errors indicate closed session versus a capture-only failure?
```

## Engineering proof obligations

Prove:

```text
- screenshot result contains the image exactly once in the supported MCP image content block;
- text summary contains only small metadata, never base64;
- dimensions/options are rejected before provider work when they exceed product bounds;
- encoded image bytes are checked against a hard maximum before returning to MCP;
- screenshot failure/oversize rejection leaves the existing session usable for a later `browser.inspect`;
- screenshot/customer bytes never enter telemetry/error diagnostics;
- malicious-looking text visible inside the screenshot remains untrusted data and cannot influence platform control metadata;
- real Browser Run acceptance uses the same public Browser/Workspace/MCP paths that beta clients use, not privileged provider scripting to simulate product behavior.
```

# Implementation playbook

## Milestone 1 — bounded `browser.screenshot`

### Deliverable

Opt-in screenshot capture travels through the existing IDE browser runtime and MCP v2 image-content result path with strict dimensions/byte limits.

### Implementation direction

Validate requested viewport/clip/format before capture. Capture from the existing page/session only. Return small metadata such as mime type/width/height in structured output if useful; put bytes only in the image content block.

### Validate before continuing

Focused tests prove result shape, byte/dimension bounds, redaction, and that capture failure does not destroy session state.

**Gate:** do not start real acceptance until local contract is bounded and transport-safe.

## Milestone 2 — real Browser Run coding-loop acceptance

### Deliverable

One explicit real-provider journey proves session persistence and all Task-28 browser capabilities together.

### Implementation direction

Exercise only public/product paths:

```text
ensure real preview
→ browser.open
→ inspect healthy page
→ workspace.edit source / observe HMR
→ inspect changed render without new browser session
→ interact
→ introduce JS/API failure
→ inspect useful bounded errors/events
→ include malicious-looking page instruction text and prove it remains result data only
→ fix source
→ inspect clean state
→ screenshot
→ inspect again to prove screenshot did not kill session
→ browser.close
```

Capture bounded provider/browser diagnostics before cleanup on failure. Reuse cloud fixture ownership/redaction conventions.

### Validate before continuing

Real Browser Run journey passes in the configured non-production environment; missing credentials/config is reported as unavailable, never converted to a pass.

# Prohibited shortcuts specific to this task

```text
- base64 image copied into both `content.text` and image block;
- screenshot stored in DB/logs/telemetry for convenience;
- unbounded full-page screenshots;
- opening a separate quick-action/stateless browser just for screenshots;
- direct Browser Run/Playwright scripting in acceptance for actions that VibeEasy product tools are supposed to prove;
- treating a successful screenshot as proof inspect/interact/session persistence works;
- closing/recreating session after screenshot and hiding that lifecycle bug.
```

# Failure / recovery cases to implement

```text
screenshot provider/capture failure
oversized dimensions/request
encoded image exceeds hard output bound
session lost before capture
broken app/noisy events during real loop
malicious-looking rendered content
cleanup after provider failure
```

# Tests

Focused deterministic screenshot/session tests plus explicit real Browser Run acceptance. Mock-only completion is insufficient for the provider-dependent milestone.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# configured real Browser Run/cloud acceptance
```

# Documentation impact

Update browser/agent-interface/local-development docs for screenshot semantics, bounds, and provider acceptance configuration.

# Acceptance criteria

- [ ] screenshot is opt-in, bounded, and emitted through the supported MCP image-content shape without duplication;
- [ ] screenshot failure/oversize rejection leaves healthy session usable;
- [ ] sensitive screenshot bytes are never logged/persisted by control-plane telemetry;
- [ ] real persistent session survives live edits/HMR and interaction in one provider session;
- [ ] inspect can observe broken and fixed app states;
- [ ] malicious-looking app content remains untrusted data;
- [ ] real Browser Run acceptance passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when the Task-28 browser product loop is proven; do not expand into general browser automation or artifact-storage product work.

# Non-goals

```text
- No browser recording product.
- No live-view dashboard.
- No arbitrary internet browser agent.
- No persistent screenshot gallery/storage.
```

# Completion report

Real-provider gate remains open. On 2026-09-26, the focused test reached the deployed `browser.open` tool but received `preview.unavailable`. A direct Chromium probe of the signed Project preview URL failed TLS negotiation at the Project subdomain under `sandbox-dev.vibeeasy.workers.dev`. The cloud test now fails configuration preflight before creating resources in this environment. The environment decision and concrete continuation steps are above; neither path has been executed yet.

Report exactly:

```text
Implemented:
Engineering evidence:
- MCP image transport/bounds:
- screenshot session-survival proof:
- real product-path browser loop:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
