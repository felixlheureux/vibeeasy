# Task 482 — Build releases from verified immutable saved source

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [481](481-workspace-recovery-from-latest-source-save.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Make build and migration provenance depend exclusively on a pinned remote source revision, independently of interactive compute and local Git.

## Why now / dependency

Execute after 481 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)

## Current implementation / starting map

- apps/platform/src/deployments/builder.ts — checkpoint/backup joins and BuildProvenance
- apps/platform/src/sandbox/deployment-build-runner.ts — backup restore into build-scoped compute
- apps/platform/build-tooling/runner.mjs — Git tree/materialize verification
- apps/platform/migration-tooling/runner.mjs — readBundle(root, sha) checks .git and git show
- apps/platform/src/deployments/build-artifact.ts and production-database-binding.ts — exact source identity
- packages/db/src/schema/production-migrations.ts — retained migration provenance (verify path)

**Known-good pattern:** Reuse deployment-scoped containers, existing build receipt/settlement and production migration execution. Reuse 481's bounded verified manifest materializer, not a second download/restore implementation.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Use pinned native runtime/files APIs and existing production SQL provider protocol; inspect official source only for a changed mechanism. No filesystem mount, Git remote or external build provider.
- **Configuration:** Reuse build/migration budgets and source bounds; no timeout increases, new provider credentials in user source or broad Cloudflare permission expansion.
- **Applicable rules → owner → observable proof:** Source identity remains internal until explicitly projected by contracts. Keep DB/publisher provenance and generated app input distrust; do not relax migration validation for convenience.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- All build, SQL migration, artifact fingerprint, binding readiness and publication inputs refer to one immutable Project-owned source revision. Neither latest source nor the interactive container is read to service an existing deployment.
- Replace sourceBackupId/backupSha256/gitCommitSha authority with explicit revision/manifest identity across the full provenance chain. Migration bytes are checked against that pinned manifest, never against a mutable working directory.
- Preserve build-scope secret isolation and platform-owned config. Package scripts cannot substitute migration input, another Project's bytes or a newer revision; verify materialized inputs at the relevant trust boundary.
- The 479 databaseRequired input is immutable and independent of snapshots. Existing production database, SQL compatibility, migration ordering/checksums, health and activation requirements remain intact.

**Green intermediate change:** deliver the tested revision-based build capability and fixtures first. Its canonical source selector/composition is switched together with checkpoint pinning in 483, so existing callers never produce a source shape the selected builder cannot consume. This is an unselected prerequisite, not a runtime compatibility flag or dual reader. Remove the superseded selected path when the switch happens. If this cannot remain one green reviewable change, split before implementation; do not ship a partially wired release path.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/deployments/builder.ts and build-artifact.ts
- apps/platform/src/sandbox/deployment-build-runner.ts and production migration runner input owner
- apps/platform/build-tooling/runner.mjs and migration-tooling/runner.mjs
- apps/platform/src/deployments/production-database-binding.ts
- packages/db/src/schema/production-migrations.ts and generated schema changes if identity is persisted

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, human-only active-workspace preview rules, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Map and switch immutable provenance

**Deliverable and implementation:** List every consumer of sourceBackupId, backupSha256, gitCommitSha, input.sha and readBundle. Replace one canonical provenance type and durable joins, including migration-run records and binding resolver. If this exceeds the size gate, split build versus migration provenance before coding, keeping one format and no runtime dual reader.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Materialize only saved remote bytes

**Deliverable and implementation:** Pass exact revision identity to deployment-scoped runtime and use the shared materializer before package/build execution. Replace Git plumbing in build and migration tooling with validated manifest enumeration and byte verification. Preserve read-only/source-isolated migration selection and safe file opening.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove repeatable inputs with interactive compute absent

**Deliverable and implementation:** Pin R1, create newer R2, remove interactive compute and build/retry R1. Verify artifact and migration checksums still match R1; tampered/missing objects and mismatched Project joins fail before publication.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Pinned object unavailable or corrupted | Build/migrate fails with exact phase/cause and revision correlation; never use live/latest/template source. |
| Package script modifies migrations | Reject changed migration inputs against pinned manifest; do not publish a binding for altered bytes. |
| Unknown native build or migration result | Preserve existing receipt inspection and Task 455/456 cause chains; no duplicate side-effectful migration retry. |
| Late cleanup failure | Retain original build/migration failure; record cleanup separately and keep ownership receipts. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/deployment-builder.integration.test.ts tests/integration/production-database-binding.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:builds
corepack pnpm --filter @vibeeasy/platform test:runtime:migrations
```

Retain actual native build and migration tests; update root tests/deployment-build-tooling.test.ts through its existing runner. A mocked builder does not prove removal of hidden .git/interactive-workspace dependencies.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (map and switch immutable provenance) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (materialize only saved remote bytes) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove repeatable inputs with interactive compute absent) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

A pinned release can build and validate migrations after interactive compute is gone. Checkpoint selection changes belong to 483.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

