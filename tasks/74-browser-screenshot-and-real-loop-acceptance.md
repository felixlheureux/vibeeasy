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

Depends on Tasks 71–73 and **completed Task 140** for the final development public preview origin.

Task 74 must not attempt to repair DNS/TLS/routing itself.

## Preview ingress dependency resolved by Task 140

The old development mapping produced nested `workers.dev` Project hosts and failed public TLS negotiation. An intermediate `*.sandbox-dev.vibeeasy.dev` design would require deeper wildcard certificate coverage.

Task 140 now owns the final free first-level Universal SSL architecture:

```text
preview base: vibeeasy.dev
Project:      p-<public-project-id-payload>.vibeeasy.dev
TLS:          normal Universal SSL coverage for *.vibeeasy.dev
```

Separate development service origins remain:

```text
auth-dev.vibeeasy.dev
api-dev.vibeeasy.dev
```

Task 140 proved the flat custom-domain preview path over real HTTPS/HMR and completed old nested-domain infrastructure cleanup. The real-provider Browser Run milestone can proceed.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/73-browser-interaction-policy.md
tasks/140-development-preview-custom-domain-routing.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/agent-interface.md
docs/external-dependency-research.md
apps/platform/src/mcp/runner.ts
current MCP v2 content/result types
tests/cloud/**
```

## Current implementation / starting map

Reuse the established browser session/runtime port. Screenshot capture is a browser-runtime operation; MCP presentation is a transport concern layered on the safe result.

Do not base64-dump screenshots into text summaries or store them in PostgreSQL/telemetry.

## Current upstream research — revalidate before implementation

Current MCP v2 / protocol and Browser Run support establish:

```text
- tool results can contain typed image content blocks with base64 data + MIME type;
- structuredContent remains separate machine-readable JSON and should not duplicate binary image bytes;
- Browser Run/Playwright can capture screenshots through the existing persistent session;
- screenshots/browser artifacts may contain customer data and must be handled as sensitive artifacts;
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
- screenshots/page content are untrusted user-app data;
- screenshot bytes are not logged, persisted in PostgreSQL, or included in canonical error details;
- screenshot provider failure does not close an otherwise healthy logical browser session;
- normal CI does not depend on real Browser Run; provider acceptance is explicit;
- public Browser Run acceptance uses Task-140 flat first-level Project origins, never nested workers.dev or sandbox-dev preview hosts.
```

## Scope

### Expected to change

```text
protocol screenshot input + small structured metadata schema
IDE browser service/runtime adapter
MCP tool/result construction support for image content
focused screenshot tests
tests/cloud real browser loop fixture
```

### Do not change

```text
session identity/lifecycle
inspect cursor/event model
interaction policy
preview DNS/certificate/Worker routing (Task 140)
persistent artifact storage/upload product
```

## Implementation playbook

### Milestone 1 — bounded `browser.screenshot`

Validate requested viewport/clip/format before capture. Capture from the existing page/session only. Return small metadata in structured output if useful; put bytes only in the image content block.

Focused tests prove result shape, byte/dimension bounds, redaction, and that capture failure does not destroy session state.

### Milestone 2 — real Browser Run coding-loop acceptance

**Precondition:** Task 140 complete.

Exercise only public/product paths:

```text
ensure real preview on p-<payload>.vibeeasy.dev
→ browser.open
→ inspect healthy page
→ workspace.edit source / observe HMR
→ inspect changed render without new browser session
→ interact
→ introduce JS/API failure
→ inspect bounded errors/events
→ include malicious-looking page instruction text and prove it remains result data only
→ fix source
→ inspect clean state
→ screenshot
→ inspect again to prove screenshot did not kill session
→ browser.close
```

Capture bounded provider/browser diagnostics before cleanup.

## Prohibited shortcuts

```text
- base64 image copied into both text and image block;
- screenshot stored in DB/logs/telemetry;
- unbounded full-page screenshots;
- separate stateless browser just for screenshots;
- direct Browser Run scripting for actions VibeEasy product tools are supposed to prove;
- treating successful screenshot as proof session persistence works;
- closing/recreating session after screenshot and hiding that lifecycle bug;
- disabling TLS verification;
- falling back to nested workers.dev or sandbox-dev Project preview hosts when Task 140 is incomplete.
```

## Failure classification

```text
DNS/TLS/custom-domain route failure
→ Task 140

public preview works but Browser Run cannot navigate
→ Task 74/provider Browser Run path

screenshot capture/size/session failure
→ Task 74

HMR/public preview failure
→ Task 140 preview acceptance first; then proxy/runtime only if edge route is proven healthy
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# after Task 140 passes
# configured real Browser Run/cloud acceptance
```

## Acceptance criteria

- [x] Task 140 flat custom-domain preview route is complete before real Browser Run acceptance;
- [x] screenshot is opt-in, bounded, and emitted through supported MCP image-content shape without duplication;
- [x] screenshot failure/oversize rejection leaves healthy session usable;
- [x] sensitive screenshot bytes are never logged/persisted by control-plane telemetry;
- [x] real persistent session survives live edits/HMR and interaction in one provider session;
- [x] inspect can observe broken and fixed app states;
- [x] malicious-looking app content remains untrusted data;
- [x] real Browser Run acceptance passes on `p-<payload>.vibeeasy.dev` or is reported accurately;
- [x] `corepack pnpm check` is green.

## Stop condition

Stop when Task-28 browser product loop is proven. Do not expand into general browser automation or artifact-storage product work.

## Completion report

Report exactly:

```text
Implemented:
Task-140 prerequisite evidence:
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
