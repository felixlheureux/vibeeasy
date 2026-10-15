# Task 478 — Connect real source mutations and commands to background saves

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [477](477-durable-source-autosave-scheduling.md)
**Open questions:** none

## Goal

Cover every file-writing path without blocking normal edits on remote uploads.

### Why now / dependency

Execute after 477 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/ide/service.ts and admitted-operations.ts
- apps/platform/src/sandbox/project-sandbox.ts / operations.ts
- apps/platform/src/sandbox/source-capture.ts and ProjectSandbox-owned autosave wiring

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

All current source-writing paths are accounted for with long-command/nonblocking proof; do not restore hosted preview or redesign arbitrary command execution.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [477](477-durable-source-autosave-scheduling.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)

### Current implementation / starting map

- apps/platform/src/ide/service.ts — HeadlessIdeService.admitted currently marks all preparation activity mutable
- apps/platform/src/ide/admitted-operations.ts — write/edit/exec/checkpoint/semantic operations
- apps/platform/src/sandbox/project-sandbox.ts — writeSource, runCommand, startRole, fetch and native effects
- apps/platform/src/sandbox/operations.ts and native-admission.ts — admission and observation boundaries

**Known-good pattern:** Keep exact-edit optimistic matching, source path containment, native command supervision and no-replay semantics. Split source dirtiness from general Project activity instead of removing activity tracking.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Recheck native execution/observation lanes, SDK stream lifetime and Node background watcher caveats. File-watch events are hints; do not add another daemon just to avoid reading current mutation owners.
- **Configuration:** Reuse operation bounds and 477 scheduling. No longer test/exec timeout as a persistence fix.
- **Applicable rules → owner → observable proof:** REST/MCP remain adapters over one service; local success and remote durability are different schema semantics surfaced by 485.

### Locked decisions / invariants

- Hook 494–499's durable execution identities at launch, observed completion, timeout and cancellation. A lost client response does not lose the save trigger. Pure source reads remain source-only under 497; never reinstall dependencies to mark source dirty.

- Persist pending intent before possible mutation, then notify observed completion/change. Failure to schedule after a completed mutation must not falsely report 'write never happened' or invite replay.
- Cover whole-file write, exact edit, shell writes/deletes/renames/generation, package lock changes, uploads and source-producing background/semantic processes. Periodic reconciliation covers writes not visible to the tool hook. Include initial template hydration, imports, restores followed by user changes, failed package installs and source-generating install hooks. A newly bootstrapped Project must acquire its first complete saved revision without requiring a manual checkpoint; restoring an already saved revision is not a new edit by itself.
- A successful edit means local edit applied; saved status separately reports remote coverage. Upload never blocks edit/exec response and autosave never stops local application processes or creates a release.
- A long foreground exec cannot prevent saving previously completed edits. Use 473's narrow read/capture lane while source mutation admission stays with exec; no admission stealing or broad process freeze.
- An exec timeout, nonzero exit or unknown outcome may have changed files. Schedule/retain observation and save useful bytes when possible without rerunning the command or interpreting process absence as non-execution.

**Sequential handoff:** this child proves published remote bytes during the held-open command. Full automatic recovery after physical destruction is implemented in 481 and accepted in 490; do not make 478 depend on an unimplemented hydrator or claim an old checkpoint restore proves the new path.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Every owned file-writing path marks pending coverage, including failed/long-running commands; previously captured source becomes remotely durable while a later command remains active, without publishing a release. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (wire nonblocking dirtiness and capture) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove the user incident shape) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Tool write succeeds but post-hook fails | Report local mutation outcome accurately, preserve earlier pending intent and a separate autosave error; never retry the write blindly. |
| Command fails after modifying source | Changes remain candidates for autosave; failure is not a rollback. |
| Status/read/local application activity with no source change | No needless blob upload/new revision; internal activity does not extend user-idle forever. |
| Constant source writer races capture | Save only valid captures, keep pending/busy status; no false atomic multi-file claim or starvation hidden as saved. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Create the mutation coverage inventory

**Deliverable and implementation:** List every current public/native writing route and its before/after hook plus fallback scan. Distinguish pure read/status from preparation that runs package tools, and runtime database activity from source changes. Update callsites through the authoritative service/runtime, not transport-specific hooks.

### Milestone 2 — Wire nonblocking dirtiness and capture

**Deliverable and implementation:** Publish cheap durable scheduling metadata around uncertain effects. Coalesce completions and background activity. Make read-only capture admission generation-bound and independent of foreground command duration while retaining confinement, bounds and exact-edit semantics.

### Milestone 3 — Prove the user incident shape

**Deliverable and implementation:** Complete a source edit, then hold a later test/build command open and observe that revision published before command completion. Verify those prior bytes through the R2 reader after the command is interrupted; full workspace recovery belongs to 481/490. Add generated new asset, deletion, rename, partial-failure command and a background writer case.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-autosave.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-admission.integration.test.ts tests/integration/ide-edit.integration.test.ts
```

Native long-command and actual source mutation tests are mandatory. Record the exact final command and assertion owner; a scheduler mock is not proof that capture can progress while native exec owns its mutation admission.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`478-source-mutation-and-command-autosave`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
