# Task 489 — Remove obsolete checkpoint durability and cut over development cleanly

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [492](492-development-db-snapshot-resource-retirement.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Leave one implemented source-autosave architecture with no legacy fallback or misleading documentation.

## Why now / dependency

Execute after 492 (following 491 snapshot removal and 503 runtime-resource retirement preparation), after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [AGENTS.md](../AGENTS.md)
- [README.md](../README.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/local-development.md](../docs/local-development.md)

## Current implementation / starting map

- AGENTS.md §§6–7,20; README.md; docs/architecture.md — current ephemeral/checkpoint/Git/source+D1 guarantees
- apps/platform/src/development-source-backups — remaining superseded source owner; 491 has removed development-db-snapshots
- apps/platform/src/sandbox/{source-backups,source-backup-store,development-source-backup-service,development-db-snapshot-service}.ts — old adapters
- packages/db/src/schema/{development-source-backups,development-db-snapshots,development-checkpoints,projects}.ts — old fields
- scripts/check-architecture.ts and check-docs.ts — old architecture assertions
- apps/platform/src/env.ts, index.ts, scripts/wrangler-config.ts and Dockerfile — composition/bindings/image

**Known-good pattern:** Reuse documented clean development schema/bootstrap and rollout commands, exact resource receipts and current-source gate. Do not write an old-to-new data migrator or a second operating mode.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Recheck pinned Cloudflare deployment/image/binding behavior using docs/local-development.md and existing rollout tooling. No new migration framework or discovery of secret values in logs.
- **Configuration:** Remove obsolete config only after consumer search. Keep one binding/environment owner; code defaults and schema state must match deployed development configuration.
- **Applicable rules → owner → observable proof:** Use the explicit VibeEasy development target and authorized clean reset. Old dev operations may be stopped/discarded; preserve unrelated repository edits and 505's completed preview retirement and optional local application startup. Remove obsolete task/docs files and keep reported test results truthful.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Deploy one coherent candidate containing 494–503, all source-save children and 491's snapshot removal, after 492's reset. Worker, native image, schema, generated bindings and tools must match. No partial rollout using old ProjectCoordinator/ProjectMaintenance state; verify retired resources are absent and the single current runtime owner is provisioned.

- One source format/store/ledger/save path is authoritative. Remove DirectoryBackup/Git-commit and source+D1-pair requirements, old continuity dead ends, obsolete aliases and unused dependencies/bindings; preserve unrelated native receipts and real unknown-effect protection.
- The human permits wiping all VibeEasy development data and affected resources if simpler. Use 492's clean target and recreate the development schema/Projects/accounts/fixtures as needed. No old dev source, SQL rows, artifact or checkpoint migration is required. Production and unrelated accounts remain outside this reset.
- No production deployment, provider move, compatibility bridge or old checkpoint importer is authorized. Resolve the actual development target first; a shared development bucket/database may be deleted and recreated. Do not add selective preservation work or compatibility machinery to avoid the authorized reset.
- Every removed test has a retained/superseded/replacement ledger. New source semantics replace obsolete Git-history/SQL-survival/server-ZIP claims; diagnostics, isolation, native failure and production migration proofs are preserved.
- Update docs with implemented behavior, unsaved-window limits, schema/config owners, operator recovery and exact deployment/setup commands in the same change. Delete obsolete feature-only docs and task/history files; rewrite mixed docs to current requirements and repair links. No archive copy is required.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- Remaining obsolete source-backup adapters and exports; verify 491 removed the entire DB snapshot feature
- PostgreSQL schema baseline/generated migration and current composition/binding projection
- Existing architecture checker clauses and replaced test owners
- Active architecture/agent/config/runtime docs plus AGENTS.md and README implemented summary
- Owned development cutover receipts through existing deployment workflow

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Audit and retire the old graph

**Deliverable and implementation:** Use rg on DirectoryBackup, sourceBackupId, backupSha256, gitCommitSha, snapshotId, currentDevelopmentCheckpointId, sourceContinuityBootstrap, prepareLocalCheckpoint and server-ZIP/checkpoint-only language. Classify each remaining occurrence; delete only obsolete behavior and replace checker assertions with new invariants. Delete obsolete feature-specific task/history records and their dead links; retain only relevant current requirements. No legacy archive or tombstone files.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Prepare a concrete clean development cutover

**Deliverable and implementation:** Record the candidate SHA, clean schema/image/binding requirements, exact owned Project resources and operation settlement. Use 492's reset/recreated infrastructure and run the documented fresh development initialization/rollout; prove deployed Worker/native image/config/schema match. No half-wired feature flag or silent legacy read fallback.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Reconcile docs and deterministic gate

**Deliverable and implementation:** Update active docs and root contract, settle diagnostics/test fixtures/temporary resources, run the fresh required full deterministic gate once on the final candidate and report any blocked external dependency. Hand exact candidate/resources to 490 for hosted acceptance.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Unexpected remaining old consumer | Trace and adapt it or create a narrow prerequisite before cutover; do not keep an undocumented compatibility path. |
| Reset ownership or active operation is unresolved | Identify the exact development target, stop old writers and perform the authorized reset; inspect unknown effects, without preserving obsolete data by default. |
| Schema/image/Worker revisions differ | Stop acceptance and reconcile the serving candidate; source sync alone is not deployment proof. |
| Cutover fails after partial effect | Inspect durable receipts and actual deployed state; no blind reset/retry or claim of completed rollout. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

This task owns code/doc retirement and development cutover evidence, not a substitute hosted acceptance. Re-run sizing if new behavior remains; implementation belongs in the owning prior child or a new narrow task, not an oversized cleanup rewrite.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [AGENTS.md](../AGENTS.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [README.md](../README.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/local-development.md](../docs/local-development.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (audit and retire the old graph) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (prepare a concrete clean development cutover) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (reconcile docs and deterministic gate) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

One coherent implementation is deployed to the owned development target with fresh deterministic proof; begin 490 without claiming hosted behavior already passed.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

