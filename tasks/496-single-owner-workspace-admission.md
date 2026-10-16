# Task 496 — Replace Project-wide effect fences with runtime-owned mutation admission

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [495](495-native-command-inspection-and-cancellation.md), [530](530-short-workspace-database-phases.md)
**Open questions:** none

## Goal

Make the container-owning ProjectSandbox the sole workspace mutation-admission authority.

### Why now / dependency

Cross-DO lease/effect state escalates native rejection or unknown external effects to a permanent Project fence. Native-only automatic recovery is absent; the invalid-path test explicitly encodes the dead end.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop after every workspace admission consumer uses one owner and old authority code is removed. If caller inventory exceeds one coherent cutover, split caller-independent extraction first; no silently oversized multi-domain rewrite.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 495. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts
- apps/platform/src/ide/coordinator-client.ts
- apps/platform/src/ide/service.ts
- apps/platform/src/ide/project-operation.ts
- apps/platform/src/sandbox/runtime.ts
- apps/platform/src/sandbox/ide-service.ts
- apps/platform/src/sandbox/coordinator.ts
- apps/platform/src/sandbox/coordinator-lease.ts

**Known-good pattern:** Reuse authorization before admission and revalidation after admission from HeadlessIdeService, narrow runtime capabilities and atomic DO storage transitions. Preserve 450–470 origin diagnostics.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

Consume [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526). The ProjectSandbox execution/generation is the single admission owner; root native records are its protected execution evidence, not a second business coordinator. Release conflicting foreground admission only after cancellation won before customer launch, or the matching pinned namespace is dead with an empty protected proc view, or physical replacement is authoritatively confirmed. Preserve pending native-launch cancellation tombstones. DO eviction reattaches existing evidence and leaves files/processes intact. Background/managed-role writers remain explicitly separate: command-descendant settlement never promises filesystem-wide quiescence. Delete the old no-native-only fence only when these replacement assertions pass through the shared owner.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- One runtime-owned admission state orders foreground source mutations. Its identity includes physical generation and exact owner; competing submissions receive concrete busy/current-execution evidence. No client heartbeat decides whether a native command still owns work.
- Read-only observation and 473's future capture lane do not acquire foreground mutation ownership. Validation failures before effects release immediately; completed failed commands release when scoped local settlement is known.
- Remove the generic admitted-effects, receiverSettled and no-native-only recovery mechanism from normal workspace execution. External command-effect uncertainty is retained on execution history and never authorizes replay; it is not a Project-wide permanent lock.
- Use a short claim/transition in the owning DO, not a DB transaction across native/provider work or blockConcurrencyWhile around a whole build. Eviction must reconcile native execution evidence before granting a conflicting writer.
- Switch all existing workspace admission consumers together through their shared owner, including checkpoint, maintenance and retirement. Domain-specific source/DB publication receipts remain in their business owners until 471 replaces them; do not drop their commit reconciliation.
- Delete retired coordinator implementation/exports/tests, active binding/config and generated types when callers switch; never leave a binding pointing to a deleted export. 503 prepares remaining provider namespace/state retirement and 492 executes it. No forwarding ProjectCoordinator class, dual-authority rollout or compatibility lease facade. Update the old AGENTS.md native-fence rule in this same implementation.

### Required native mechanism from 526

Consume [526](526-native-command-ownership-proof.md)'s observed ownership/settlement decision and regression fixtures. A parent exit or empty process group cannot prove an escaped setsid descendant stopped. Record terminal command status separately from remaining writer activity; exact trusted generation/identity and scoped settlement authorize conflicting admission. Preserve read/inspection and the supported 501 recovery route. Lost request responses or DO restarts never authorize blind launch replay or killing a successor. Revalidate the proof if the pinned provider/image or mechanism changes; do not silently substitute an unproven universal barrier.

### Short database lifetimes

Consume the completed [530](530-short-workspace-database-phases.md) extraction, built on [519–522](522-retire-custom-postgres-client.md). Keep its short authorization/intent and fresh guarded settlement scopes when migrating every admission consumer to ProjectSandbox. Recheck its held-response, membership and generation proof after the coordinated cutover. Do not reimplement the extraction or carry a live Database/DB-backed capability through the new admission path.

### One admission decision per submission

Each submitted foreground mutation makes one runtime-owned admission decision: start it or return current busy/execution evidence. Remove queueEpoch/acquire/cancelWaiter polling and lease heartbeat/effect RPC traffic with the old coordinator; do not replace the 500 ms loop with another automatic mutation retry loop. A caller may separately inspect/wait under 495/499; unknown start results require inspection, never resubmission. Reuse the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets) for retry-after guidance. Activity/dirty intent needed by an operation is recorded by its ProjectSandbox owner within that admitted path, not a new remote preflight; 477/487 remove the separate maintenance hop. Preserve authorization and source-publication reconciliation. Record before/after DO method counts for an uncontended edit and a busy submission, including failure cleanup, for [529](529-workspace-request-budget-acceptance.md).

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Replace the retired coordinator runtime suite with owner-level transition proof, preserving FIFO/ownership/isolation cases that still apply. Explicitly map each removed fence assertion to its replacement availability/safety assertion. Never make stale writers acceptable just to remove a lock.

## Behavior and acceptance

- [ ] AC1: ProjectSandbox alone admits foreground mutations; pre-effect failure and known settled command failure release admission, while unknown external effects remain inspectable without permanent Project locking or replay. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [ ] AC8: A busy submission has one admission attempt, zero automatic retries, and useful execution evidence; normal workspace traffic has zero retired coordinator or client heartbeat calls.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Submit another mutation while a command is held; advance time beyond the former 60-second admission window | A busy submission has one admission attempt, zero automatic retries, and useful execution evidence; normal workspace traffic has zero retired coordinator or client heartbeat calls. | 496 real DO admission and call-boundary counters; 529 checks integrated paths |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Invalid path before native effect | Known error, no new fence; next valid read/edit succeeds. |
| Caller disappears while command runs | Owner persists/reconciles from command evidence; no concurrent duplicate launch. |
| DO evicts or heartbeat transport would formerly fail | Inspect real execution/generation; do not infer destruction or renew a dead caller lease. |
| External effect uncertain, local writer settled | Retain command uncertainty and permit new unrelated local work. |
| Local writer genuinely unknown | Block only conflicting work in that generation with exact diagnostic/recovery state; 501 owns replacement. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Define runtime admission transitions

**Deliverable / implementation:** Implement one bounded ProjectSandbox control record with owner/generation and truthful busy/reconciliation results. Validate inputs before admitting effects. Document exactly which admission serializes source edits versus background writers.

### Milestone 2 — Cut over the shared service boundary

**Deliverable / implementation:** Replace withProjectLease/createWorkspaceCoordinator with a narrow runtime-owned operation capability and migrate all callers/DI/exports atomically. Preserve authorization and checkpoint publication semantics; remove generic effect callbacks and old authority code.

### Milestone 3 — Replace permanent-fence assertions

**Deliverable / implementation:** Prove invalid native input, observed nonzero exit and settled timeout allow the next mutation; stale continuations cannot write/publish under a newer owner. Keep unknown-live-writer exclusion without blocking independent evidence access.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- AGENTS.md
- docs/architecture.md
- docs/code-architecture.md
- docs/debugging.md
- docs/agent-interface.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-admission.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/lease-settlement.runtime.test.ts tests/runtime/native/stale-caller.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`496-single-owner-workspace-admission`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

### Blocked execution — 2026-10-15

- Starting state: clean `main` at `394a5390`, tracking `origin/main` (`git@github.com:vibeeasy/platform.git`). The predecessor 495 is the latest commit and records its final 32/32 root check and local native lifecycle evidence. No staged, unstaged or untracked work was present; no task-owned process or uncertain effect was started in this run.
- Caller inventory exceeds the scope condition above: twelve production files directly reference `PROJECT_COORDINATOR`, `ProjectCoordinator`, `createWorkspaceCoordinator` or `withProjectLease`, including foreground IDE admission, checkpoint orchestration, automatic maintenance, idle retirement, native receiver settlement and deployment wiring. Twenty-nine test files use those APIs. `HeadlessIdeService` closes its first authorization DB scope before admission, but its second `withDatabase` scope remains open around the full native/provider action; automatic checkpoint and clean retirement similarly hold DB-backed work through runtime calls. The required short-scope extraction crosses DB checkpoint/source/snapshot capabilities as well as runtime admission and is caller independent of the new DO transition mechanism.
- The task explicitly requires a caller-independent extraction first when the caller inventory exceeds one coherent cutover. This run's human assignment prohibits changing tasks or selecting a new predecessor, and the repository authoring contract requires an explicitly accepted split for an oversized multi-domain rewrite. Proceeding with an unapproved single rewrite or leaving a coordinator compatibility facade would violate this task's stop condition and removal requirements.
- No AC was claimed, no tests were run, no code or resource was changed, and no cloud/host proof was attempted. The task and queue remain incomplete. The only owned change is this blocker record. Open question / decision owner: the task owner must authorize a separately admitted caller-independent short DB-scope extraction before resuming 496, or explicitly accept the larger atomic scope under the task-sizing contract. Then revalidate the exact caller inventory and implement the one-owner cutover with the required focused and final checks. No cleanup residue is present.

### Operator resolution and continuation — 2026-10-16

- The authenticated operator approved the bounded split described above. [530](530-short-workspace-database-phases.md) now owns short workspace SQL phases before 496; 496 remains the one coordinated ProjectSandbox admission replacement, including checkpoint, maintenance and retirement consumers, old coordinator/binding removal and checkpoint reconciliation. [497](497-source-only-workspace-preparation.md) consumes the resulting DB boundary for its source/runtime separation. Parent [493](493-agent-workspace-reliability-plan.md) and [514](514-backend-simplification-plan.md) now assign those owners explicitly.
- This fresh run began on `main` at `8969b85d` matching `origin/main`, with only the prior-run unstaged blocker record in this task and generated `tasks/README.md`; no staged or untracked files. No task implementation, AC, local executable gate, hosted proof or deployment is claimed. The remaining work is to complete and verify 530, then resume 496 against the actual checkout and complete its unchanged admission/removal/final gates. This record supersedes the historical authorization question without erasing it.

### Prerequisite reconciliation — 2026-10-16

Task 530 completed its owned local acceptance, including the final PostgreSQL,
native and fresh root gates, and records its evidence in its own completion
record. This removes the dependency blocker and returns 496 to planned status.
No 496 implementation or acceptance is claimed here. Its admission cutover,
removal requirements and focused/final gates remain for its own assignment.

