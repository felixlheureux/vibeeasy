# Task 495 — Inspect, wait for and cancel an exact native command

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [494](494-native-command-receipts.md)
**Open questions:** none

## Goal

Provide bounded native inspect, wait and cancel operations for an exact execution across requests.

### Why now / dependency

The initiating request currently owns the only useful foreground result; process inspection only reports dev/semantic roles.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at the private runtime capability. Do not add public tools, generic jobs, a persistent shell session or another process supervisor.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 494. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts
- apps/platform/src/sandbox/native-process.ts
- apps/platform/sandbox-native/process-supervisor.mjs

**Known-good pattern:** Use 494's single runner and existing physical-generation checks; native-exec.ts already avoids signalling exited handles.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

Consume [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526). Inspect/cancel the exact root-protected execution/generation and pinned PID namespace; do not reconstruct authority from guest output, a reused numeric PID or a request-local ExecProcess handle. Cancellation publishes the immutable native admission decision/control request, then observes namespace shutdown. Lost replies re-inspect that identity. A stale cancellation cannot enter a successor's namespace. A cold observation checks physical state without starting compute or creating a namespace. Preserve the atomic root-only receipt/privilege boundary introduced by 494.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Expose narrow private runtime methods start/inspect/wait/cancel using 494's execution identity. A later request reads receipts; it cannot reuse a previous request's live ExecProcess object.
- Request wait expiry returns still-running evidence and does not silently cancel the native command. Runtime maximum duration and output quotas remain enforced independently.
- Cancel only the exact admitted generation/process identity, settle owned process groups and observe termination. Retrying cancellation against a terminal execution returns its existing result; PID reuse must never signal a successor.
- On-disk spooling is bounded while the caller is absent. Cursor reads cannot allocate the whole log; retention never prunes active or unresolved execution identity. No indefinitely awaited monitor/wait keeps idle compute alive.

### Required native mechanism from 526

Consume [526](526-native-command-ownership-proof.md)'s observed ownership/settlement decision and regression fixtures. A parent exit or empty process group cannot prove an escaped setsid descendant stopped. Record terminal command status separately from remaining writer activity; exact trusted generation/identity and scoped settlement authorize conflicting admission. Preserve read/inspection and the supported 501 recovery route. Lost request responses or DO restarts never authorize blind launch replay or killing a successor. Revalidate the proof if the pinned provider/image or mechanism changes; do not silently substitute an unproven universal barrier.

### Bound waiting observers at the native owner

Implement the execution-wait and simultaneous-observer limits in the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets). One admitted waiting inspection uses one bounded native wait/read operation under one DO request; do not implement it by repeatedly calling a DO stub. A native receipt check loop, if required by the pinned mechanism, stays within that operation, has an explicit typed cadence/deadline and stops on abort; disclose its work separately. Reuse the exact execution/generation and stream/cursor bounds. Release observer capacity on all exits, including disconnect and teardown, without releasing mutation ownership or signalling the running command. Saturation returns immediately with existing bounded evidence/unknown and retry guidance; no durable waiter tickets or new queue. Preserve immediate inspection and cancellation under saturation. Test the default and a non-default injected limit; [529](529-workspace-request-budget-acceptance.md) consumes the evidence.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

The proposed new command-lifecycle test must use the existing native runner and real two-request/DO-restart behavior; inspect discovery before naming its final selector. Prove the log disk allocation stays bounded without an attached reader.

## Behavior and acceptance

- [ ] AC1: Later requests inspect bounded output and wait on the same execution; request-wait expiry does not cancel it, and exact-generation cancellation never signals a reused PID or successor. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [ ] AC8: Waiting inspections obey the configured duration and per-Project cap; saturation/disconnect cannot accumulate waiters, cancel the command or prevent immediate inspect/cancel.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Hold a real execution; exceed observer capacity, abort one wait, then inspect/cancel and admit another observer | Waiting inspections obey the configured duration and per-Project cap; saturation/disconnect cannot accumulate waiters, cancel the command or prevent immediate inspect/cancel. | 495 native command-lifecycle fixture plus config validation; 529 integrates, 504 confirms hosted |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Short wait expires | Return running/starting with execution identity and cursor; preserve the command. |
| Generation changed | Return interrupted or explicit unavailable evidence for that execution; never attach it to a new PID. |
| Cancel races exit | Return the observed terminal receipt; no signal to a reused PID. |
| Output storage fills/fails | Bound collection and expose the output failure without rewriting a known exit or hiding partial logs. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Add private cross-request execution operations

**Deliverable / implementation:** Use receipt-backed process ownership and bounded log offsets. Ensure the native command outlives a short caller wait without relying on an abandoned promise to drain output.

### Milestone 2 — Implement exact cancellation

**Deliverable / implementation:** Check trusted execution/generation against native evidence before signalling; handle completion racing cancellation and stop forwarding abort after exit.

### Milestone 3 — Prove restart and resource bounds

**Deliverable / implementation:** Evict the DO while compute continues, then inspect the same execution. Exercise output caps, a vanished generation and repeated cancellation without another launch.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- docs/code-architecture.md
- docs/testing.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/command-lifecycle.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`495-native-command-inspection-and-cancellation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

