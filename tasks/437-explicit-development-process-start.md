# Task 437 — Separate Workspace Preparation from Deliberate App Startup

**Status:** Queued — 2026-10-12. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [436](436-active-workspace-preview-eligibility.md). **Next:** [438](438-active-only-preview-runtime.md).

## Task-size gate

One outcome: preparing a workspace does not implicitly launch its application. Two milestones across existing ensure semantics, its shared input/transport consumers and managed startup orchestration. Guidance/test migration supports this same contract; no human preview API or frontend.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — authoritative path:** WorkspaceEnsureInputSchema → ide/http.ts and ide/mcp.ts → HeadlessIdeService.ensure → AdmittedIdeOperations.ensure → WorkspaceRuntime.ensure → SandboxIdeRuntime / WorkspaceManager.prepare and managed processes. Reuse existing Project admission, source recovery and process supervision; use the post433 path rather than retaining ensureForBrowser.

**C — lifecycle:** preparation and deliberate application start remain serialized under the existing Project lease. Preserve a healthy already-running role unless current source/runtime invalidation genuinely requires stopping it. Preparation alone never launches/relaunches a dev role. Duplicate explicit starts converge on the same current role; unknown execution stays inspect-first, never an unconditional second ensure.

**D — trust:** unchanged Project/delegation authorization and source-continuity fences. Agent-local startup is development authority, not human preview authority. No signed preview URL in results, guide, command or image primitive.

**E/F — evidence/config:** inspect existing native role command/auth identity and pinned runtime; no SDK upgrade. Keep the standard process command/port, Working D1/auth and existing shared deadlines. No timeout tuning, new background service or user-controlled shell command in the startup schema.

**G — owner/proof:** contracts shared schema → independently decoded REST/MCP input and parsed result; central admission → actual transport/lease tests; native role → finite real local app startup/readiness; instruction owner → exact post432 native workflow. No UI/Form changes.

## Goal / context / current gap

Read root AGENTS.md, docs/README.md, architecture.md, agent-interface.md, configuration.md, testing.md, debugging.md, parent 435 and TEMPLATE.md. Inspect contracts/workspace.ts, ide/{http,mcp,service,admitted-operations,runtime}.ts, sandbox/{ide-runtime,workspace,processes}.ts and current native startup/recovery tests.

WorkspaceManager.ensure currently prepares dependencies then always starts/reuses the dev server; admitted ensure also depends on the old browser-oriented orchestration. A workspace-only intention therefore starts app processes unnecessarily.

## Locked decisions / expected changes

Add start_development_process as an optional Boolean to the existing ensure input, default false. Ordinary ensure prepares the existing workspace/source/dependencies as required and reports truthful state; success does not require a server or external preview. An explicit true requests the existing managed app process for agent-local Playwright. This does not introduce an MCP preview tool, external navigation capability or dashboard viewer intent.

Source read/write/edit/exec/checkpoint retain their established transparent cold preparation and recovery rules. No mandatory ensure before them. Explicit agent ensure may still activate cold compute under existing authority; the human start path in438/439 must never call it.

Extract/reuse one managed app-start implementation inside the existing runtime boundary, including auth identity, dependencies/Working D1 prerequisites, local HTTP readiness and unknown-outcome handling. External preview reachability must not gate local app testing. Keep the shared public observation fields honest; unobserved HTTP is unknown, not available.

Migrate actual callers requiring an app server to explicit intent: native verification instructions introduced by 432, current canonical guide/tool descriptions/Skill source and relevant local/cloud fixtures. Refresh MCP discovery/output docs. Do not silently retain the old default or fork a second shell-managed server. Existing Projects' source/templates remain untouched.

## Implementation playbook

### Milestone 1 — separate preparation and managed start

Wire the shared optional input through both transports and central service. Make no-start preparation reuse WorkspaceManager.prepare while preserving active roles and current source-generation safeguards. Extract the current start/reuse/readiness phase for explicit true. Avoid acquiring nested leases or holding SQL transactions across provider work.

### Milestone 2 — migrate consumers and prove the distinction

Prove default cold preparation yields an active workspace with no dev process, explicit start launches one role, repeated explicit calls reuse it, and already-running app state survives preparation-only calls. Preserve invalidated-source/D1, wrong-runtime-identity, early-exit and unknown-outcome behavior. Update actual agent workflow examples and affected startup fixtures; report the beta contract change and matched-rollout requirement.

## Failure/recovery / verification

Await an actual pending request; a returned outcome_unknown is terminal uncertainty requiring observation. No fabricated completion handle. A failed app launch may leave usable source; do not report that as source loss or undo preparation. Continuity/recovery fences retain their current ownership. Checkpoint restart-if-previously-running remains separate and cannot become “always start”.

Run focused existing workspace/runtime unit tests with corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/workspace.test.ts src/sandbox/runtime.test.ts; confirm actual selected tests. Then affected REST/modern/legacy MCP contract tests, current native startup fixture via test:runtime:sandbox:foundation, affected docs/architecture/typecheck and fresh corepack pnpm check.434 owns matching hosted agent/human acceptance; do not exercise incident Projects.

## Acceptance criteria

- [ ] Ordinary ensure prepares a workspace without implicitly starting or restarting its app.
- [ ] Explicit start_development_process true uses the existing managed local app path and does not require external preview.
- [ ] Actual REST/MCP input/output consumers share the canonical schema and expose no navigation capability.
- [ ] Concurrent/repeated starts reuse one role; source, D1, auth identity and unknown-outcome fences remain correct.
- [ ] Source operations remain autonomously cold-preparing; checkpoint and already-running process behavior remain intentional.
- [ ] Native verification callers/guidance, focused/native tests, fresh deterministic gate and current docs match the changed default.

## Stop / report

Stop at explicit app-start intent on the existing agent operation. No dashboard endpoint, native no-wake guarantee implementation, generic job service or source migration. Use TEMPLATE completion fields plus changed callers/default, real role evidence, config ownership, unrun hosted proof and debug-residue report.
