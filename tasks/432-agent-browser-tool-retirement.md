# Task 432 — Move the MCP Verification Workflow to Native Playwright

**Status:** Queued — 2026-10-12. **Priority:** P0. **Parent:** [428](428-container-browser-verification-plan.md). **After:** [431](431-local-browser-app-origin.md). **Next:** [433](433-browser-run-retirement.md).

## Task-size gate

One outcome: MCP discovery and all current agent instructions expose a usable native verification workflow instead of the old browser tool family. Three coupled owners: MCP registration/catalog, canonical guide/description consumers and agent protocol/evaluation fixtures. Two milestones, one public tool-retirement compatibility model. Provider lifecycle deletion is separate433.

## Engineering-quality gate

**A/B — path:** apps/platform/src/mcp/server.ts and current composition → browser/mcp.ts registration → shared tool manifest/discovery → mcp/instructions.ts, skills/build-with-vibeeasy/SKILL.md and existing dashboard handoff copy. Reuse workspace.exec, workspace.ensure and430 image transport. No new browser.run/evaluate/inspect API, command interpreter or persistent session abstraction.

**C — cutover:** remove old tool registrations from modern and legacy discovery/calls coherently. A stale client gets a truthful unsupported-tool response and refresh guidance, never a hidden Browser Run fallback. Pre-cutover in-flight work must settle under its original rules; remaining provider resources are handled by433 before final rollout. Do not launch native and remote browsers for one agent request.

**D — trust:** native browser scripts retain exec's DEVELOPMENT_WRITE/open-world consequences and inspect-first errors. Do not copy old origin-confinement/read-only annotations onto arbitrary scripts. Source/DOM/console/image content is untrusted, and application tests can write Working data. No preview credentials/URLs or new approvals disguised as script input.

**E — external:** exact current MCP SDK owns discovery/error behavior; use real protocol calls, not hard-coded tool counts. Standard Playwright local use is proven by429–431; ChatGPT/Claude image rendering remains434 evidence. No assumption that cached client catalogs disappear automatically.

**F — constants:** reuse existing model-text/guide budgets and image/exec limits. No new TTL, polling task handle, timeout or synthetic global browser quota for finite exec commands.

**G — proof:** actual tools/list and tools/call → all five browser tools absent/uncallable; existing exec+image rendering → replacement is executable and visible; authored guide/SDK fixtures → correct current names and error branches. If dashboard prompt copy changes, preserve existing shared components and rendered layout; no UI redesign.

## Goal / required context

Read AGENTS.md, docs/README.md, agent-interface.md, code-architecture.md, testing.md, debugging.md, parent428,429–431 completion reports, queued420/421 and TEMPLATE.md. Inspect apps/platform/src/browser/mcp.ts, MCP composition/instructions/manifest, actual registry/result catalog tests, skills/build-with-vibeeasy/SKILL.md, evals/ax and tests/llm-mcp consumers, plus the existing getting-started/project prompt builders.

## Locked scope

Remove MCP browser.open, browser.inspect, browser.interact, browser.screenshot and browser.close. Agents do not receive preview navigation URLs. Retain workspace.ensure and existing non-waking status/process/log inspection; no mandatory ensure before source reads and no external-preview availability gate for local scripts. The subsequent [437](437-explicit-development-process-start.md) separates ordinary workspace preparation from explicit start_development_process intent for local testing; migrate the current workflow at that boundary. [435](435-human-controlled-preview-plan.md) makes dashboard preview startup a human click on an already-active workspace, never workspace wake authority.

The supported workflow is: inspect existing source/instructions → edit → run source checks → establish managed runtime readiness if needed → execute a focused standard Playwright script against local origin → read its generated image through430 → report actual evidence → checkpoint/release only under existing authority. Await real pending calls; inspect returned unknown outcomes; stop at source-recovery fences. A build, screenshot or zero exit alone must not be presented as proof of unexercised features.

Use per-run listeners before navigation, assertions, concise stdout failures and finally cleanup in examples. No retained remote event cursor/history, permanent browser process, fake command job ID or arbitrary sleeps. Source conventions/tests belong to the Project; shared image invocation instructions have one canonical owner. Apply any published template guide changes through normal immutable artifact versioning, not in-place replacement.

Required Playwright example and image retrieval must work without the user's local terminal, without manually installing a host Skill, and without per-Project browser downloads. Do not invent a generic artifact listing tool.

## Implementation playbook

### Milestone 1 — coherent tool inventory cutover

Remove the five registrations and MCP-only glue/exports, update actual tool manifest/discovery/contract consumers and stale-client behavior. Keep any runtime/schema still needed by the temporarily retained internal/REST path until433. Prove unauthorized/invalid replacement calls still pass through existing service admission. Do not remove dashboard preview URL issuance, runtime startup or readiness fields merely because they mention preview.

### Milestone 2 — current guidance and executable agent fixtures

Migrate the canonical Skill/server/tool descriptions, handoff text and active protocol/AX examples to native Playwright + image reading. Remove old browser calls from executable agent workflows; preserve their behavioral assertions through the replacement, not skipped tests. Use429–431's actual command/origin/path contracts. Align queued418–421 action inventory/guidance wording with the cutover without implementing their separate mandatory-guide feature.

## Failure/recovery / verification

Stale tools → absent/unsupported with current catalog refresh, no hidden execution. Missing ephemeral image → capture/view unverified, not a claimed visual pass. Returned exec unknown → inspect-first, no automatic browser script replay. Current Working source inaccessible → operator boundary, not new Project or remote fallback.

Run focused modern/legacy SDK discovery/calls, relevant guide/AX and retained error-envelope cases, current exec/image contract tests, affected typecheck/copy checks, architecture/docs and fresh corepack pnpm check. Use scripted scenarios for deterministic ordering only;434 owns actual supported-host image/interaction proof.

## Documentation impact / acceptance criteria

Update agent-interface, canonical Skill/instructions and current agent-facing handoffs together; architecture docs describe the temporary internal provider remainder honestly until433. Historical completed tasks are unchanged.

- [ ] All five browser tools are absent from current MCP discovery and cannot execute through stale calls.
- [ ] Existing exec, managed startup and image reading form the documented usable replacement with exact current command/path/origin contracts.
- [ ] Guide/examples consume actual assertions and images, preserve unknown/fenced semantics and never require routine human tool-order coaching.
- [ ] No hidden remote fallback, new browser-session API or untruthful exec/read-only annotation remains in the agent workflow.
- [ ] Dashboard Working preview, authorization/HMR and human handoff remain available; source/saved/Live evidence stays distinct.
- [ ] Protocol/guide/affected tests and fresh deterministic gate pass; real-host compatibility is left explicitly to434.

## Stop / completion report

Stop at MCP and agent-guidance cutover. Report TEMPLATE fields, before/after tool inventory, actual example result/image contract, stale-client behavior, retained provider resources for433 and hosted evidence still pending.
