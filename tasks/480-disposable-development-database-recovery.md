# Task 480 — Remove development database snapshots from source persistence prerequisites

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [479](479-production-database-applicability-without-dev-snapshot.md)
**Open questions:** none

## Goal

Keep local development D1 disposable without allowing its capture or restore to block saved source or release creation.

### Why now / dependency

Execute after 479 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/ide/development-checkpoint-service.ts
- apps/platform/src/ide/development-db-restore.ts and composition callers
- apps/platform/src/sandbox/workspace.ts and ide/runtime.ts
- apps/platform/tests/integration/project-development-state.integration.test.ts

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Ordinary source operations no longer depend on DB backups; live local data remains intact. Complete code/schema/config/docs removal belongs to 491; 492 deletes/resets affected development resources, and 489 initializes the clean replacement. No optional snapshot capability is retained.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [479](479-production-database-applicability-without-dev-snapshot.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)
- [docs/app-standard.md](../docs/app-standard.md)

### Current implementation / starting map

- apps/platform/src/ide/development-checkpoint-service.ts — source/snapshot capture and paired validation
- apps/platform/src/ide/development-db-restore.ts — import callback
- apps/platform/src/sandbox/workspace.ts — restoreDevelopmentDb, localD1Fingerprint and migration preparation
- apps/platform/src/sandbox/development-db-snapshots.ts — locate current export/import adapter
- packages/db/src/schema/development-checkpoints.ts — optional snapshot reference

**Known-good pattern:** Reuse existing local D1 persistence root and migration preparation. Source preparation and production D1 remain their own owners.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Re-read current Wrangler local D1 persistence-root and migrations APIs only where the existing adapter changes. Do not redesign production migration execution.
- **Configuration:** Delete obsolete ordinary-path snapshot requirements only when no caller remains. Preserve existing D1 limits and per-Project persistence roots.
- **Applicable rules → owner → observable proof:** Development rows and production rows remain separate trust/data domains. Agent-visible reset projection is added in 485, with no claim that runtime failure means source loss.

### Locked decisions / invariants

- No ordinary autosave/checkpoint/hydration path requires development DB export/import or snapshot capability. In v1 do not add a second optional DB snapshot scheduler, toggle or compatibility reader.
- Preserve warm local D1 and its rows. A DO restart, polling call, unknown preparation result or normal ensure is not permission to clear local D1.
- After authoritative compute replacement, initialize fresh development D1 from recovered source migrations. Preserve migration idempotence for an existing root and report the reset in internal recovery evidence for 485.
- Local D1 migration failure can block development runtime readiness but cannot erase, roll back or make already saved source inaccessible; production D1 is untouched.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Warm local D1 remains intact; confirmed compute replacement recreates it from recovered migrations and reports the reset while migration failure leaves saved source readable. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (define warm versus fresh local db initialization) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (replace only obsolete sql-survival assertions) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Old SQL backup store unavailable | Ordinary source save/checkpoint does not call it; prove this with a capability that would fail if invoked. |
| Local migration fails | Source remains saved/downloadable; expose the exact migration failure and readiness state. |
| Generation identity is uncertain | Do not reset or import local DB; inspect existing state first. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Decouple ordinary persistence

**Deliverable and implementation:** Remove snapshot capture/capability checks from the canonical checkpoint service after 479. Remove paired source+SQL readiness validation and restore callback wiring, preserving source-only success and cleanup/error fidelity.

### Milestone 2 — Define warm versus fresh local DB initialization

**Deliverable and implementation:** Use proven physical generation and existing prepared metadata to retain warm data; on a genuinely fresh root run the existing source migrations. Record an explicit development-data-reset fact, independent of source-save success.

### Milestone 3 — Replace only obsolete SQL-survival assertions

**Deliverable and implementation:** Convert checkpoint recovery cases to source recovery plus fresh development DB expectations. Retain warm-row survival, migration failure, Project-isolated persistence roots and all production migration/binding proofs. Map each removed assertion to the authorized changed product contract.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/app-standard.md](../docs/app-standard.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db
```

Use the existing real local Wrangler/D1 tests for warm-row retention and fresh initialization. Removing export/import work is not permission to replace D1 proof with mocks.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`480-disposable-development-database-recovery`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
