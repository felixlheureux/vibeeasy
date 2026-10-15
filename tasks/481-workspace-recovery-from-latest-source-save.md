# Task 481 — Recover working files from the latest completed source save

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [480](480-disposable-development-database-recovery.md)
**Open questions:** none

## Goal

Make a fresh development container recover the latest completed autosave without overwriting uncertain live work.

### Why now / dependency

Execute after 480 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/ide/workspace-source.ts and runtime.ts
- apps/platform/src/sandbox/workspace.ts, project-sandbox.ts and source-continuity.ts
- apps/platform/src/development-source/restore.ts (new narrow verified materializer, reusable by 482)
- apps/platform/src/development-source/ledger.ts — writer handoff/reconciliation

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Fresh source recovery and non-overwrite behavior are proven; do not change release input or 505's hosted-preview removal.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [480](480-disposable-development-database-recovery.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/project-vocabulary.md](../docs/project-vocabulary.md)

### Current implementation / starting map

- apps/platform/src/ide/workspace-source.ts — currentCheckpoint and template resolution
- apps/platform/src/ide/development-checkpoints.ts — currentForHydration / resolveForRestore
- apps/platform/src/sandbox/workspace.ts — ensure/source hydration/prepared markers
- apps/platform/src/sandbox/project-sandbox.ts — restoreSource and physical generation
- apps/platform/src/sandbox/source-continuity.ts — uncovered-work and bootstrap evidence

**Known-good pattern:** Reuse existing absent-root admission, pinned filesystem paths and Project generation probes. Reuse 472 manifest validation, 474 object reads and 475 exact revision selection.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Read R2 strong consistency and immutable read ordering from 471; verify installed SDK physical-generation semantics from current adapter/types. Do not infer source absence from process lists or DO eviction.
- **Configuration:** Reuse capture/source quotas and existing bounded preparation clocks. Do not increase ensure deadlines to conceal deadlocks; record any genuinely distinct restore bound in RuntimeConfig.
- **Applicable rules → owner → observable proof:** Generation/ownership checks are correctness invariants. Public status remains a later contracts concern; provider object keys and credentials never enter tool results.

### Locked decisions / invariants

- This task supplies verified source materialization; [501](501-source-preserving-workspace-recovery.md), next in the queue, reconciles command/lifecycle failure and intentional replacement. Preserve 497's source-only preparation and 498's independent observations. Hydration must not require dependencies, dev/semantic roles or local DB success.

- Only authoritative absence/replacement of the physical source generation authorizes fresh restore. Failed observations or a cold-looking status do not permit destructive overwrite.
- Select the latest completed autosave from PostgreSQL, hold its reader/reference ownership through materialization, verify every object/hash/size/mode, then publish the prepared marker. A corrupt/missing saved object never triggers fallback to template or an old checkpoint.
- Reconcile an unsettled uploaded save before writer-epoch handoff when possible; fence old attempts before accepting a replacement writer. Work known to be newer but not durable is reported as possibly lost, not silently declared saved.
- A pending-loss fact must not permanently prevent opening verified recoverable source on a genuinely fresh generation. Preserve incident evidence and the latest durable revision; use template bootstrap only when no saved source has ever existed.
- Restore excludes dependencies and local Git history. Initialize a local baseline without hooks/filters and without inventing durable history; package install and dev DB migration failures remain separate from source restore.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Fresh compute restores the latest completed, integrity-verified saved revision after authoritative replacement; uncertain live files are never overwritten and corrupt saved source never falls back silently. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (materialize a verified tree) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove interrupted and concurrent recovery) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Live generation/source continuity observation fails | Return actionable inspect-first evidence; do not delete, rehydrate or use template. |
| Fresh generation plus known unsaved changes lost | Recover the latest complete save and retain an explicit pending-loss warning. |
| Manifest/blob absent or corrupt | Keep recovery incomplete with revision/object category and cause; never downgrade to older source. |
| Response lost after prepared marker commits | Inspect marker/revision/generation and resume the same restore, not a new destructive operation. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Select and fence the recovery target

**Deliverable and implementation:** Replace checkpoint-pair selection with latest-source ledger selection, pending-attempt reconciliation and writer handoff. Distinguish never-saved bootstrap, known saved revision, pending loss and corrupt durable source explicitly.

### Milestone 2 — Materialize a verified tree

**Deliverable and implementation:** Build a bounded manifest materializer using the native safe file path owner. Restore into an owned absent staging/root, verify complete contents and final revision identity before admission. Incomplete restore remains marked incomplete and cannot be a success on retry.

### Milestone 3 — Prove interrupted and concurrent recovery

**Deliverable and implementation:** Test live unknown state does not overwrite, fresh generation restores the exact autosave, interrupted restore retries safely, late old publication is fenced, and dependency/DB failures do not erase source evidence.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/project-vocabulary.md](../docs/project-vocabulary.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/sandbox-hydration.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/checkpoint-continuity.runtime.test.ts tests/runtime/native/source-recovery.runtime.test.ts
```

Use real native bytes for overwrite prevention, checksum failure, rename/delete/empty/binary/executable fidelity and interrupted restore. In 490 destroy compute after a confirmed autosave without making a checkpoint.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`481-workspace-recovery-from-latest-source-save`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
