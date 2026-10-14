# Task 484 — Download a saved source revision without starting compute

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [483](483-checkpoint-flush-and-pin-source-revision.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Serve an authorized, bounded ZIP of the selected durable source revision directly from R2.

## Why now / dependency

Execute after 483 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md)

## Current implementation / starting map

- apps/platform/src/projects/source-archive.ts — latest checkpoint selection and archive stream
- apps/platform/src/http/control-panel-source-archive.ts — authenticated binary endpoint/BFF headers
- apps/control-panel/src/features/projects/api.ts — downloadProjectSource
- apps/control-panel/src/features/projects/source-download/{archive,convert,conversion.worker,errors}.ts — tar/zstd conversion
- apps/control-panel/src/features/projects/components/source-download.tsx — commit-named download and checkpoint gating

**Known-good pattern:** Keep the existing authorized route, BFF, private-response policy, AbortSignal and scoped UI attempt ownership. Reuse saved manifest validation and R2 reads; reuse pinned zip.js rather than writing ZIP structures.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Checked https://gildas-lormeau.github.io/zip.js/api/classes/ZipWriter.html and ZipWriterConstructorOptions.html: stream input/output is supported; buffering and error-finalization options matter. Website docs are current, not proof of installed 2.23.0; inspect pinned exports/types and Worker bundling before coding. Do not adopt a newer dependency incidentally.
- **Configuration:** Reuse source quotas. Replace old 16 MiB compressed-tar allocation with an explicitly bounded ZIP-output allocation derived from the 32 MiB source ceiling plus bounded entry overhead; classify in QuotaPolicy and reject overrun during streaming. No arbitrary unlimited Blob in the server.
- **Applicable rules → owner → observable proof:** The binary protocol keeps one contract/header owner. Browser download may use an existing bounded Blob for save-as UX; the Worker must stream. Fieldless button is not a Form; Query/account-scope and existing UI rules apply.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Select exactly one latest completed autosave and pin it for the response; newer saves cannot mix entries. Download works cold, without ensure, checkpoint, package install or native execution.
- Return application/zip plus bounded canonical revision metadata, not a Git SHA or tar+zstd compatibility envelope. Construct safe disposition/name from trusted bounded fields and validated manifest paths.
- Generate one entry at a time using Web Streams with backpressure. Do not buffer the entire ZIP in the Worker, use browser Web Workers in the Worker runtime, silently skip failed entries or finalize a partial archive as success.
- Preserve authentication/Project isolation, private no-store behavior, cancellation settlement and Tasks 462/464/466 stream/cause diagnostics. Retire converter-only code and tests with a replacement-proof mapping.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/projects/source-archive.ts and http/control-panel-source-archive.ts
- apps/platform/src/development-source/zip-stream.ts (new bounded export adapter)
- apps/control-panel/src/features/projects/api.ts and source-download/ transport/conversion owner
- apps/control-panel/src/features/projects/components/source-download.tsx
- platform/control-panel package manifests and lockfile for relocating the existing ZIP dependency

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Select a protected revision and define the binary response

**Deliverable and implementation:** Replace checkpoint/source-backup join with latest saved revision selection and active reader reference. Update the existing shared binary header/parser owner; keep ordinary JSON error responses before headers and error/cancellation semantics after streaming begins.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Stream a verified ZIP

**Deliverable and implementation:** Use pinned zip.js Web Streams APIs with sequential entries, bounded manifest/entry bytes, source checksum verification and explicit abort on any entry failure. Recheck Worker-supported build/options; default to stored entries if needed to avoid unnecessary compression CPU. Move dependency ownership cleanly.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Adapt the existing download consumer

**Deliverable and implementation:** Remove tar/zstd conversion, Git-commit naming and checkpoint-only wording. Preserve account-switch stale-result protection, cancellation, URL cleanup and accessible failure display. Source availability is temporarily selected by the endpoint until 485's canonical projection is wired; no new persisted browser source cache.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| No completed save exists | Actionable no-saved-source result; do not generate an archive from live files. |
| R2 stream fails after headers | Abort the ZIP; correlate the exact read/entry category without leaking contents, and never report completed download. |
| Save/GC/account change during download | Pinned revision/reader ownership and scoped UI cancellation prevent mixed files, premature deletion or wrong-account delivery. |
| Caller cancels | Cancel upstream reads and writer, settle owned work and release reader reference without masking a prior failure. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-archive.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-archive.integration.test.ts
corepack pnpm --filter @vibeeasy/control-panel test src/features/projects/components/source-download.test.tsx src/features/projects/source-download/transport.test.ts
```

Use an independent ZIP reader to verify exact path/byte/executable metadata, including empty/binary files. Retain real authorized download and account isolation; browser converter deletion does not delete its new-path error/cancellation coverage.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (select a protected revision and define the binary response) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (stream a verified zip) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (adapt the existing download consumer) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

The source ZIP path serves saved revision bytes without compute. Full save-status UI belongs to 486.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.


