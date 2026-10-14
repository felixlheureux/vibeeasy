# Task 474 — Store immutable source files and complete manifests in R2

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [473](473-native-source-capture.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Persist and read checksum-verified source revisions through one bounded R2 adapter.

## Why now / dependency

Execute after 473 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

## Current implementation / starting map

- apps/platform/src/sandbox/source-backup-store.ts — current streaming/error/verification owner
- apps/platform/src/development-source-backups/record.ts — old archive identity
- apps/platform/src/env.ts and scripts/wrangler-config.ts — existing private R2 binding
- apps/platform/src/development-db-snapshots/r2-store.ts — existing narrow store pattern

**Known-good pattern:** Reuse streaming cancellation, existing R2 binding/config and accountable diagnostic capture; retain 462's late-stream error fidelity.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Recheck R2 put stream/checksum/onlyIf/null semantics, strong consistency and the caveat for unknown in-flight writes from the parent sources. Check actual Worker memory/subrequest bounds against the repository limits.
- **Configuration:** Existing source allocations and bounded transfer concurrency; bucket coordinates belong to EnvironmentConfig. No new public bucket or R2 lifecycle rule on referenced blobs.
- **Applicable rules → owner → observable proof:** Use one provider adapter with original causes retained and targeted redaction; business publication does not occur in REST/MCP/native code.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Write immutable Project-scoped full-file objects and complete canonical manifests. The adapter derives object keys; neither callers nor manifests supply cross-Project storage addresses.
- Upload verified file objects first, manifest last. No R2 latest pointer or declaration of business completion; 475 owns publication.
- Provide SHA-256 to the R2 put API and validate size/hash on reads. ETag is transport identity, not a universal content digest.
- Bound files and upload concurrency before allocation. Use streamed Response bodies/backpressure through the native adapter; no base64 bundle or full source tree in Worker memory.
- No account-wide S3 credential in a container. Prefer Worker R2 bindings; if native transfer uses a private capability, it is attempt/object scoped and cannot read/delete unrelated source.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/development-source/r2-store.ts (new canonical adapter)
- apps/platform/src/development-source/store.ts (narrow port if needed)
- apps/platform/src/env.ts / composition only where required

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Implement immutable writes and deduplication

**Deliverable and implementation:** Reuse a blob only when its Project key, size and expected checksum match verified evidence. Handle conditional put returning null explicitly. A no-op source revision performs no duplicate writes. Do not perform an unconditional HEAD for every known unchanged file each save unless integrity evidence actually requires it.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Implement exact bounded reads

**Deliverable and implementation:** Read a selected manifest by trusted identity, parse/hash/validate before following file references, then stream each file with size/hash checks. Missing/corrupt objects remain concrete failures, not a fallback to template/checkpoint. Stream failure after headers preserves the initiating cause and cancellation.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove unknown outcomes at the R2 boundary

**Deliverable and implementation:** Inject put commits then response lost, precondition conflicts, late stream errors, checksum mismatch and cancellation. Reconcile immutable object identity; orphan bytes may remain until 488. A retry never overwrites different content under the same hash.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Put outcome unknown | Inspect expected immutable key/checksum; retry same bytes convergently when appropriate, never publish until verified. |
| Conditional put returns null | Existing object must match expected identity/integrity before reuse; otherwise terminal corruption. |
| Manifest uploaded but SQL unavailable | Leave unreferenced immutable data for 475/476 reconciliation; never pretend the save completed. |
| Read interrupted or consumer aborts | Propagate first failure and cancel owned streams; no empty-file success. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-revision-store.runtime.test.ts
```

Use workerd R2 bindings for binding behavior and targeted fault injection for ambiguous responses; 490 confirms actual hosted R2 behavior. Record bytes/calls without logging customer contents.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (implement immutable writes and deduplication) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (implement exact bounded reads) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove unknown outcomes at the r2 boundary) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Immutable objects/manifests can be written and verified through the port; do not advance the Project head or schedule saves.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.


