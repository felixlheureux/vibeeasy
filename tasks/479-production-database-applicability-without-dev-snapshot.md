# Task 479 — Determine production database applicability without a development snapshot

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [478](478-source-mutation-and-command-autosave.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Make the pinned source and authorized Project capability determine database/migration phases, independently of development SQL backups.

## Why now / dependency

Execute after 478 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md)

## Current implementation / starting map

- apps/platform/src/deployments/builder.ts — source() sets databaseRequired from checkpoint.snapshotId
- apps/platform/src/deployments/service.ts — database/migrate admission skips when !checkpoint.snapshotId
- apps/platform/src/sandbox/workspace.ts — localD1Fingerprint and spec.databaseEnabled validation
- apps/platform/src/deployments/production-database-binding.ts — migration-ready binding provenance
- packages/db/src/schema/development-checkpoints.ts — durable pinned inputs

**Known-good pattern:** Reuse the existing source D1 declaration/fingerprint parser and Project database capability admission. Reuse immutable checkpoint inputs; do not query live source or current capability at each Workflow retry.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Read pinned source configuration parsing and Cloudflare D1 binding semantics already used by this repo. This changes applicability ownership, not the production D1 API or SQL dialect.
- **Configuration:** No new flag or database timeout. Applicability is an immutable business input, not a configurable fallback.
- **Applicable rules → owner → observable proof:** Internal source inspection stays behind WorkspaceRuntime; shared public capability schemas remain in contracts. Preserve production binding provenance and Task 456 diagnostics.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Neither snapshotId nor existence of exported SQL determines production D1 usage. A database-using saved tree with no development snapshot must still provision/bind/migrate production D1.
- Evaluate validated pinned source against authorized Project capability at pin/admission, retain the immutable result with checkpoint/deployment inputs, and reject unauthorized source declarations. Do not infer source usage merely from Project eligibility.
- Database-free source skips D1/migration for a justified reason; source requiring Accounts retains its existing database dependency and secret/binding rules. Empty migration directories are not proof that no database is needed.
- Production rows are never imported from local development D1. Existing migration provenance and ready-binding checks remain required.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/deployments/builder.ts and service.ts
- apps/platform/src/ide/development-checkpoints.ts and development-checkpoint-service.ts
- packages/db/src/schema/development-checkpoints.ts and generated migration
- apps/platform/src/sandbox/local-d1.ts — existing source inspection (verify actual export)

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Replace both snapshot inference sites

**Deliverable and implementation:** Trace localD1Fingerprint to its actual parser and enumerate all snapshotId-as-applicability reads with rg. Extract/reuse a narrow validated source applicability result, persist it atomically with the checkpoint target, and consume the same value in builder and phase admission.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Keep capability and pinned provenance checks

**Deliverable and implementation:** Prove unauthorized database declarations fail before provider effects. Include default App/Accounts, basic without DB, and enabled-Project source which does not use DB. Keep production binding issuance tied to the exact checkpoint and migration result.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove the no-snapshot release decision

**Deliverable and implementation:** Add real PostgreSQL cases for database-using/no-snapshot and database-free/no-snapshot checkpoints, duplicate pin, and retry after Project capability/live source changes. Check builder inputs and workflow phase selection agree.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Missing/malformed pinned applicability | Fail with the actual config/identity cause; never silently skip D1. |
| Source declares D1 without Project authorization | Reject before provider creation; keep saved source and current production intact. |
| Source/capability changes after checkpoint | Existing deployment uses its recorded input; a new checkpoint evaluates the new source. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/deployment-builder.integration.test.ts tests/integration/production-database-binding.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-database-capability.integration.test.ts tests/integration/project-accounts-capability.integration.test.ts
```

A real relational fixture with snapshotId null must enter database/migrate, not just return a mocked boolean. The hosted release in 490 proves provider behavior.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/generated-app-database-recipe.md](../docs/generated-app-database-recipe.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (replace both snapshot inference sites) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (keep capability and pinned provenance checks) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove the no-snapshot release decision) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Both database applicability decisions are snapshot-independent and proven. Do not remove development backup behavior yet; 480 owns that.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.


