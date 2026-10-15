# Task 489 — Remove obsolete checkpoint durability and cut over development cleanly

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [492](492-development-db-snapshot-resource-retirement.md)
**Open questions:** none

## Goal

Required local predecessor: [529](529-workspace-request-budget-acceptance.md) must pass before 492/this cutover. Preserve its request-count/config evidence in the deployed candidate; [504](504-workspace-reliability-hosted-acceptance.md) owns hosted confirmation.

Leave one implemented source-autosave architecture with no legacy fallback or misleading documentation.

### Why now / dependency

Execute after 492 (following 491 snapshot removal and 503 runtime-resource retirement preparation), after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- Remaining obsolete source-backup adapters and exports; verify 491 removed the entire DB snapshot feature
- PostgreSQL schema baseline/generated migration and current composition/binding projection
- Existing architecture checker clauses and replaced test owners
- Active architecture/agent/config/runtime docs plus AGENTS.md and README implemented summary
- Owned development cutover receipts through existing deployment workflow

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

One coherent implementation is deployed to the owned development target with fresh deterministic proof; begin 490 without claiming hosted behavior already passed.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [492](492-development-db-snapshot-resource-retirement.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [AGENTS.md](../AGENTS.md)
- [README.md](../README.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/local-development.md](../docs/local-development.md)

### Current implementation / starting map

- AGENTS.md §§6–7,20; README.md; docs/architecture.md — current ephemeral/checkpoint/Git/source+D1 guarantees
- apps/platform/src/development-source-backups — remaining superseded source owner; 491 has removed development-db-snapshots
- apps/platform/src/sandbox/{source-backups,source-backup-store,development-source-backup-service,development-db-snapshot-service}.ts — old adapters
- packages/db/src/schema/{development-source-backups,development-db-snapshots,development-checkpoints,projects}.ts — old fields
- scripts/check-architecture.ts and check-docs.ts — old architecture assertions
- apps/platform/src/env.ts, index.ts, scripts/wrangler-config.ts and Dockerfile — composition/bindings/image

**Known-good pattern:** Reuse documented clean development schema/bootstrap and rollout commands, exact resource receipts and current-source gate. Do not write an old-to-new data migrator or a second operating mode.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Recheck pinned Cloudflare deployment/image/binding behavior using docs/local-development.md and existing rollout tooling. No new migration framework or discovery of secret values in logs.
- **Configuration:** Remove obsolete config only after consumer search. Keep one binding/environment owner; code defaults and schema state must match deployed development configuration.
- **Applicable rules → owner → observable proof:** Use the explicit VibeEasy development target and authorized clean reset. Old dev operations may be stopped/discarded; preserve unrelated repository edits and 505's completed preview retirement and optional local application startup. Remove obsolete task/docs files and keep reported test results truthful.

### Locked decisions / invariants

- Deploy one coherent candidate containing 494–503, all source-save children and 491's snapshot removal, after 492's reset. Worker, native image, schema, generated bindings and tools must match. No partial rollout using old ProjectCoordinator/ProjectMaintenance state; verify retired resources are absent and the single current runtime owner is provisioned.

- One source format/store/ledger/save path is authoritative. Remove DirectoryBackup/Git-commit and source+D1-pair requirements, old continuity dead ends, obsolete aliases and unused dependencies/bindings; preserve unrelated native receipts and real unknown-effect protection.
- The human permits wiping all VibeEasy development data and affected resources if simpler. Use 492's clean target and recreate the development schema/Projects/accounts/fixtures as needed. No old dev source, SQL rows, artifact or checkpoint migration is required. Production and unrelated accounts remain outside this reset.
- No production deployment, provider move, compatibility bridge or old checkpoint importer is authorized. Resolve the actual development target first; a shared development bucket/database may be deleted and recreated. Do not add selective preservation work or compatibility machinery to avoid the authorized reset.
- Every removed test has a retained/superseded/replacement ledger. New source semantics replace obsolete Git-history/SQL-survival/server-ZIP claims; diagnostics, isolation, native failure and production migration proofs are preserved.
- Update docs with implemented behavior, unsaved-window limits, schema/config owners, operator recovery and exact deployment/setup commands in the same change. Delete obsolete feature-only docs and task/history files; rewrite mixed docs to current requirements and repair links. No archive copy is required.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

### Additional coherent-cutover prerequisites

Include completed 515/516 and 519–522 in this candidate: archive/reopen contracts, UI, runtime guards and archived_at/index are removed, and no custom pg subclass/overrides/private-field access remains. Preserve all Project rows/IDs/source/Live when applying archival removal; any separate development reset still requires the existing 492 ownership ledger. Fresh and upgraded PostgreSQL schemas, formerly archived retained rows and retained creation/quota/authorization behavior must pass. Reconcile active docs and generated clients; no partial rollout of the earlier staged interface/client migrations.

## Behavior and acceptance

- [ ] AC1: One coherent authorized development candidate runs the new source/runtime model with old snapshot, coordinator, backup and compatibility paths removed; production remains outside the reset. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (prepare a concrete clean development cutover) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (reconcile docs and deterministic gate) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Unexpected remaining old consumer | Trace and adapt it or create a narrow prerequisite before cutover; do not keep an undocumented compatibility path. |
| Reset ownership or active operation is unresolved | Identify the exact development target, stop old writers and perform the authorized reset; inspect unknown effects, without preserving obsolete data by default. |
| Schema/image/Worker revisions differ | Stop acceptance and reconcile the serving candidate; source sync alone is not deployment proof. |
| Cutover fails after partial effect | Inspect durable receipts and actual deployed state; no blind reset/retry or claim of completed rollout. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Audit and retire the old graph

**Deliverable and implementation:** Use rg on DirectoryBackup, sourceBackupId, backupSha256, gitCommitSha, snapshotId, currentDevelopmentCheckpointId, sourceContinuityBootstrap, prepareLocalCheckpoint and server-ZIP/checkpoint-only language. Classify each remaining occurrence; delete only obsolete behavior and replace checker assertions with new invariants. Delete obsolete feature-specific task/history records and their dead links; retain only relevant current requirements. No legacy archive or tombstone files.

### Milestone 2 — Prepare a concrete clean development cutover

**Deliverable and implementation:** Record the candidate SHA, clean schema/image/binding requirements, exact owned Project resources and operation settlement. Use 492's reset/recreated infrastructure and run the documented fresh development initialization/rollout; prove deployed Worker/native image/config/schema match. No half-wired feature flag or silent legacy read fallback.

### Milestone 3 — Reconcile docs and deterministic gate

**Deliverable and implementation:** Update active docs and root contract, settle diagnostics/test fixtures/temporary resources, run the fresh required full deterministic gate once on the final candidate and report any blocked external dependency. Hand exact candidate/resources to 490 for hosted acceptance.

## Removal and documentation

### Documentation impact

- [AGENTS.md](../AGENTS.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [README.md](../README.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/local-development.md](../docs/local-development.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

This task owns code/doc retirement and development cutover evidence, not a substitute hosted acceptance. Re-run sizing if new behavior remains; implementation belongs in the owning prior child or a new narrow task, not an oversized cleanup rewrite.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`489-source-autosave-clean-development-cutover`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

