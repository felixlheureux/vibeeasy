# Task 485 — Expose truthful source-save status to agents and clients

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [484](484-saved-source-revision-download.md)
**Open questions:** none

## Goal

Give agents and the dashboard one canonical account of durable source, pending work and save failures.

### Why now / dependency

Execute after 484 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- packages/contracts/src/workspace.ts and projects.ts with public exports
- apps/platform/src/ide/service.ts and projects/service.ts projection helpers
- apps/platform/src/mcp/ workspace/project tool and instruction owners discovered from canonical registration
- evals/ax/ source-save/recovery scenarios and focused wire tests

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Shared source-save semantics and agent guidance are complete; do not add a second inspection tool or a save-history UI.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [484](484-saved-source-revision-download.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/architecture.md](../docs/architecture.md)

### Current implementation / starting map

- packages/contracts/src/workspace.ts — state/ensure/edit/exec/checkpoint result schemas
- packages/contracts/src/projects.ts — checkpoint_available projection
- apps/platform/src/ide/service.ts and projects/service.ts — result producers
- apps/platform/src/ide/http.ts and MCP tool registration/instructions — canonical wire consumers
- apps/platform/src/sandbox/source-continuity.ts — recovery uncertainty facts

**Known-good pattern:** Reuse canonical Zod contracts, registerVibeEasyTool structured outputs, Project authorization and error explanation/correlation owners delivered by 450–470.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Inspect the pinned MCP SDK/server result and output-schema behavior through the existing register helper. This task adds domain state, not a replacement error envelope.
- **Configuration:** Public schema bounds belong in contracts; scheduling timing comes from 477 config and is described as a target, not an RPO guarantee. No arbitrary public provider/stack payload.
- **Applicable rules → owner → observable proof:** Canonical schema→producer→REST/MCP/client decoding must be traced and tested. Form/visual design rules are excluded here because 486 owns rendering. Preserve error fidelity and no-wake status behavior.

### Locked decisions / invariants

- Integrate source coverage with 499's canonical execution identity/status: command exit, local writer settlement and save publication remain separate facts. [502](502-simple-agent-development-guidance.md) next owns full guidance reconciliation; this task owns schema/producers/consumers and directly changed wording, not an instruction receipt gate.

- One shared source-save projection distinguishes never saved, pending/saving, last completed revision, blocked/failed and observation unknown. Keep last_saved_at/revision and pending/coverage facts separate so a newer failure cannot erase the known good save.
- Do not promise current live bytes are all durable while an unobserved background writer may change them. Distinguish observed saved generation from active writer/observation uncertainty; an edit success acknowledges local application, not remote durability.
- Expose a concise concrete failure phase/cause plus error/request/operation correlation when available, using the existing safe explanation schema. Do not add INVALID_ARGUMENT for infrastructure/save failures or return empty generic causes when actual evidence exists.
- Checkpoint result references its pinned revision and separate deployment state. Project saved-source/download availability derives from completed autosave, not checkpoint_available or preview status. Remove obsolete compatibility aliases instead of duplicating fields.
- Guidance states that normal source operations prepare cold workspaces, ensure is not universally required, background saves can lag, checkpoint waits for a pin, and unknown shell outcomes require inspection. No MCP preview/browser tool is restored; Chromium remains native.

### Separate durability, verification and publication

**Saved** means the exact captured bytes were published durably; it does not certify application-level consistency or passing checks. **Verified** describes actual checks against an identified revision and their result, never a blanket property inferred from saving. **Release queued** means an admitted deployment intent, and **Live** means the confirmed active release. Background save/retirement creates no deployment intent. A user-requested checkpoint follows the existing explicit release policy, pins exact source and may queue deployment; it does not claim Live until confirmation. Keep verification presentation conditional on real evidence rather than adding a new status subsystem. Test saved-but-invalid code, a pending build and a failed release with previous Live intact.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: REST/MCP and dashboard consumers share one source-save projection that distinguishes pending work, known saved revision, save failure and unknown observation from execution or deployment success. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (wire producers and transports) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (update resumed-work guidance and ax cases) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Status observation fails | Return unknown plus last durably known save if available; never synthesize cold, saved or lost state. |
| Save fails after a completed revision | Show the retained saved revision and unsaved pending work, with a concrete retry/inspect action. |
| Tool reports local command success but save pending | Do not conflate execution success with persistence; schema/guidance retain both facts. |
| Public explanation sanitizer runs | Preserve useful bounded cause/phase; redact actual secrets without replacing everything with generic text. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Define the canonical projection

**Deliverable and implementation:** Choose bounded public revision identity and schema-derived types; keep blob keys/writer epochs/provider credentials internal. Define observed coverage, latest saved time, pending failure and recovered-development-data-reset semantics. Do not use a single saved boolean for all states.

### Milestone 2 — Wire producers and transports

**Deliverable and implementation:** Produce the same parsed result through REST/MCP and dashboard reads. Ensure passive status does not start compute or an application. Preserve the actual semantic failure code and original cause in internal diagnostics; update tools/list and output schema tests without duplicate full JSON text.

### Milestone 3 — Update resumed-work guidance and AX cases

**Deliverable and implementation:** Replace checkpoint-only durability advice and false ensure prerequisite. Exercise edit-then-pending, save failure with recoverable older revision, cold recovery with pending loss, dev DB reset, checkpoint-deployment distinction and unknown exec inspection.

## Removal and documentation

### Documentation impact

- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/contracts test src/workspace.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/ide/http.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
```

Locate and run the existing MCP instruction/discovery and AX runner for the affected scenarios; record exact selectors from package scripts. Modern/legacy host transport proof must retain its actual required coverage, without preserving obsolete fields.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`485-source-save-status-and-agent-contracts`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

