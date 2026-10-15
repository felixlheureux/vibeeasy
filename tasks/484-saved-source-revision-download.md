# Task 484 — Download a saved source revision without starting compute

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [483](483-checkpoint-flush-and-pin-source-revision.md)
**Open questions:** none

## Goal

Serve an authorized, bounded ZIP of the selected durable source revision directly from R2.

### Why now / dependency

Execute after 483 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/projects/source-archive.ts and http/control-panel-source-archive.ts
- apps/platform/src/development-source/zip-stream.ts (new bounded export adapter)
- apps/control-panel/src/features/projects/api.ts and source-download/ transport/conversion owner
- apps/control-panel/src/features/projects/components/source-download.tsx
- platform/control-panel package manifests and lockfile for relocating the existing ZIP dependency

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

The source ZIP path serves saved revision bytes without compute. Full save-status UI belongs to 486.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [483](483-checkpoint-flush-and-pin-source-revision.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md)

### Current implementation / starting map

- apps/platform/src/projects/source-archive.ts — latest checkpoint selection and archive stream
- apps/platform/src/http/control-panel-source-archive.ts — authenticated binary endpoint/BFF headers
- apps/control-panel/src/features/projects/api.ts — downloadProjectSource
- apps/control-panel/src/features/projects/source-download/{archive,convert,conversion.worker,errors}.ts — tar/zstd conversion
- apps/control-panel/src/features/projects/components/source-download.tsx — commit-named download and checkpoint gating

**Known-good pattern:** Keep the existing authorized route, BFF, private-response policy, AbortSignal and scoped UI attempt ownership. Reuse saved manifest validation and R2 reads; reuse pinned zip.js rather than writing ZIP structures.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Checked https://gildas-lormeau.github.io/zip.js/api/classes/ZipWriter.html and ZipWriterConstructorOptions.html: stream input/output is supported; buffering and error-finalization options matter. Website docs are current, not proof of installed 2.23.0; inspect pinned exports/types and Worker bundling before coding. Do not adopt a newer dependency incidentally.
- **Configuration:** Reuse source quotas. Replace old 16 MiB compressed-tar allocation with an explicitly bounded ZIP-output allocation derived from the 32 MiB source ceiling plus bounded entry overhead; classify in QuotaPolicy and reject overrun during streaming. No arbitrary unlimited Blob in the server.
- **Applicable rules → owner → observable proof:** The binary protocol keeps one contract/header owner. Browser download may use an existing bounded Blob for save-as UX; the Worker must stream. Fieldless button is not a Form; Query/account-scope and existing UI rules apply.

### Locked decisions / invariants

- Select exactly one latest completed autosave and pin it for the response; newer saves cannot mix entries. Download works cold, without ensure, checkpoint, package install or native execution.
- Return application/zip plus bounded canonical revision metadata, not a Git SHA or tar+zstd compatibility envelope. Construct safe disposition/name from trusted bounded fields and validated manifest paths.
- Generate one entry at a time using Web Streams with backpressure. Do not buffer the entire ZIP in the Worker, use browser Web Workers in the Worker runtime, silently skip failed entries or finalize a partial archive as success.
- Preserve authentication/Project isolation, private no-store behavior, cancellation settlement and Tasks 462/464/466 stream/cause diagnostics. Retire converter-only code and tests with a replacement-proof mapping.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: An authorized cold-workspace download streams one pinned, verified source revision as a bounded ZIP; concurrent saves cannot mix entries and a failed entry cannot finalize as success. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (stream a verified zip) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (adapt the existing download consumer) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| No completed save exists | Actionable no-saved-source result; do not generate an archive from live files. |
| R2 stream fails after headers | Abort the ZIP; correlate the exact read/entry category without leaking contents, and never report completed download. |
| Save/GC/account change during download | Pinned revision/reader ownership and scoped UI cancellation prevent mixed files, premature deletion or wrong-account delivery. |
| Caller cancels | Cancel upstream reads and writer, settle owned work and release reader reference without masking a prior failure. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Select a protected revision and define the binary response

**Deliverable and implementation:** Replace checkpoint/source-backup join with latest saved revision selection and active reader reference. Update the existing shared binary header/parser owner; keep ordinary JSON error responses before headers and error/cancellation semantics after streaming begins.

### Milestone 2 — Stream a verified ZIP

**Deliverable and implementation:** Use pinned zip.js Web Streams APIs with sequential entries, bounded manifest/entry bytes, source checksum verification and explicit abort on any entry failure. Recheck Worker-supported build/options; default to stored entries if needed to avoid unnecessary compression CPU. Move dependency ownership cleanly.

### Milestone 3 — Adapt the existing download consumer

**Deliverable and implementation:** Remove tar/zstd conversion, Git-commit naming and checkpoint-only wording. Preserve account-switch stale-result protection, cancellation, URL cleanup and accessible failure display. Source availability is temporarily selected by the endpoint until 485's canonical projection is wired; no new persisted browser source cache.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/control-panel-frontend.md](../docs/control-panel-frontend.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-archive.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-archive.integration.test.ts
corepack pnpm --filter @vibeeasy/control-panel test src/features/projects/components/source-download.test.tsx src/features/projects/source-download/transport.test.ts
```

Use an independent ZIP reader to verify exact path/byte/executable metadata, including empty/binary files. Retain real authorized download and account isolation; browser converter deletion does not delete its new-path error/cancellation coverage.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`484-saved-source-revision-download`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
