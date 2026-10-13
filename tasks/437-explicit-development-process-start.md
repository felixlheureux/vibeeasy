# Task 437 — Separate Workspace Preparation from Deliberate App Startup

**Status:** Complete locally — 2026-10-13. No rollout;434 owns hosted acceptance. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [436](436-active-workspace-preview-eligibility.md). **Next:** [438](438-active-only-preview-runtime.md).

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

- [x] Ordinary ensure prepares a workspace without implicitly starting or restarting its app.
- [x] Explicit start_development_process true uses the existing managed local app path and does not require external preview.
- [x] Actual REST/MCP input/output consumers share the canonical schema and expose no navigation capability.
- [x] Concurrent/repeated starts reuse one role; source, D1, auth identity and unknown-outcome fences remain correct.
- [x] Source operations remain autonomously cold-preparing; checkpoint and already-running process behavior remain intentional.
- [x] Native verification callers/guidance, focused/native tests, fresh deterministic gate and current docs match the changed default.

## Stop / report

Stop at explicit app-start intent on the existing agent operation. No dashboard endpoint, native no-wake guarantee implementation, generic job service or source migration. Use TEMPLATE completion fields plus changed callers/default, real role evidence, config ownership, unrun hosted proof and debug-residue report.


## Implementation and evidence — 2026-10-13

The shared strict ensure input now accepts optional Boolean `start_development_process`,
default false. REST accepts its existing bodyless call or a bounded JSON object;
modern/legacy MCP decode the same schema. HeadlessIdeService retains fresh
Project authorization and the single authoritative lease; admitted operations pass
explicit intent through WorkspaceRuntime to WorkspaceManager. Ordinary ensure
prepares exact source/dependencies/Working D1 without launching or readiness-probing
the app. Explicit true reuses the extracted managed startup/readiness phase, including
standard command/port, auth identity and the original absolute deadline. A failed
launch does not undo prepared source. No external preview capability is issued or
probed in ensure; running-app external HTTP is unknown until separate observation.

State/race/retry: PostgreSQL remains Project/checkpoint truth and ProjectCoordinator
serializes preparation/startup. Native generation-aware role supervision retains
one dev role. Repeated explicit startup reuses it; preparation preserves a healthy
running role and quiesces genuinely invalidated dependency/D1 inputs without
implicit relaunch. Unknown preparation never replays work; explicit readiness-only
reconciliation still inspects fresh marker/generation/auth/role evidence within the
original deadline. Source read/write/edit/exec retain their independent cold
preparation path. Checkpoint resumes only a previously running app.

Caller migration: current MCP instructions, canonical tool manifest/descriptions,
standard Playwright exec and saved-but-runtime-unavailable recovery guidance,
repository Skill, scripted verification scenario
and actual native/cloud startup fixtures request explicit startup. Existing Project
source/templates are untouched. Matching Platform/guidance/client rollout is required:
old servers ignore the new flag and still start by default; local code does not
change deployed semantics. Human active-only startup/API/UI remain438–440-owned.

Config ownership: optional intent/default belong to contracts. Existing command,
install/readiness/operation deadlines, Project lease, local D1 path and output bounds
are reused. No timeout, quota, environment variable, dependency or image change.

Research: checked the [current direct Container API](https://developers.cloudflare.com/containers/api/durable-object-container/)
(updated2026-09-30), distinguishing running compute from actual app readiness and
explicit process execution. Repository package/image are matched Sandbox1.0.0,
Wrangler4.147.0 and Miniflare5.20261001.0-alpha; existing native role/HTTP readiness
and Files boundaries are reused. The task's older browser-oriented orchestration
reference was stale after433: current ensure's remaining signed probe was removed
rather than restoring `ensureForBrowser`. No SDK API was invented or upgraded.

Validation:
- Clean focused workspace/runtime/REST/modern+legacy MCP/process identity:135/135.
- Shared workspace schema:7/7.
- Real PostgreSQL admission, preview, contract regression and instructions:71/71.
- Scripted AX:19/19,29-tool contract guard; measured discovery7648 characters /
  1912 estimated tokens and instructions2022 UTF-8 bytes retain existing budgets.
- Native foundation selected Basic/local-App-auth files:3/3,287.79s runner.
  Real cold Basic prepare with zero dev role, explicit actual HTTP startup, repeated
  role reuse, preservation through preparation-only ensure, retained source/no D1,
  plus Chromium local/preview App authentication against one Working D1.
  Ownership-checked teardown verified7 owned creations and zero residue.
- Managed process bounds/early-exit/unknown-readiness cleanup:18/18.
- Workerd missing-auth-root preflight:1/1. Remaining Project/hydration PostgreSQL
  consumers:30/30. Root AX contracts:26/26; final instructions/transport PostgreSQL
  selectors:25/25.
- Architecture/docs and Platform/tooling typechecks passed. Fresh `corepack pnpm check`:32/32 tasks successful, zero cached,5m46.086s.

Failure evidence: initial PostgreSQL preflight was sandbox Docker-socket denial,
not a test pass; escalation enabled actual Testcontainers proof. First affected
integration run caught stale manifest keys/description and unchanged context-budget
limits. Static measurement and shortened guidance corrected these without budget
increases. Final broader focused check caught the lost exact exec guidance phrase
`inspect state before replay`; it was restored, and135/135 plus19/19AX then passed.
The prematurely started full gate was interrupted and is not acceptance. Final
audit also found the saved-but-runtime-unavailable error still recommending ordinary
ensure; its human detail now requests explicit app startup with unchanged code/retry/
next-action semantics. The gate was stopped for this correction before acceptance. The subsequent full
gate reached22 successful tasks before a workerd auth preflight fixture failed:
it still requested default ensure while expecting app-start auth validation. Its
startup intent is now explicit; the missing-root/no-runtime-contact assertion is
retained. No clocks or error semantics changed. The next full gate passed30 tasks
and failed only the root AX essential-prefix test: budget shortening had removed
`no local terminal` and `verify behavior before success claims`. Restored both and
shortened redundant wording outside the essential prefix. Root AX26/26 and current
PostgreSQL instruction/transport25/25 passed before another fresh full acceptance.

Provider/cloud/host evidence: native local proof above. No development/production
rollout, hosted acceptance, real-agent execution, supported-host image rendering or
protected customer-Project access.434 owns matching hosted proof.

Docs impact: architecture.md, agent-interface.md, code-architecture.md,
local-development.md, app-standard.md and testing.md updated for explicit startup,
preview observation and actual proof boundaries. configuration.md rechecked;
existing tuning ownership is unchanged.

Deviations: native foundation was run via the underlying package Vitest foundation
configuration with exact Basic/local-auth file selection. No task invariant or
scope change. Follow-ups438–440 and434 remain queued; parent435 remains open.

Debug residues: no product probes, bypasses or changed clocks. Native resources
verified cleaned. Temporary owned validation logs removed after final
acceptance, with bounded failure evidence preserved above. Tracked/untracked diff
audited; no scratch probes, test bypasses, traces, changed clocks or unresolved
owned resources remain. Post-cleanup focused regression and docs checks passed.
