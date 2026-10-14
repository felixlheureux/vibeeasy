# Task 480 — Remove development database snapshots from source persistence prerequisites

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [479](479-production-database-applicability-without-dev-snapshot.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Keep local development D1 disposable without allowing its capture or restore to block saved source or release creation.

## Why now / dependency

Execute after 479 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)
- [docs/app-standard.md](../docs/app-standard.md)

## Current implementation / starting map

- apps/platform/src/ide/development-checkpoint-service.ts — source/snapshot capture and paired validation
- apps/platform/src/ide/development-db-restore.ts — import callback
- apps/platform/src/sandbox/workspace.ts — restoreDevelopmentDb, localD1Fingerprint and migration preparation
- apps/platform/src/sandbox/development-db-snapshots.ts — locate current export/import adapter
- packages/db/src/schema/development-checkpoints.ts — optional snapshot reference

**Known-good pattern:** Reuse existing local D1 persistence root and migration preparation. Source preparation and production D1 remain their own owners.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Re-read current Wrangler local D1 persistence-root and migrations APIs only where the existing adapter changes. Do not redesign production migration execution.
- **Configuration:** Delete obsolete ordinary-path snapshot requirements only when no caller remains. Preserve existing D1 limits and per-Project persistence roots.
- **Applicable rules → owner → observable proof:** Development rows and production rows remain separate trust/data domains. Agent-visible reset projection is added in 485, with no claim that runtime failure means source loss.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- No ordinary autosave/checkpoint/hydration path requires development DB export/import or snapshot capability. In v1 do not add a second optional DB snapshot scheduler, toggle or compatibility reader.
- Preserve warm local D1 and its rows. A DO restart, polling call, unknown preparation result or normal ensure is not permission to clear local D1.
- After authoritative compute replacement, initialize fresh development D1 from recovered source migrations. Preserve migration idempotence for an existing root and report the reset in internal recovery evidence for 485.
- Local D1 migration failure can block development runtime readiness but cannot erase, roll back or make already saved source inaccessible; production D1 is untouched.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/ide/development-checkpoint-service.ts
- apps/platform/src/ide/development-db-restore.ts and composition callers
- apps/platform/src/sandbox/workspace.ts and ide/runtime.ts
- apps/platform/tests/integration/project-development-state.integration.test.ts

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Decouple ordinary persistence

**Deliverable and implementation:** Remove snapshot capture/capability checks from the canonical checkpoint service after 479. Remove paired source+SQL readiness validation and restore callback wiring, preserving source-only success and cleanup/error fidelity.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Define warm versus fresh local DB initialization

**Deliverable and implementation:** Use proven physical generation and existing prepared metadata to retain warm data; on a genuinely fresh root run the existing source migrations. Record an explicit development-data-reset fact, independent of source-save success.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Replace only obsolete SQL-survival assertions

**Deliverable and implementation:** Convert checkpoint recovery cases to source recovery plus fresh development DB expectations. Retain warm-row survival, migration failure, Project-isolated persistence roots and all production migration/binding proofs. Map each removed assertion to the authorized changed product contract.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Old SQL backup store unavailable | Ordinary source save/checkpoint does not call it; prove this with a capability that would fail if invoked. |
| Local migration fails | Source remains saved/downloadable; expose the exact migration failure and readiness state. |
| Generation identity is uncertain | Do not reset or import local DB; inspect existing state first. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db
```

Use the existing real local Wrangler/D1 tests for warm-row retention and fresh initialization. Removing export/import work is not permission to replace D1 proof with mocks.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/app-standard.md](../docs/app-standard.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (decouple ordinary persistence) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (define warm versus fresh local db initialization) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (replace only obsolete sql-survival assertions) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Ordinary source operations no longer depend on DB backups; live local data remains intact. Complete code/schema/config/docs removal belongs to 491; 492 deletes/resets affected development resources, and 489 initializes the clean replacement. No optional snapshot capability is retained.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.


