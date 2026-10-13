# Task 436 — Observe Active Workspaces Independently of the App Server

**Status:** Queued — 2026-10-12. **Priority:** P1. **Parent:** [435](435-human-controlled-preview-plan.md). **After:** [433](433-browser-run-retirement.md). **Next:** [437](437-explicit-development-process-start.md).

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

- [ ] Active safely prepared source is ready/start-eligible without a managed dev process.
- [ ] Process and external HTTP readiness remain independent, truthful observations.
- [ ] Cold, unprepared, fenced, stale-generation and unknown evidence never become start-eligible.
- [ ] Status authorizes first and never wakes, hydrates, installs, starts a role or renews workspace activity.
- [ ] Shared schemas and actual REST/MCP consumers preserve safe missing-field and serialization behavior.
- [ ] Focused/native/fresh deterministic evidence and current docs prove the new observation contract.

## Stop / completion report

Stop at truthful non-waking observation. No preview start, source recovery or lifecycle-policy rewrite. Use TEMPLATE completion fields: exact owner path, state/race model, config ownership, native versus mocked evidence, tests/unrun cloud, docs, deviations and debug residues.
