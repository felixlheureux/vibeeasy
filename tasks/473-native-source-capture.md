# Task 473 — Capture stable source bytes without stopping development

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [472](472-source-revision-format-and-policy.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Produce an attempt-owned, bounded source capture that can be uploaded after live files change.

## Why now / dependency

Execute after 472 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

## Current implementation / starting map

- apps/platform/src/sandbox/native-files.ts — pinned directory/FD containment and Response-body reading
- apps/platform/sandbox-native/file-pin.mjs — O_NOFOLLOW and bounded native helper pattern
- apps/platform/src/sandbox/project-sandbox.ts — physicalGeneration, readSource, backupSource and role shutdown coupling
- apps/platform/Dockerfile and sandbox-native/ — helper image packaging

**Known-good pattern:** Reuse existing native exec/deadline/stream protocols and file containment. Preserve Task 451/455 native failure evidence; do not call the heavy checkpoint preparation helper.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Verify the installed @cloudflare/sandbox 1.0.0 Files/native exec types and Node 24 FD/stat/stream semantics. A website method name or unavailable upstream v1.0.0 tag is not proof of the installed SDK. Record the actual installed source/type path.
- **Configuration:** Reuse operation deadlines and source byte/count limits; any staging allocation belongs in QuotaPolicy. Immutable attempt IDs/generation validation are correctness, not tuning.
- **Applicable rules → owner → observable proof:** Native output is untrusted, provider types stay behind the runtime port, original error causes survive RPC (450–470). No frontend change.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Capture uses 496's read-only generation-bound lane. It cannot acquire a Project-wide command lock or restore retired effect-ledger callbacks; bounded staging admission ends before network transfer.

- An inventory scan is bounded and complete; no truncated stdout treated as complete, no symlink-following or whole-tree buffering in the Worker.
- Stage captured regular-file bytes outside `/workspace/project` under a platform-generated attempt/generation identity. Manifest hashes describe those staged bytes; a later edit never changes an already captured target.
- A narrow read/capture lane can observe an already-running generation while foreground exec owns mutation admission. It cannot ensure/start/restore/delete live source, accept arbitrary commands or bypass mutation fences.
- Copy/hash with file identity/stat checks and bounded inventory revalidation. If a file/tree changes detectably during capture, retain pending work and retry later; do not claim atomic multi-file shell transactions or a global instantaneous snapshot.
- Treat even staging/helper output as untrusted. Stage paths are derived, token/generation matched, file bytes hashed at the receiver/store boundary and oversized/tampered data rejected.

Capture is file preservation, not a successful build/test assertion. A failed application command may still have useful files to save.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/sandbox-native/source-capture.mjs (new bounded helper)
- apps/platform/src/sandbox/source-capture.ts (new native adapter)
- apps/platform/src/sandbox/project-sandbox.ts and native-io.ts
- apps/platform/Dockerfile

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Implement bounded inventory and staging

**Deliverable and implementation:** Use the 472 policy; enumerate new/deleted/binary/empty/mode-changed files independently of Git index. Hash all included bytes for the correctness baseline; copy changed files into attempt-owned staging. Optimize with Git hints only if same-size/restored-mtime edits and no-Git projects remain correct. Empty directory behavior follows 472.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Expose the narrow capture capability

**Deliverable and implementation:** Add typed capture/open-captured-file/release-capture operations bound to Project, physical generation and server-issued attempt. All native operations have bounds/cancellation and observe rather than wake compute. Do not hold the mutating lease while streaming later uploads. No credential or arbitrary path in helper input.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove races and owned cleanup

**Deliverable and implementation:** Run actual helper/native tests for concurrent overwrite/rename/delete, partial files, unexpected process exit, symlink swap, root escape, generation replacement and capture corruption. Release only settled capture resources; a cleanup failure retains the capture identity and original cause.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Busy file or changing inventory | No incomplete revision; retry/coalesce pending capture with a useful busy reason. |
| Container disappears or RPC result is lost | Inspect generation and exact capture receipt; never run a source mutation or restore to 'repair' capture. |
| Captured bytes altered before upload | Checksum failure, no publication; preserve old remote revision and report phase/attempt. |
| Helper leaks/hangs or output exceeds bounds | Terminate/settle only owned helper work using existing native policy; no broad process kill. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-capture.runtime.test.ts
```

Use the actual image/helper boundary, including a command still running while a previous stable file set is captured. Fake filesystem-only tests cannot establish native isolation or lifecycle behavior.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (implement bounded inventory and staging) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (expose the narrow capture capability) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove races and owned cleanup) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

A stable bounded capture can be opened/released independently of live source; do not implement R2 upload or autosave scheduling.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

