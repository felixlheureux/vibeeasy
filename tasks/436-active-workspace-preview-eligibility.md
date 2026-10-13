# Task 436 — Observe Active Workspaces Independently of the App Server

**Status:** Complete locally — 2026-10-13. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [433](433-browser-run-retirement.md). **Next:** [437](437-explicit-development-process-start.md).

## Task-size gate

One outcome: non-waking status correctly identifies an active prepared workspace even when no development process exists. Two milestones across the existing runtime observer, readiness projection and shared schema. No mutation/startup operation or dashboard implementation.

Target one reviewable PR of roughly 30–90 minutes of focused human-equivalent implementation, normally a few hundred changed implementation lines. If the actual native/consumer work exceeds that boundary, split before coding; do not enlarge this task or alter in-flight scope.

## Engineering-quality gate

**A/B — path/pattern:** packages/contracts/src/workspace.ts → ide/service.ts state → admitted-operations.ts state → WorkspaceRuntime.inspect → sandbox/ide-runtime.ts → WorkspaceManager.inspect / ProjectSandbox observation. Reuse current authorization-before-provider and safe readiness shaping.

**C — state/races:** native running state, physical generation, prepared-source evidence and existing recovery fences own availability. Observe a coherent generation; disappearance/replacement is inactive/unknown, never success from a stale marker. No durable second status table or agent-session heuristic. Observation is not admission for a later mutation.

**D — trust:** public output has bounded semantic states/reasons only. Generation, local markers, source hashes, process IDs and credentials remain internal. Invalid/missing legacy evidence fails closed without restoring or installing anything.

**E/F — guarantees/config:** inspect pinned native APIs per435. Current inspectCompute() is non-waking, but initialized is in-memory and cannot alone prove source readiness after DO restart. observePrepared() currently depends on a dev role/HTTP: separate source observation from application observation. Keep existing operation/observation limits in RuntimeConfig; no new interval, TTL or timeout increase.

**G — owner/proof:** shared Zod in contracts → parsed status/ensure outputs and real REST/MCP decoding; runtime observation → native prepared-but-no-process proof; authorization → forbidden Project reaches no provider. UI/Form rules do not apply to this backend task.

## Goal / required context / starting map

Read root AGENTS.md, docs/README.md, project-vocabulary.md, architecture.md, agent-interface.md, code-architecture.md, configuration.md, testing.md, debugging.md, parent 435 and TEMPLATE.md. Inspect packages/contracts/src/workspace.ts, ide/{runtime,admitted-operations,preview-readiness}.ts, sandbox/{workspace,ide-runtime,project-sandbox}.ts and existing workspace/readiness/native tests.

Today WorkspaceManager.inspect maps absence of a dev process to cold. The current prepared observer additionally requires that process and a healthy response. Neither can implement “active workspace, preview not started”.

## Locked contract and scope

Make workspace readiness describe safely prepared active Working source, independent of the dev process. Preserve development_process and preview as actual process/HTTP evidence. Add one canonical preview_start eligibility projection with available/unavailable/unknown and bounded semantic reasons; exact exported schema naming is local implementation choice. A source-ready active workspace can have preview_start available while development_process is not_running and preview is unavailable/development_process_not_running.

Starting compute or raw running compute without verified usable Project source is not Available. Recovery/source-continuity fences, unavailable observation and stale generation cannot establish eligibility. Absence of additive fields on older servers is unknown to the new client, never an inferred permission to start.

Keep status non-waking: no ensureCompute, preparation, install, migration, source hydration, startup or activity renewal. Only probe the external app when a dev process actually exists. No URLs in status. Review all existing workspace-ready consumers so they keep using actual process/HTTP evidence where required; do not silently enable old automatic viewers.

Expected changes: the existing shared workspace schema, readiness mapper, runtime observer and narrow native source observation. Update their direct consumers/tests as necessary; no new service or database migration.

## Implementation playbook

### Milestone 1 — coherent non-waking observation

Separate prepared-source observation from running-app observation using the current physical generation and prepared marker validation. Preserve exact-source/continuity rules and bounded native reads. Distinguish DO reactivation from physical container replacement. Return correct workspace/process/HTTP/start eligibility without any preparation fallback.

### Milestone 2 — shared output and actual consumer proof

Wire the projection through current service/REST/MCP parsed outputs. Audit ensure/status/UI consumers for conflated ready semantics and update the minimum compatibility handling. Prove active-no-dev, cold, physically replaced/stale marker, blocked continuity and observation failure, including zero compute-start/hydration calls. Update implemented architecture and agent-interface readiness definitions.

## Failure/recovery / verification

Non-running compute returns unavailable; uncertain generation/marker inspection returns safe unknown/error and no repair. A missing dev process alone is not cold. Status must not clear a source fence or renew activity.

Use current Platform unit runner from repository root: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/workspace.test.ts src/sandbox/preview-readiness.test.ts. Add only actual affected selectors after discovery. Run the existing native foundation fixture for active prepared source without a dev role; use test:runtime:sandbox:foundation with a verified nonempty selector. Then affected contracts/REST/MCP checks, typecheck/architecture/docs and fresh corepack pnpm check.434 owns hosted proof.

## Acceptance criteria

- [x] Active safely prepared source is ready/start-eligible without a managed dev process.
- [x] Process and external HTTP readiness remain independent, truthful observations.
- [x] Cold, unprepared, fenced, stale-generation and unknown evidence never become start-eligible.
- [x] Status authorizes first and never wakes, hydrates, installs, starts a role or renews workspace activity.
- [x] Shared schemas and actual REST/MCP consumers preserve safe missing-field and serialization behavior.
- [x] Focused/native/fresh deterministic evidence and current docs prove the new observation contract.

## Stop / completion report

Stop at truthful non-waking observation. No preview start, source recovery or lifecycle-policy rewrite. Use TEMPLATE completion fields: exact owner path, state/race model, config ownership, native versus mocked evidence, tests/unrun cloud, docs, deviations and debug residues.


## Completion evidence — 2026-10-13

Implemented: active prepared Working source now establishes workspace readiness and additive `preview_start` eligibility without requiring a dev role or HTTP response. Process and external preview evidence remain independent. Current producers emit eligibility in status/ensure; older-server absence remains unknown. Existing automatic dashboard viewers still require actual process/HTTP readiness. Navigation still requires a live role, and lost-ensure reconciliation cannot succeed from source readiness after that role disappears.

Engineering evidence:
- Authoritative path reused: contracts → HeadlessIdeService/AdmittedIdeOperations → readiness projection → CloudflareWorkspaceRuntime → WorkspaceManager → ProjectSandbox/SourceContinuity. REST and MCP retain the existing shared service/schema path and authorization-before-provider boundary.
- State/race model: bounded source/Git directory and prepared-marker observation is bound to the physical generation and durable established continuity, independent of in-memory DO initialization. Pending/blocked recovery, retirement uncertainty, missing/legacy/unprepared evidence and changed generation fail closed. Observation does not acquire mutation admission or guarantee later startup. No continuity record, source, activity hold or Project last-activity value is advanced by status.
- Config ownership: existing workspace command deadline, native absolute deadlines and MAX_FILE_BYTES bound observation. No interval, TTL, runtime/config option, environment variable or timeout increase. Marker/runtime compatibility versions are reused.
- Consumer proof: parsed REST and real PostgreSQL authorization/activity assertions; modern/legacy SDK HTTP output validation, safe internal-ID stripping and content-only eligibility summaries; shared schemas preserve missing additive fields and reject invalid semantic reasons. A fixture explicitly reporting a live process with unavailable source now retains that process evidence while denying start eligibility and HTTP probing.
- Shortcuts avoided: no ensure/preparation/hydration/install/start fallback, new service/status table, activity renewal, preview URL in status, source-fence override or automatic viewer enablement.

Research: checked the [current direct Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) (updated 2026-09-30): running is physical state rather than readiness, and native exec operates only inside running compute without booting stopped compute. Checked pinned Sandbox1.0.0 Files `lstat`/read types, generated native Container types, Wrangler4.147.0 and Miniflare5.20261001.0-alpha. The adapter retains direct native exec and existing Files/shim boundaries; no convenience auto-starting Container API or dependency upgrade. Native proof establishes behavior for the existing local pinned runtime; hosted behavior remains434-owned.

Tests:
- Focused Platform unit/runtime/MCP selectors:105/105 (`workspace`, `preview-readiness`, `runtime`, `mcp/tools`).
- Shared workspace contracts:6/6.
- Real PostgreSQL `ide-preview.integration`:24/24; `sandbox-hydration.integration` and `mcp-contract-regression.integration`:42/42.
- Native foundation: `test:runtime:sandbox:foundation tests/runtime/native/basic-template.runtime.test.ts -t 'observes prepared source without a dev role'`:1 selected pass,1 unrelated deselected test. Exact retained Basic source preparation without dependencies/dev role, public projection, DO reactivation despite compute `starting`, unchanged durable continuity/work hold, coordinator recovery fence, continuity risk and cold no-wake behavior. Final run26.03s test /32.80s runner;3 owned creations cleaned, zero residue.
- Scripted AX `project-discovery --json`:1/1, contract guard passed. This is scripted behavior, not real-agent/hosted evidence.
- Architecture/docs checks passed. Fresh `corepack pnpm check`:32/32 tasks successful, zero cached,5m36.844s.

Failure/recovery evidence: focused runtime cases reject stale/incompatible/missing preparation, generation changes and failed native observations without repair; unknown evidence never establishes eligibility. HTTP probes are absent without a live role. Read-only status never replays work. First native attempt reached ready source across DO reactivation but incorrectly compared an independently rescheduled work-hold alarm; corrected proof compares the durable hold and continuity. The combined native fixture then exhausted its30s outer test clock, with a late native deadline rejection; narrowed redundant marker cases to focused runtime proof without changing any clock. Both failed native attempts verified exact cleanup, as did subsequent passing runs. Initial broad gate stopped on3 obsolete exact-output assertions; focused diagnosis also exposed a fixture that deliberately reported a live role with cold source. Expectations now validate the independent observations, and the affected42/42 checks passed. MCP catalog wording was synchronized and shortened after AX rejected drift/context-budget excess; the budget was preserved.

Provider/cloud/AX evidence: local native and scripted AX evidence above. No deployment, hosted cloud proof, real-agent execution or protected customer-Project access.434 owns matching development and host rendering/preview acceptance.

Docs impact: updated architecture.md and agent-interface.md for source/process/HTTP/start-eligibility semantics, safe legacy absence and retained navigation/reconciliation admission; testing.md describes actual proof boundaries. Rechecked code-architecture.md/configuration.md: existing capability/config ownership retained, no new tuning surface.

Deviations from task: native stale-marker cases use the focused runtime mapper; native foundation proves the physical source/DO-restart and durable fence/no-wake seams. No task scope or product invariant changed.

Follow-ups intentionally not done:437 explicit agent process startup,438 active-only runtime,439 human start API,440 dashboard click flow and434 hosted acceptance. Parent435 remains open.

Debug residues: removed temporary captured logs/doc-reading scratch files after preserving bounded failure evidence here. No temporary probes, bypasses, changed clocks or owned external resources retained. Final native cleanup verified zero residue; worktree reviewed for intentional changes only.
