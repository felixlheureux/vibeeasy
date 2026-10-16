# Task 496 — Replace Project-wide effect fences with runtime-owned mutation admission

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: ProjectSandbox alone admits foreground mutations; pre-effect failure and known settled command failure release admission, while unknown external effects remain inspectable without permanent Project locking or replay. Every locked decision and named milestone remains required.
- [x] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [x] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [x] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [x] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [x] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [x] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [x] AC8: A busy submission has one admission attempt, zero automatic retries, and useful execution evidence; normal workspace traffic has zero retired coordinator or client heartbeat calls.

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

### Accepted local implementation — 2026-10-16

- Branch/ownership: continued the unfinished 496 diff on `main` from
  `1296953725a03f395bbc069d25ea9df154513fa2`, tracking
  `origin/main` (`git@github.com:vibeeasy/platform.git`). The operator
  identified the concurrent runner/dashboard work as theirs and instructed
  this run to leave it alone. Their `88d35b1a` runner commit became the current
  base during validation; no runner/dashboard file was staged or edited here.
  Prerequisites 495 and 530 are complete. This is local implementation proof,
  not a development rollout or hosted acceptance.
- AC1, AC2, AC8: `ProjectSandbox` now owns one durable foreground admission
  record with exact token, epoch, physical generation, source generation and
  native execution/activity. Claim is one atomic decision; busy returns the
  current operation and execution IDs. `perform` admits native work against
  that owner. Invalid input, a completed nonzero exit and an unknown external
  outcome with proven settled local activity release for later mutation. An
  active native writer stays busy until its exact cancellation/settlement;
  eviction reattaches to execution evidence and never replays a lost launch.
  `lease-settlement.runtime.test.ts` passed its three cases and
  `stale-caller.runtime.test.ts` passed its two cases with real local compute;
  `workspace-admission.runtime.test.ts` passed five real-DO storage cases.
- AC3: the service path still authorizes membership before admission, closes
  SQL scopes before native/provider waits as in 530, and rechecks generation,
  membership and intent before publication. The stale-token native case and
  the real-PostgreSQL admission, edit, checkpoint and hydration tests passed
  142/142. `source-continuity.runtime.test.ts` passed eight cases for sticky
  risk, exact checkpoint coverage, physical replacement and cold recovery.
  Native output and diagnostics retain their existing bounds and targeted
  redaction; `workspace-admission-client.test.ts` passed eight cases including
  primary-error/cleanup-cause preservation and secret exclusion.
- AC4, AC5: removed the old ProjectCoordinator runtime, lease client,
  waiter/heartbeat/effect wrapper, active binding/export/config and tests.
  The retired FIFO/waiter/heartbeat assertions are superseded by the one-shot
  busy/61-second owner test, concurrent same-Project and isolated-Project
  claims, pre/post-claim cancellation and exact completion inspection.
  Former lease-expiry/permanent-fence assertions are superseded by the native
  invalid-path, settled-timeout, live-writer, stale-caller and DO-eviction
  cases. The source-control acceptance Worker now uses Sandbox admission and
  exact release inspection instead of the retired coordinator; its former
  permanent fence assertion maps to a busy owner followed by guarded exact
  completion. Its local bundle passed, while hosted acceptance stays with
  490/504. Source continuity DO cases replace the deleted coordinator-only
  assertions; checkpoint publication stays in its SQL owner.
  Historical applied migration tags and the generated namespace union remain
  until 503/492 retire provider state; neither is an active binding or a
  compatibility facade. Active architecture, code, configuration, debugging,
  interface and testing docs describe the new owner. The current AGENTS.md
  contract already had no old native-fence rule to remove.
- AC6: final local native image `sha256:7d1e6e1b3bf054b90010f60be34c36d3bb3e77d989495a07648739f9773b8e34`
  keeps `/workspace` root-owned and the reserved runtime directory guest-owned.
  Full `source-backups.runtime.test.ts` passed 27/27 with 60 owned fixture
  creations and zero residue. The native admission/stale-caller/checkpoint
  cases passed 6/6 with 13 owned creations and zero residue in their former
  lane. None requires PostgreSQL, so the redundant native DB lane was removed
  and all three files moved to native foundation. After the lane move, 5/6
  passed; the remaining test assumed a terminal command receipt also proved
  pinned-namespace cleanup. It now observes exact local settlement; the
  affected stale-caller file passed 2/2 with five owned creations and zero
  residue.
  Focused Workerd owner/continuity tests passed 13/13; client unit tests passed
  8/8; affected real-PostgreSQL integration passed 142/142. Platform
  `tsc --noEmit`, Biome lint and `git diff --check` passed. The AX harness and
  local first-Project Chromium fixture now use the new admission capability;
  root AX/lane tests passed 33/33, tooling TypeScript passed, and the private
  hosted fixture bundled locally. The final fresh `corepack pnpm check` passed
  32/32 jobs, including Platform Worker 87/87, Platform PostgreSQL integration
  524/524 and root repository tests 381/381. Hosted command,
  recovery and source/release acceptance remain assigned to 504 and 490, not
  claimed here.
- AC7: the test-only native image cache was rebuilt from the existing Dockerfile
  after discovering a stale pre-530 local image. An exploratory broad
  `/workspace` ownership change contradicted 530's root-owned boundary and
  was removed before accepted proof. The source-backup fixture now uses a
  disposable `/tmp` target and the existing privileged Files owner to model
  same-generation Project-root loss; no shipping image permission was widened.
  Native App rematerialization made continued file-write progress at the old
  30-second operation limit and reached the 90-second test cap during its
  second materialization. Local test budgets became 60 seconds per App
  materialization and 120 seconds for that two-pass case; the native default
  Vitest cap became 60 seconds after a lost-commit case reached the old
  30-second cap. The isolated App case then passed in 93 seconds, and the full
  file passed. Product command and operation timeouts were not changed.

| Failure / recovery case | Local proof and next allowed action |
| --- | --- |
| Invalid path before effect | Native lease-settlement rejects it; next valid mutation succeeds. |
| Caller disappears during command | Post-claim disconnect retains the admitted action; native stale-caller and eviction cases reject competing/stale writers until exact settlement. |
| DO eviction or lost heartbeat transport | Reattached native execution stays busy while live; no client heartbeat exists. |
| External effect uncertain, writer settled | Native timeout retains unknown command outcome, releases foreground admission, and permits unrelated source mutation without command replay. |
| Local writer genuinely unknown | Busy includes exact owner/execution evidence; only exact native settlement or physical replacement permits a successor. 501 owns the later recovery tool path. |

| Client admission/generation RPCs | Before cutover (`lease-admission.ts` / `coordinator-client.ts`) | After cutover (`workspace-admission-client.test.ts`) |
| --- | --- | --- |
| Uncontended edit with one current-generation read and one advance | `queueEpoch` + `acquire` + current + advance + final generation check + `release` = at least 6, plus effect admit/settle calls and any heartbeat | claim + current + advance + release = 4; zero coordinator, waiter or heartbeat calls |
| Busy submission after the former 60-second window | `queueEpoch` + one or more `acquire` polls + `cancelWaiter` = at least 3 | one claim returning operation/execution IDs; zero automatic retries, release or cleanup RPCs |
| Known pre-effect failure / lost release reply | At least epoch + acquire + release; a lost release needed exact inspection | claim + release = 2; a lost release adds one exact completion read, never a second claim or release |

These are client method counts for the stated scenario, excluding native
operation RPCs and SQL calls. The before counts come from the deleted source
at the starting revision; the after counts are asserted by the new client
unit tests. They are the 496 input to 529's integrated request-budget proof.

| Capability / pin | Official source and guarantee | Local observation / consequence |
| --- | --- | --- |
| `@cloudflare/sandbox` 1.0.0 Container API, Wrangler 4.147.0, workerd 1.20261001.1 | [Container DO API](https://developers.cloudflare.com/containers/api/durable-object-container/) exposes the container through its owning DO; [Container architecture](https://developers.cloudflare.com/containers/concepts/architecture/) separates DO and container lifetimes. Neither promises a request-local handle survives eviction. | Real local eviction reattached the pinned native command identity; claim observes durable record and execution, not a reused request handle. |
| Durable Object migration history | [DO migrations](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/) retain applied class history; deletion is a separate migration/state decision. | Removed the active coordinator binding/export while preserving applied tags and generated historical type until 503/492's exact retirement. |
| R2 source evidence | [R2 consistency](https://developers.cloudflare.com/r2/reference/consistency/) documents visibility of completed writes; it does not settle an in-flight upload. | Source receipts and SQL publication guards remain in their owners; unknown external effects are inspect-first, never blindly replayed. |

Observed terminal result plus `local_activity: settled` proves the scoped
native writer stopped, not that all filesystem writers or external effects
succeeded. A lost response, pending launch or live protected process view stays
ambiguous across request and DO lifetimes. Physical replacement is checked
against exact generation and preserves sticky source-continuity risk.

**Remaining external proof:** 504 owns hosted command/recovery journeys and
490 owns source/release acceptance. No cloud test, deployment, migration or
resource reset was attempted by 496. **Open questions: none within 496's
local required outcome.**

