# Task 494 — Record native command lifecycle independently of application success

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [522](522-retire-custom-postgres-client.md), [526](526-native-command-ownership-proof.md)
**Open questions:** none

## Goal

Persist an inspectable native command receipt without confusing a failed command with an unsettled local writer.

### Why now / dependency

Foreground commands currently emit one reply without a stable inspectable execution record. timedOut always forces unknown, while native admission records only a broad durable effect.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at native receipt production and correct classification. Public asynchronous tools belong to 499; ownership replacement belongs to 496.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisites:** 522 and the accepted native mechanism from 526. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/sandbox-native/process-supervisor.mjs
- apps/platform/src/sandbox/native-io.ts
- apps/platform/src/sandbox/project-sandbox.ts

**Known-good pattern:** Reuse bounded native streams, atomic rename and guarded cancellation in native-process.ts/native-exec.ts; retain the captured originating exception.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Mint execution identity before launch in trusted runtime state and correlate request/operation/generation. Store bounded per-execution output and lifecycle receipts outside Project source; customer-writable files are evidence, never authorization.
- Represent command exit/timeout/cancellation independently of observed local activity. Do not promote a timeout to success; do not claim that a known exit establishes completion of arbitrary network side effects.
- Write terminal receipts atomically, with exit/signal/reason and timestamps. Preserve terminal evidence if the response is lost. Missing, malformed or truncated evidence remains explicit unknown; never fabricate success from a missing PID.
- Keep existing synchronous consumers working through the same runner until 495/499 consume its new capabilities. Do not add a second command executor or change release behavior.

### Required native mechanism from 526

Implement [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526): an execution-scoped PID namespace, root-only pinned identity/procfs and lifecycle state, and one unprivileged Project UID for **every** customer-code entry path. Move generated source/home/cache ownership coherently, drop groups/capabilities, set no_new_privs, and protect image helpers/control state before treating any native receipt as trusted. Preserve the native fixture's guest-forgery denial and late-launch cancellation assertions. Production privileged helpers are image-owned; the proof's source-file controller transport is fixture-only and must not ship. This is the same native runner, not a second coordinator or executor. Re-run sizing against actual callers before implementation; the privilege invariant cannot ship partially.

Root admission must atomically choose admitted/cancelled before source writes or customer launch; a persisted cancel fence excludes a late original launch. Never remove its tombstone while an old provider launch can still arrive. A terminal receipt describes command outcome; only the matching pinned dead namespace plus empty protected proc view settles descendants. If the receipt is lost/corrupt but kernel settlement is known, retain unknown command outcome separately. Keep managed-role/background-writer scope explicit; no filesystem-wide quiescence claim.

Privileged helper executable paths, cwd and environment are code-owned. Customer argv/environment reach only the child after privilege removal, behind an explicit option boundary; they cannot replace setpriv/unshare flags, inject a root NODE_OPTIONS/LD_PRELOAD or select root-evaluated source. Keep writable source/home/cache separate from immutable image tooling and protected native control state.

Consume [526](526-native-command-ownership-proof.md)'s observed ownership/settlement decision and regression fixtures. A parent exit or empty process group cannot prove an escaped setsid descendant stopped. Record terminal command status separately from remaining writer activity; exact trusted generation/identity and scoped settlement authorize conflicting admission. Preserve read/inspection and the supported 501 recovery route. Lost request responses or DO restarts never authorize blind launch replay or killing a successor. Revalidate the proof if the pinned provider/image or mechanism changes; do not silently substitute an unproven universal barrier.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Use actual native processes for exit/pipe/process-group claims; synthetic ports may inject lost transport after a real receipt. Assert partial stdout/stderr and changed file bytes survive a terminal failure.

## Behavior and acceptance

- [ ] AC1: A command has a trusted execution identity and bounded atomic terminal receipt that survive a lost response; nonzero exit, timeout and observed local settlement remain distinct facts. Every locked decision and named milestone remains required.
- [ ] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [ ] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [ ] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [ ] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [ ] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [ ] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| Launch rejected before process exists | Return not_started with actual cause; no phantom running execution. |
| Timeout with observed group cleanup | Persist timed_out and scoped settlement; file changes remain eligible for saving. |
| Helper/stream fails before terminal evidence | Persist or expose unknown and the last observed phase; do not lose earlier logs or replay. |
| Receipt bytes forged or exceed bounds | Reject as untrusted evidence; retain trusted Project/execution identity. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Record launch and terminal evidence

**Deliverable / implementation:** Introduce the narrow receipt type and execution directory. Thread the platform identity through runCommand and supervise; capture a terminal receipt before emitting the result. Preserve bounded stdout/stderr, truncation and actual exit information.

### Milestone 2 — Classify timeout and settlement separately

**Deliverable / implementation:** Keep process-group TERM/KILL cleanup and guarded native handles. Report observed scoped settlement independently from command outcome; retain uncertainty for pipe/observation failures or known escaped descendants. Do not infer quiescence from receiverSettled.

### Milestone 3 — Prove receipt survival and fidelity

**Deliverable / implementation:** Extend native execution fixtures for lost reply after receipt publication, timeout, nonzero exit and malformed receipts; preserve the meaningful escaped-descendant regression without requiring permanent Project fencing.

## Removal and documentation

### Documentation impact

- docs/code-architecture.md
- docs/agent-interface.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts src/sandbox/native-error.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/io.runtime.test.ts tests/runtime/native/cancellation.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`494-native-command-receipts`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

