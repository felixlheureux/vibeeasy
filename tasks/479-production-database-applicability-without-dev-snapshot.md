# Task 479 — Determine production database applicability without a development snapshot

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [478](478-source-mutation-and-command-autosave.md)
**Open questions:** none

## Goal

Make the pinned source and authorized Project capability determine database/migration phases, independently of development SQL backups.

### Why now / dependency

Execute after 478 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/deployments/builder.ts and service.ts
- apps/platform/src/ide/development-checkpoints.ts and development-checkpoint-service.ts
- packages/db/src/schema/development-checkpoints.ts and generated migration
- apps/platform/src/sandbox/local-d1.ts — existing source inspection (verify actual export)

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Both database applicability decisions are snapshot-independent and proven. Do not remove development backup behavior yet; 480 owns that.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [478](478-source-mutation-and-command-autosave.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)

### Current implementation / starting map

- apps/platform/src/deployments/builder.ts — source() sets databaseRequired from checkpoint.snapshotId
- apps/platform/src/deployments/service.ts — database/migrate admission skips when !checkpoint.snapshotId
- apps/platform/src/sandbox/workspace.ts — localD1Fingerprint and spec.databaseEnabled validation
- apps/platform/src/deployments/production-database-binding.ts — migration-ready binding provenance
- packages/db/src/schema/development-checkpoints.ts — durable pinned inputs

**Known-good pattern:** Reuse the existing source D1 declaration/fingerprint parser and Project database capability admission. Reuse immutable checkpoint inputs; do not query live source or current capability at each Workflow retry.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Read pinned source configuration parsing and Cloudflare D1 binding semantics already used by this repo. This changes applicability ownership, not the production D1 API or SQL dialect.
- **Configuration:** No new flag or database timeout. Applicability is an immutable business input, not a configurable fallback.
- **Applicable rules → owner → observable proof:** Internal source inspection stays behind WorkspaceRuntime; shared public capability schemas remain in contracts. Preserve production binding provenance and Task 456 diagnostics.

### Locked decisions / invariants

- Neither snapshotId nor existence of exported SQL determines production D1 usage. A database-using saved tree with no development snapshot must still provision/bind/migrate production D1.
- Evaluate validated pinned source against authorized Project capability at pin/admission, retain the immutable result with checkpoint/deployment inputs, and reject unauthorized source declarations. Do not infer source usage merely from Project eligibility.
- Database-free source skips D1/migration for a justified reason; source requiring Accounts retains its existing database dependency and secret/binding rules. Empty migration directories are not proof that no database is needed.
- Production rows are never imported from local development D1. Existing migration provenance and ready-binding checks remain required.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Pinned source and authorized capability determine production database use without a development snapshot; database-required source provisions/migrates D1 and database-free source skips it with verified provenance. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (keep capability and pinned provenance checks) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove the no-snapshot release decision) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Missing/malformed pinned applicability | Fail with the actual config/identity cause; never silently skip D1. |
| Source declares D1 without Project authorization | Reject before provider creation; keep saved source and current production intact. |
| Source/capability changes after checkpoint | Existing deployment uses its recorded input; a new checkpoint evaluates the new source. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Replace both snapshot inference sites

**Deliverable and implementation:** Trace localD1Fingerprint to its actual parser and enumerate all snapshotId-as-applicability reads with rg. Extract/reuse a narrow validated source applicability result, persist it atomically with the checkpoint target, and consume the same value in builder and phase admission.

### Milestone 2 — Keep capability and pinned provenance checks

**Deliverable and implementation:** Prove unauthorized database declarations fail before provider effects. Include default App/Accounts, basic without DB, and enabled-Project source which does not use DB. Keep production binding issuance tied to the exact checkpoint and migration result.

### Milestone 3 — Prove the no-snapshot release decision

**Deliverable and implementation:** Add real PostgreSQL cases for database-using/no-snapshot and database-free/no-snapshot checkpoints, duplicate pin, and retry after Project capability/live source changes. Check builder inputs and workflow phase selection agree.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/deployment-builder.integration.test.ts tests/integration/production-database-binding.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-database-capability.integration.test.ts tests/integration/project-accounts-capability.integration.test.ts
```

A real relational fixture with snapshotId null must enter database/migrate, not just return a mocked boolean. The hosted release in 490 proves provider behavior.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`479-production-database-applicability-without-dev-snapshot`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
