# Task 482 — Build releases from verified immutable saved source

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [501](501-source-preserving-workspace-recovery.md)
**Open questions:** none

## Goal

Make build and migration provenance depend exclusively on a pinned remote source revision, independently of interactive compute and local Git.

### Why now / dependency

Execute after 501 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/deployments/builder.ts and build-artifact.ts
- apps/platform/src/sandbox/deployment-build-runner.ts and production migration runner input owner
- apps/platform/build-tooling/runner.mjs and migration-tooling/runner.mjs
- apps/platform/src/deployments/production-database-binding.ts
- packages/db/src/schema/production-migrations.ts and generated schema changes if identity is persisted

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

A pinned release can build and validate migrations after interactive compute is gone. Checkpoint selection changes belong to 483.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [501](501-source-preserving-workspace-recovery.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)

### Current implementation / starting map

- apps/platform/src/deployments/builder.ts — checkpoint/backup joins and BuildProvenance
- apps/platform/src/sandbox/deployment-build-runner.ts — backup restore into build-scoped compute
- apps/platform/build-tooling/runner.mjs — Git tree/materialize verification
- apps/platform/migration-tooling/runner.mjs — readBundle(root, sha) checks .git and git show
- apps/platform/src/deployments/build-artifact.ts and production-database-binding.ts — exact source identity
- packages/db/src/schema/production-migrations.ts — retained migration provenance (verify path)

**Known-good pattern:** Reuse deployment-scoped containers, existing build receipt/settlement and production migration execution. Reuse 481's bounded verified manifest materializer, not a second download/restore implementation.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Use pinned native runtime/files APIs and existing production SQL provider protocol; inspect official source only for a changed mechanism. No filesystem mount, Git remote or external build provider.
- **Configuration:** Reuse build/migration budgets and source bounds; no timeout increases, new provider credentials in user source or broad Cloudflare permission expansion.
- **Applicable rules → owner → observable proof:** Source identity remains internal until explicitly projected by contracts. Keep DB/publisher provenance and generated app input distrust; do not relax migration validation for convenience.

### Locked decisions / invariants

- All build, SQL migration, artifact fingerprint, binding readiness and publication inputs refer to one immutable Project-owned source revision. Neither latest source nor the interactive container is read to service an existing deployment.
- Replace sourceBackupId/backupSha256/gitCommitSha authority with explicit revision/manifest identity across the full provenance chain. Migration bytes are checked against that pinned manifest, never against a mutable working directory.
- Preserve build-scope secret isolation and platform-owned config. Package scripts cannot substitute migration input, another Project's bytes or a newer revision; verify materialized inputs at the relevant trust boundary.
- The 479 databaseRequired input is immutable and independent of snapshots. Existing production database, SQL compatibility, migration ordering/checksums, health and activation requirements remain intact.

**Green intermediate change:** deliver the tested revision-based build capability and fixtures first. Its canonical source selector/composition is switched together with checkpoint pinning in 483, so existing callers never produce a source shape the selected builder cannot consume. This is an unselected prerequisite, not a runtime compatibility flag or dual reader. Remove the superseded selected path when the switch happens. If this cannot remain one green reviewable change, split before implementation; do not ship a partially wired release path.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Build and migration inputs resolve to one pinned immutable remote source revision after interactive compute disappears, with secret isolation and exact migration provenance preserved. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (materialize only saved remote bytes) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove repeatable inputs with interactive compute absent) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Pinned object unavailable or corrupted | Build/migrate fails with exact phase/cause and revision correlation; never use live/latest/template source. |
| Package script modifies migrations | Reject changed migration inputs against pinned manifest; do not publish a binding for altered bytes. |
| Unknown native build or migration result | Preserve existing receipt inspection and Task 455/456 cause chains; no duplicate side-effectful migration retry. |
| Late cleanup failure | Retain original build/migration failure; record cleanup separately and keep ownership receipts. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Map and switch immutable provenance

**Deliverable and implementation:** List every consumer of sourceBackupId, backupSha256, gitCommitSha, input.sha and readBundle. Replace one canonical provenance type and durable joins, including migration-run records and binding resolver. If this exceeds the size gate, split build versus migration provenance before coding, keeping one format and no runtime dual reader.

### Milestone 2 — Materialize only saved remote bytes

**Deliverable and implementation:** Pass exact revision identity to deployment-scoped runtime and use the shared materializer before package/build execution. Replace Git plumbing in build and migration tooling with validated manifest enumeration and byte verification. Preserve read-only/source-isolated migration selection and safe file opening.

### Milestone 3 — Prove repeatable inputs with interactive compute absent

**Deliverable and implementation:** Pin R1, create newer R2, remove interactive compute and build/retry R1. Verify artifact and migration checksums still match R1; tampered/missing objects and mismatched Project joins fail before publication.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/deployment-builder.integration.test.ts tests/integration/production-database-binding.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:builds
corepack pnpm --filter @vibeeasy/platform test:runtime:migrations
```

Retain actual native build and migration tests; update root tests/deployment-build-tooling.test.ts through its existing runner. A mocked builder does not prove removal of hidden .git/interactive-workspace dependencies.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`482-deployment-build-from-saved-source-revision`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
