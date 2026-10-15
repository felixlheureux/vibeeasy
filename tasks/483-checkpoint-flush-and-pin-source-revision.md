# Task 483 — Make checkpoint flush and pin a saved source revision

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [482](482-deployment-build-from-saved-source-revision.md)
**Open questions:** none

## Goal

Turn checkpoint into a durable source barrier followed by the existing unique deployment intent.

### Why now / dependency

Execute after 482 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/ide/development-checkpoint-service.ts and development-checkpoints.ts
- apps/platform/src/development-source/save-service.ts — bounded flush/target capture
- apps/platform/src/deployments/intent.ts — revision pin input only
- apps/platform/src/sandbox/workspace.ts and ide/runtime.ts — remove quiescing checkpoint path

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Checkpoint is flush/pin/declare and no longer performs heavy backup orchestration. Public save status and automatic retirement are later tasks.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [482](482-deployment-build-from-saved-source-revision.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)

### Current implementation / starting map

- apps/platform/src/ide/development-checkpoint-service.ts — current quiesce/backup/snapshot orchestration
- apps/platform/src/ide/development-checkpoints.ts — stage/finalize and deployment declaration
- apps/platform/src/deployments/intent.ts — unique checkpoint intent and post-commit handoff
- apps/platform/src/sandbox/workspace.ts — prepareLocalCheckpoint and local application shutdown
- apps/platform/src/ide/automatic-checkpoint.ts — old maintenance caller (retired by 487)

**Known-good pattern:** Reuse existing authorized Project admission, checkpoint/deployment identity and post-commit Workflow delivery reconciliation. No new caller-generated retry token or separate publishing queue.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Use PostgreSQL atomic transaction/constraint semantics and existing Workflow handoff protocol. R2 upload completion alone cannot commit the checkpoint.
- **Configuration:** Reuse checkpoint operation/deadline owner; classify bounded source capture versus upload clocks. No arbitrary longer MCP timeout or infinite polling.
- **Applicable rules → owner → observable proof:** Maintain canonical public checkpoint schema until 485 updates producers/consumers together. Source-save failures preserve detailed original causes from 450–470.

### Locked decisions / invariants

- Checkpoint selects a bounded target under source mutation admission, waits for that revision's publication, and atomically records its immutable reference plus deployment intent. Subsequent edits remain pending and cannot change the pinned release.
- Never hold runtime mutation admission or a SQL transaction over remote uploads. Existing foreground mutation may need to settle before target capture; continuing changes yield an explicit busy/capture failure, not an old revision presented as current.
- No dev/semantic role shutdown, container snapshot, Git commit or development SQL export is required merely to pin source. An unchanged source revision is reused without another blob upload.
- Cold workspace may pin latest saved source without waking only when no newer pending/unknown work needs reconciliation. A save failure cannot trigger deployment of a stale fallback or alter current production.
- Lost pin/commit/handoff response is reconciled through the same durable intent. Success means source pin committed; deployment status/handoff remains separately truthful.

**Atomic consumer handoff:** activate 482's revision-based builder at the same canonical composition boundary that starts creating revision-pinned checkpoints; include the checkpoint source-reference schema/constraints and current producer updates. Delete the now-unused old selector, rather than carrying a fallback to a DirectoryBackup checkpoint. Existing development data may be reset at 489; no old-row converter is required.

### Separate durability, verification and publication

**Saved** means the exact captured bytes were published durably; it does not certify application-level consistency or passing checks. **Verified** describes actual checks against an identified revision and their result, never a blanket property inferred from saving. **Release queued** means an admitted deployment intent, and **Live** means the confirmed active release. Background save/retirement creates no deployment intent. A user-requested checkpoint follows the existing explicit release policy, pins exact source and may queue deployment; it does not claim Live until confirmation. Keep verification presentation conditional on real evidence rather than adding a new status subsystem. Test saved-but-invalid code, a pending build and a failed release with previous Live intact.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Checkpoint durably pins its bounded captured target and one deployment intent without stopping application roles or capturing development SQL; later edits cannot alter the selected release. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (replace heavy checkpoint orchestration) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove races and stale-source rejection) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Save fails before publication | No successful checkpoint/deployment intent for incomplete source; expose actual save phase and retain older saved data. |
| SQL pin commit outcome unknown | Inspect the same checkpoint/intent before retrying; do not create duplicate deployment. |
| Workflow delivery fails after committed pin | Report committed checkpoint with pending delivery using existing reconciliation; do not falsely say source was not saved. |
| Foreground mutation remains unresolved | Return inspect-first/busy evidence; do not cancel it or release its mutation ownership to force checkpoint. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Add the source flush boundary

**Deliverable and implementation:** Implement one flush operation on the autosave service that captures/selects a target and awaits publication within existing bounded operation ownership. Reuse in-flight matching work, allow later mutations after capture, and surface pending/unknown outcomes with operation/request correlation.

### Milestone 2 — Replace heavy checkpoint orchestration

**Deliverable and implementation:** Remove source archive/Git and development SQL steps from the canonical service. Pin sourceRevisionId plus 479 applicability and unique deployment intent in one short transaction; preserve authorized retry and Workflow handoff semantics.

### Milestone 3 — Prove races and stale-source rejection

**Deliverable and implementation:** Exercise checkpoint concurrent with later edits, duplicate/lost responses, upload/publish failure, no-op checkpoint, cold known-safe pin and cold unknown-pending rejection. Verify a running local application remains running across capture/upload.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/git-checkpoint.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/checkpoint-quiescence.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-checkpoint.integration.test.ts
```

Rename obsolete Git/quiescence test owners only with an assertion mapping; preserve unique intent and unknown-result cases. Provider independence of R1 build and local application continuity is accepted in 490.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`483-checkpoint-flush-and-pin-source-revision`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

