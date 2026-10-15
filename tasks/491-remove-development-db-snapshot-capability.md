# Task 491 — Remove the development DB snapshot capability completely

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [488](488-source-revision-retention-and-cleanup.md)
**Open questions:** none

## Goal

Remove the development DB snapshot feature entirely, rather than preserve an optional implementation. The human explicitly chose removal until a demonstrated use case warrants a new design based on the project state at that future time. No disabled flag, spare service/port, reserved table, placeholder hook, dormant SDK adapter or dependency may remain just for possible reintroduction.

**Human override:** obsolete snapshot/source-pair code, documentation and task/history files must be deleted or rewritten to current requirements, not archived or retained as a legacy layer. VibeEasy development data and affected resources may be wiped and recreated; no migration or preservation work is required. This overrides earlier clauses preserving obsolete records. Existing Git history is sufficient; do not rewrite Git history.

The baseline is main d8a8ce9346010c7e74fa9b911a58cac2a538dca1. Re-read main and 479–488, including 480's decoupling, before editing. Retain current diagnostic behavior and unrelated in-flight repository edits. Old development operations/data may be stopped/discarded for the authorized clean reset.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

Own only the stated outcome and the named implementation/verification boundaries. Adjacent exports, tests and docs may change only to deliver it. Preserve unrelated work, exact fixture ownership and the exclusions in the decisions below.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 simplification. **Recorded admission:** Planned; executable.
**Parent:** [471](471-background-source-autosave-plan.md). **After:** [488](488-source-revision-retention-and-cleanup.md). **Before:** [503](503-retired-workspace-coordination-removal.md), then [492](492-development-db-snapshot-resource-retirement.md), then [489](489-source-autosave-clean-development-cutover.md).
Task [480](480-disposable-development-database-recovery.md) decouples normal behavior; this task removes its obsolete implementation and documentation. [492](492-development-db-snapshot-resource-retirement.md) performs the authorized clean development reset, then 489 deploys and verifies the replacement. [490](490-source-autosave-hosted-acceptance.md) verifies the complete result.

### Required context / engineering-quality gate

Read AGENTS.md, TEMPLATE.md, docs/{task-authoring,architecture,code-architecture,configuration,testing,debugging,platform-infrastructure,local-development}.md and parent 471.

- **Authoritative path:** trace checkpoint/workspace composition → snapshot export/import/store → PostgreSQL snapshot identity → config/binding. All callers must already use source-only semantics; adapt remaining canonical callers rather than retain a dead compatibility path.
- **Reuse:** existing Drizzle clean-development baseline generation, config contract/projection, scoped DB fixture and architecture checker. Do not add an AST-enforcement framework or generic feature-retirement tool.
- **State/race/retry:** identify the exact development target and stop old writers before the clean reset. Existing dev snapshots, sources and artifacts do not need preservation or migration. Removing code alone is not proof that deployed old writers stopped.
- **Trust:** identify the development account/namespace before resetting it; no customer SQL or credentials are needed in the task evidence. Production and unrelated accounts are outside this development reset.
- **External guarantees:** removal needs current repository call-graph and pinned Drizzle/Wrangler types, not new provider assumptions. 492 owns R2/OpenTofu guarantees.
- **Config:** delete snapshot-only policy keys, environment overrides and generated bindings; retain settings used by real source or production operations under their correct semantic owner.
- **Rules → proof:** one canonical schema/config owner; actual fresh PostgreSQL catalog proves tables/columns/enum absence; generated Worker configuration and typechecks prove no snapshot binding dependency; retained native D1/migration tests prove legitimate behavior survives.
- **Timeouts:** none added or increased. A retained-test timeout follows docs/testing.md's unchanged focused reproduction and cause analysis.

### Current implementation / exact starting map

| Owner | Removal or adaptation |
| --- | --- |
| apps/platform/src/development-db-snapshots/{service,r2-store,stream,types}.ts | Delete feature-only orchestration, store, contracts and stream helper when the call graph confirms no unrelated use |
| apps/platform/src/ide/development-db-restore.ts | Delete snapshot restore service and all composition references |
| apps/platform/src/sandbox/{development-db-snapshot-service,development-db-snapshots,development-db-import}.ts | Remove snapshot export/import capabilities and helpers; preserve normal local D1 setup/migrations |
| apps/platform/src/ide/{development-checkpoint-service,development-checkpoints,runtime}.ts; sandbox/{workspace,native-io,project-sandbox}.ts | Remove remaining snapshot parameters, callbacks, receipts, quiescence and source+SQL pairing requirements |
| packages/db/src/schema/development-db-snapshots.ts; development-checkpoints.ts; schema/index.ts | Remove developmentDbSnapshots, development_db_snapshot_status, snapshotId/snapshot_id and Project/checkpoint snapshot FKs/indexes/exports |
| packages/db/{migrations,baseline.sql,scripts/complete-baseline.ts} | Regenerate the clean development schema and its metadata through current tooling; preserve unrelated trigger/seed invariants |
| packages/config/src/{policy,contract}.ts and exports/projections | Remove quota.snapshots.maxSnapshotBytes, runtime snapshots export/import/transfer clocks and VIBEEASY_QUOTA_MAX_SNAPSHOT_BYTES where snapshot-only |
| apps/platform/scripts/wrangler-config.ts; src/env.ts; worker-configuration.d.ts; native/test configuration | Remove DEVELOPMENT_DB_SNAPSHOTS binding and generated type/mock requirements; regenerate, do not hand-edit generated declarations |
| API/MCP/UI, error/telemetry catalogs, image packaging, dependency manifests and lockfile | Find/remove active snapshot-only fields, labels, routes, descriptions, dependencies and bundled helpers; preserve shared error infrastructure and real D1 tools |

Paths are starting points, not proof every listed module still exists after predecessors. Record exact surviving functions/callers before editing.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: no supported or dormant development DB snapshot capability in the active code/schema/config graph. Three coupled boundaries: snapshot adapters, relational schema, and application configuration/composition. Maximum three milestones. This is deletion/adaptation after all consumers have changed, not new recovery behavior. Expect one focused reviewable change; if the current caller graph requires a new independent design or exceeds a roughly 30–90 minute implementation, split before coding. Do not expand this task into provider cleanup or another source redesign.

### Locked decisions / scope

Remove every snapshot-specific active implementation and reference. Do not remove local development D1, migrations/seed support, production D1, production recovery protections, source revisions, deployment artifact storage or generic SDK functionality that has an independent retained caller.

For 492, identify the actual development environment/account, managed resources and writer shutdown method. Whole affected development buckets/databases/Project state can be deleted and recreated; do not inventory or migrate every old object just to preserve it. Do not preserve a runtime snapshot table for cleanup.

An occurrence of the word snapshot is not automatically this feature: test snapshots, Drizzle schema metadata and production-provider recovery have different meanings. Classify these explicitly. Obsolete snapshot/source-pair documents and dedicated historical task files are part of removal; repair their incoming links. Update mixed documents to retain only relevant current content. No generic grep result can justify deleting unrelated behavior.

**Expected to change:** the three coupled ownership groups above, their tests, exports, generated schema/config and current docs. **May change:** adjacent callers/checker clauses solely to prove absence. **Do not change:** live cloud resources (492), production data or unrelated features. Old feature-specific task/docs files are explicitly in scope for deletion; do not create tombstone or archive copies. Public-facing mentions must be removed through canonical contracts, not hidden in adapters.

Open choices: small file deletion order and focused test placement. Whether to preserve an optional snapshot capability is no longer an open choice.

## Behavior and acceptance

- [ ] AC1: Active code/contract/native/image graph contains no development DB snapshot capability or dormant entry point.
- [ ] AC2: Fresh schema has no development DB snapshot table, enum, checkpoint FK/column or exported model.
- [ ] AC3: Snapshot-only binding/config/env override/error/catalog/dependency references are removed and generated outputs agree.
- [ ] AC4: Shared source/deployment storage, warm local D1, normal migrations and production database behavior remain correct.
- [ ] AC5: Tests/docs/checkers are reconciled with exact retained/superseded assertions and no future-feature stubs.
- [ ] AC6: Obsolete snapshot docs/task/history copies are removed or rewritten, links repaired, and the clean development reset target map is handed to 492.
- [ ] AC7: Focused/required gates pass on the recorded candidate; no unknown or unrun external result is called complete removal.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery

| Condition | Required behavior |
| --- | --- |
| A current source/production consumer still reads snapshot metadata | Resolve that canonical dependency before deletion; do not create an alias or default that silently skips D1 |
| Old metadata is unnecessary after the reset | Delete it; use the development resource map to reset targets, without exporting old database data |
| Old native task remains active during cutover | Retain its exact settlement ownership; do not assume new code ended it |
| A shared dev bucket contains old source/build artifacts | Reset/recreate it under the new current owner if simpler; no need to preserve old development artifacts |
| Fixture removal lowers unrelated coverage | Move the meaningful assertion to its retained owner; do not delete it to make the suite green |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Establish the removal and resource handoff inventory

**Deliverable:** exact active caller/reference graph and clean-reset target map.

Search the feature symbols, DB names, binding, policy keys, snapshot-only error codes and SQL object prefix. Trace imports/callers in both directions, including tests, generated types, image helpers and scripts. Inspect shared usage before deleting an apparently generic helper. Map old snapshot tests to removed feature assertions versus retained DB isolation/migration/warm-state assertions.

**Validate:** no unresolved production applicability dependency from 479; the development reset can identify its managed targets without snapshot metadata. Shared storage can be recreated for the new source/artifact purpose; no old data preservation requirement remains.

### Milestone 2 — Delete code, schema and config through canonical owners

**Deliverable:** a buildable snapshot-free application graph and fresh schema definition.

Remove adapters/contracts/composition and their exports; eliminate snapshot-only columns/enum/FKs/indexes. Use the current clean-development schema generation process, with the authorized reset performed by 492 and fresh initialization in 489. No translator/backfill or runtime compatibility reader. Remove config overrides/bindings and regenerate Worker types; delete unused image/dependency entries only after checking retained consumers.

**Validate:** affected package typechecks/config projections; real fresh PostgreSQL catalog has no feature table/enum/column; ordinary source save, source-only checkpoint and production database applicability still execute without a snapshot capability.

### Milestone 3 — Close references and retained-behavior proof

**Deliverable:** active docs/tests/checkers describe the feature's absence, with no dormant implementation.

Update architecture, agent guidance, infrastructure docs and applicable root contract in the same change. Delete obsolete feature-only docs/tasks (starting with tasks 85/87 and their actual incoming references); rewrite mixed documents rather than leaving legacy instructions. Delete obsolete migration/baseline artifacts if the current clean-schema tooling can regenerate a coherent baseline. No archived copies or compatibility migration chain is required for development. Remove obsolete export/import tests and fixture bundles; move their still-relevant containment, stream-error, warm-D1 and migration assertions to retained owners where they are genuinely needed. Extend an existing narrow checker/absence assertion with a positive and negative example only where it prevents actual reintroduction; do not create a new general framework.

**Validate:** search active tracked files plus generated build/image/config outputs; review ignored local configs separately without printing secrets. Remove legacy-feature references, including historical copies in the current checkout. Remaining uses must belong to current test tooling, schema metadata or production features, not a retained dev-snapshot design. No future-feature stub or disabled switch passes the gate.

## Removal and documentation

### Documentation impact

Update active architecture, configuration, infrastructure, agent-interface and local-development descriptions. Delete obsolete snapshot-specific docs/task files and repair references; do not retain them in an archive directory. Git history already records the old implementation. Future reintroduction requires a new researched task/design against the then-current architecture; no reserved code, schema or operational resources now.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repo root, inspect actual discovery and use the existing runners:

~~~bash
corepack pnpm --filter @vibeeasy/config test
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts tests/integration/project-development-state.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm docs:check
~~~

Verify the retained native DB runner still discovers real local-D1/migration tests after removing export/import-only owners. Add catalog absence assertions to the existing migration integration test. Snapshot-only prior owners include development-db-snapshots.integration.test.ts, development-db-snapshot-r2.runtime.test.ts, runtime-node/local-d1-export.runtime.test.ts and colocated import/export tests; classify each before deletion.

Run focused checks while editing and required final deterministic validation on the final candidate. 492 owns the development reset/resource absence; 489 owns fresh deployment/schema initialization; 490 owns integrated hosted acceptance. No mocks presented as real PostgreSQL/native proof.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`491-remove-development-db-snapshot-capability`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Stop when application removal is proven and 489/492 have the concrete handoff. Do not delete cloud resources here or begin the next product feature.

Report **Implemented; Engineering evidence; Research; Tests; Failure/recovery evidence; Provider/cloud/AX; Docs impact; Deviations; Follow-ups; Debug residues**. Include exact removed owners, classified remaining references, catalog/config proof, clean-reset target map and required deployment/cleanup still pending.
