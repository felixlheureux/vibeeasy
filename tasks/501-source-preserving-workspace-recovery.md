# Task 501 — Recover development without manual coordinator surgery

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [481](481-workspace-recovery-from-latest-source-save.md)
**Open questions:** none

## Goal

Resume a Project after execution uncertainty or runtime replacement without manually editing coordination storage.

### Why now / dependency

The old recovery path only handles no-native owners, and sticky continuity risk can prevent opening verified source after compute loss. 481 alone changes source restore, not command/lifecycle reconciliation.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop only when ordinary source operations/ensure perform documented reconciliation after transient failure and a blocked preservation attempt can be retried through that same supported path. Never make manual DO edits or Project deletion normal recovery. If an exceptional destructive fallback needs a missing public action, split and queue that exact prerequisite before 489; this task cannot claim recovery complete by leaving an unimplemented action in an error message.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 481 and 494–499; execute immediately after 481, before 482. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/source-continuity.ts
- apps/platform/src/ide/runtime.ts
- 481's verified source materializer — follow its actual extracted path from sandbox/workspace.ts; do not create a second restore implementation

**Known-good pattern:** Use 494/495 execution evidence, 496's sole runtime admission and 481's verified latest-source materializer. Reuse the attributed destruction owner and save publication ledger; never use the old effect fence.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

Consume [493's 526 decision](493-agent-workspace-reliability-plan.md#native-ownership-decision-from-526). First reconcile/cancel the original protected native execution and observe its pinned namespace barrier without destroying compute. This retains partial source even after nonzero exit, timeout, caller loss or owner restart. Do not replay a command, use a host PID to kill a successor, or require manual DO edits. Known descendant settlement permits continued source work while external effects remain unknown. Missing/corrupt protected evidence or an unavailable provider stays a precise inspect/export blocker; it never authorizes destruction or restore-over-existing. Only confirmed physical replacement selects latest-save hydration. Preserve the separate source-preservation-before-intentional-replacement contract and its explicit loss-risk fallback requirement.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Reconcile the exact execution and current physical generation. A terminal failed command with known local settlement releases foreground admission without claiming its external effects succeeded or never occurred.
- DO eviction with surviving compute preserves the current files/processes and reconciles ownership; it is not permission to restore. Confirmed physical replacement marks old executions interrupted and restores through 481.
- Before intentional replacement of an unhealthy live runtime, block new conflicting mutations, capture/flush accessible newer source, fence old publication and confirm old compute stopped. A failed observation or a missing process alone does not authorize deletion.
- If newer live bytes cannot be preserved, return precise source-pending/loss-risk evidence and an ordinary supported inspection/export or explicit authorized destructive fallback. Never clear private ledgers by hand, silently discard known recoverable bytes or permanently fence genuinely fresh verified source.
- Keep saved-source inspection/download available independently. Report recovered revision, last confirmed save and possibly unsaved work separately from old command outcome; do not fabricate rollback or source-loss certainty.
- Source capture failure, remote-store outage, invalid manifest and process-control failure remain distinguishable. A provider outage may prevent recovery; it must not become an unexplained permanent internal state after the provider recovers.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Native evidence must cover files written before failure, continued valid edits and exact R2 revision recovery. Use deterministic injection for lost receipts and real owned compute replacement for physical-stop claims. No customer Project is reset to manufacture evidence.

### Required connected continuation and pressure matrix

For ordinary nonzero exit, settled timeout/cancellation, lost response, optional-role failure, DO restart with surviving compute, confirmed physical loss, and bounded CPU/output/disk exhaustion, record the exact next action and complete **inspect → read → repair → exec → save** where source remains accessible. Known physical loss recovers the last verified saved bytes and reports the unsaved window. Uncertain live writers use 526's supported reconciliation/replacement path; a PID absence, expiry or manual DO-ledger edit is not settlement. Verify no duplicate native/provider effect, no automatic production release and bounded retained output/staging. Include a command that modifies package.json and lockfile across capture: exact saved bytes are not a claim that checks passed. No acceptance row closes solely because an expected error string appeared.

## Behavior and acceptance

- [ ] AC1: Ordinary supported recovery reconciles exact command/generation state, preserves accessible newer source before intentional replacement and resumes verified source without manual DO edits or Project deletion. Every locked decision and named milestone remains required.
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
| Command outcome unknown but local execution settled | Resume new work; previous command remains inspect-first for replay. |
| Live runtime still has accessible unsaved source | Preserve and publish it before intentional destruction; save failure prevents that destruction. |
| Container already lost | Restore latest verified save, expose possible unsaved loss and permit editing. |
| Observation or destroy response lost | Reconcile same transition; do not issue another destructive action or assume stopped. |
| Remote source corrupt/unavailable | Specific source failure with diagnostics; no older/template fallback falsely presented as latest. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Implement bounded execution reconciliation

**Deliverable / implementation:** Use exact receipts/generation to settle local ownership. Preserve uncertain external-effect history without replay and avoid polling another Project or unknown PID.

### Milestone 2 — Connect safe runtime replacement to source recovery

**Deliverable / implementation:** Use the existing destruction capability with attributed reason and 481's restore. Persist phase/target before effects; inspect after lost responses. Never overwrite a surviving live tree; freeze admission only for the actual transition.

### Milestone 3 — Prove continuation instead of deletion

**Deliverable / implementation:** Run the incident-shaped timeout and supervisor-identity failures, then read/edit/save/run another command. Cover live DO restart, confirmed replacement, failed preservation, stale old save completion and lost destruction/restore reply.

## Removal and documentation

### Documentation impact

- AGENTS.md
- docs/architecture.md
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
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-recovery.runtime.test.ts tests/runtime/native/command-lifecycle.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`501-source-preserving-workspace-recovery`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

