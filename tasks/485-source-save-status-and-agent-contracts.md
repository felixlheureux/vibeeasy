# Task 485 — Expose truthful source-save status to agents and clients

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [484](484-saved-source-revision-download.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Give agents and the dashboard one canonical account of durable source, pending work and save failures.

## Why now / dependency

Execute after 484 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/architecture.md](../docs/architecture.md)

## Current implementation / starting map

- packages/contracts/src/workspace.ts — state/ensure/edit/exec/checkpoint result schemas
- packages/contracts/src/projects.ts — checkpoint_available projection
- apps/platform/src/ide/service.ts and projects/service.ts — result producers
- apps/platform/src/ide/http.ts and MCP tool registration/instructions — canonical wire consumers
- apps/platform/src/sandbox/source-continuity.ts — recovery uncertainty facts

**Known-good pattern:** Reuse canonical Zod contracts, registerVibeEasyTool structured outputs, Project authorization and error explanation/correlation owners delivered by 450–470.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Inspect the pinned MCP SDK/server result and output-schema behavior through the existing register helper. This task adds domain state, not a replacement error envelope.
- **Configuration:** Public schema bounds belong in contracts; scheduling timing comes from 477 config and is described as a target, not an RPO guarantee. No arbitrary public provider/stack payload.
- **Applicable rules → owner → observable proof:** Canonical schema→producer→REST/MCP/client decoding must be traced and tested. Form/visual design rules are excluded here because 486 owns rendering. Preserve error fidelity and no-wake status behavior.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Integrate source coverage with 499's canonical execution identity/status: command exit, local writer settlement and save publication remain separate facts. [502](502-simple-agent-development-guidance.md) next owns full guidance reconciliation; this task owns schema/producers/consumers and directly changed wording, not an instruction receipt gate.

- One shared source-save projection distinguishes never saved, pending/saving, last completed revision, blocked/failed and observation unknown. Keep last_saved_at/revision and pending/coverage facts separate so a newer failure cannot erase the known good save.
- Do not promise current live bytes are all durable while an unobserved background writer may change them. Distinguish observed saved generation from active writer/observation uncertainty; an edit success acknowledges local application, not remote durability.
- Expose a concise concrete failure phase/cause plus error/request/operation correlation when available, using the existing safe explanation schema. Do not add INVALID_ARGUMENT for infrastructure/save failures or return empty generic causes when actual evidence exists.
- Checkpoint result references its pinned revision and separate deployment state. Project saved-source/download availability derives from completed autosave, not checkpoint_available or preview status. Remove obsolete compatibility aliases instead of duplicating fields.
- Guidance states that normal source operations prepare cold workspaces, ensure is not universally required, background saves can lag, checkpoint waits for a pin, and unknown shell outcomes require inspection. No MCP preview/browser tool is restored; Chromium remains native.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- packages/contracts/src/workspace.ts and projects.ts with public exports
- apps/platform/src/ide/service.ts and projects/service.ts projection helpers
- apps/platform/src/mcp/ workspace/project tool and instruction owners discovered from canonical registration
- evals/ax/ source-save/recovery scenarios and focused wire tests

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Define the canonical projection

**Deliverable and implementation:** Choose bounded public revision identity and schema-derived types; keep blob keys/writer epochs/provider credentials internal. Define observed coverage, latest saved time, pending failure and recovered-development-data-reset semantics. Do not use a single saved boolean for all states.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Wire producers and transports

**Deliverable and implementation:** Produce the same parsed result through REST/MCP and dashboard reads. Ensure passive status does not start compute or an application. Preserve the actual semantic failure code and original cause in internal diagnostics; update tools/list and output schema tests without duplicate full JSON text.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Update resumed-work guidance and AX cases

**Deliverable and implementation:** Replace checkpoint-only durability advice and false ensure prerequisite. Exercise edit-then-pending, save failure with recoverable older revision, cold recovery with pending loss, dev DB reset, checkpoint-deployment distinction and unknown exec inspection.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Status observation fails | Return unknown plus last durably known save if available; never synthesize cold, saved or lost state. |
| Save fails after a completed revision | Show the retained saved revision and unsaved pending work, with a concrete retry/inspect action. |
| Tool reports local command success but save pending | Do not conflate execution success with persistence; schema/guidance retain both facts. |
| Public explanation sanitizer runs | Preserve useful bounded cause/phase; redact actual secrets without replacing everything with generic text. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/contracts test src/workspace.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/ide/http.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
```

Locate and run the existing MCP instruction/discovery and AX runner for the affected scenarios; record exact selectors from package scripts. Modern/legacy host transport proof must retain its actual required coverage, without preserving obsolete fields.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (define the canonical projection) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (wire producers and transports) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (update resumed-work guidance and ax cases) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Shared source-save semantics and agent guidance are complete; do not add a second inspection tool or a save-history UI.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

