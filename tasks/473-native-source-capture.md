# Task 473 — Capture stable source bytes without stopping development

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [472](472-source-revision-format-and-policy.md)
**Open questions:** none

## Goal

Produce an attempt-owned, bounded source capture that can be uploaded after live files change.

### Why now / dependency

Execute after 472 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/sandbox-native/source-capture.mjs (new bounded helper)
- apps/platform/src/sandbox/source-capture.ts (new native adapter)
- apps/platform/src/sandbox/project-sandbox.ts and native-io.ts
- apps/platform/Dockerfile

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

A stable bounded capture can be opened/released independently of live source; do not implement R2 upload or autosave scheduling.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [472](472-source-revision-format-and-policy.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

### Current implementation / starting map

- apps/platform/src/sandbox/native-files.ts — pinned directory/FD containment and Response-body reading
- apps/platform/sandbox-native/file-pin.mjs — O_NOFOLLOW and bounded native helper pattern
- apps/platform/src/sandbox/project-sandbox.ts — physicalGeneration, readSource, backupSource and role shutdown coupling
- apps/platform/Dockerfile and sandbox-native/ — helper image packaging

**Known-good pattern:** Reuse existing native exec/deadline/stream protocols and file containment. Preserve Task 451/455 native failure evidence; do not call the heavy checkpoint preparation helper.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Verify the installed @cloudflare/sandbox 1.0.0 Files/native exec types and Node 24 FD/stat/stream semantics. A website method name or unavailable upstream v1.0.0 tag is not proof of the installed SDK. Record the actual installed source/type path.
- **Configuration:** Reuse operation deadlines and source byte/count limits; any staging allocation belongs in QuotaPolicy. Immutable attempt IDs/generation validation are correctness, not tuning.
- **Applicable rules → owner → observable proof:** Native output is untrusted, provider types stay behind the runtime port, original error causes survive RPC (450–470). No frontend change.

### Locked decisions / invariants

- Capture uses 496's read-only generation-bound lane. It cannot acquire a Project-wide command lock or restore retired effect-ledger callbacks; bounded staging admission ends before network transfer.

- An inventory scan is bounded and complete; no truncated stdout treated as complete, no symlink-following or whole-tree buffering in the Worker.
- Stage captured regular-file bytes outside `/workspace/project` under a platform-generated attempt/generation identity. Manifest hashes describe those staged bytes; a later edit never changes an already captured target.
- A narrow read/capture lane can observe an already-running generation while foreground exec owns mutation admission. It cannot ensure/start/restore/delete live source, accept arbitrary commands or bypass mutation fences.
- Copy/hash with file identity/stat checks and bounded inventory revalidation. If a file/tree changes detectably during capture, retain pending work and retry later; do not claim atomic multi-file shell transactions or a global instantaneous snapshot.
- Treat even staging/helper output as untrusted. Stage paths are derived, token/generation matched, file bytes hashed at the receiver/store boundary and oversized/tampered data rejected.

Capture is file preservation, not a successful build/test assertion. A failed application command may still have useful files to save.

### Capture consistency and finite resources

An autosave preserves a complete validated byte capture, not a semantic multi-file transaction. Race package.json and lockfile updates, an atomic rename and a continuously changing file: either publish the complete stable capture with honest coverage or leave pending with a bounded retry; never label omitted/truncated inputs complete. Checkpoint 483 pins exactly that revision and separately reports verification/release status. Bound staging disk, open files, scan work and cleanup under simultaneous command output; disk-full/CPU contention must retain the previous good revision and a useful pending/failure state. Do not stop arbitrary commands or fabricate filesystem-wide quiescence.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: An attempt-owned staged capture remains immutable after live edits, runs alongside foreground execution through the read-only lane, and rejects detected instability without claiming an atomic shell snapshot. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (expose the narrow capture capability) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove races and owned cleanup) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Busy file or changing inventory | No incomplete revision; retry/coalesce pending capture with a useful busy reason. |
| Container disappears or RPC result is lost | Inspect generation and exact capture receipt; never run a source mutation or restore to 'repair' capture. |
| Captured bytes altered before upload | Checksum failure, no publication; preserve old remote revision and report phase/attempt. |
| Helper leaks/hangs or output exceeds bounds | Terminate/settle only owned helper work using existing native policy; no broad process kill. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Implement bounded inventory and staging

**Deliverable and implementation:** Use the 472 policy; enumerate new/deleted/binary/empty/mode-changed files independently of Git index. Hash all included bytes for the correctness baseline; copy changed files into attempt-owned staging. Optimize with Git hints only if same-size/restored-mtime edits and no-Git projects remain correct. Empty directory behavior follows 472.

### Milestone 2 — Expose the narrow capture capability

**Deliverable and implementation:** Add typed capture/open-captured-file/release-capture operations bound to Project, physical generation and server-issued attempt. All native operations have bounds/cancellation and observe rather than wake compute. Do not hold the mutating lease while streaming later uploads. No credential or arbitrary path in helper input.

### Milestone 3 — Prove races and owned cleanup

**Deliverable and implementation:** Run actual helper/native tests for concurrent overwrite/rename/delete, partial files, unexpected process exit, symlink swap, root escape, generation replacement and capture corruption. Release only settled capture resources; a cleanup failure retains the capture identity and original cause.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-capture.runtime.test.ts
```

Use the actual image/helper boundary, including a command still running while a previous stable file set is captured. Fake filesystem-only tests cannot establish native isolation or lifecycle behavior.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`473-native-source-capture`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

