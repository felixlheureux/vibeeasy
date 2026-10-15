# Task 526 — Establish a proven native command ownership and settlement contract

**Task contract:** 2
**Kind:** investigation
**Status:** planned
**Priority:** P0
**Depends on:** [516](516-remove-project-archival-state.md)
**Open questions:** none

## Goal

Resolve the native mechanism and evidence needed by 494–496 before implementation. Produce a small executable proof and an explicit ownership/settlement decision covering ordinary descendants, escaped descendants, lost responses and owner restarts. A written claim without the required observations is insufficient.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/sandbox-native/process-supervisor.mjs`, `src/sandbox/{native-exec,native-process,project-sandbox}.ts`, Dockerfile and existing runtime/native cancellation, lease-settlement and stale-caller fixtures. Parent 493 distinguishes foreground admission from arbitrary background writers.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Keep one ProjectSandbox admission owner and one native command runner. Determine exactly which processes that runner owns and which trusted observation authorizes the next conflicting foreground mutation. Scope settlement honestly; group exit does not establish filesystem-wide quiescence.
- Cloudflare exec returns process control, but request cancellation does not terminate it, and kill/signal target the launched process. Process-group cleanup does not contain setsid escape. Prove any additional containment primitive against the pinned image/provider before relying on it; do not assume privileged cgroups, a request-local handle surviving eviction, or trusted guest-writable receipts.
- Use the smallest supported design: retain bounded supervisor/group evidence for the scope it can prove, explicitly represent escaped/uncertain writer activity, and specify the non-destructive reconcile or source-preserving replacement path consumed by 501. Never resolve uncertainty by expiry, PID absence alone, fabricated receipt trust or automatic command replay.
- Demonstrate two distinct cases: DO restart with surviving compute preserves files/processes; confirmed physical replacement permits latest-save hydration. No blanket restart after ordinary command failure.
- If a claimed mechanism cannot meet a required invariant, resolve a supported alternative and update 493/494–496/501 before marking complete. Unavailable decisive provider evidence leaves this investigation blocked; do not hand an unanswered architecture question to implementation.
- Probe only disposable owned fixtures with bounded CPU/output/disk/time and exact cleanup. No existing customer Project, shared namespace or production resource is reset.

### Research and implementation consequence

Pinned baseline: @cloudflare/sandbox 1.0.0, Wrangler 4.147.0; record actual image digest at execution. Read [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) and [process descendants](https://developers.cloudflare.com/containers/guides/execute-commands/#stop-the-processes-a-command-starts). Official docs demonstrate the group-escape limitation; they do not prove a universal native barrier. Revalidate any kernel/native facility used by the selected design.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: The selected mechanism names exact trusted control state, process scope, settlement evidence, restart behavior and the smallest supported recovery path.
- [ ] AC2: A shell child and a setsid child that continue writing after parent exit cannot yield a false all-writers-stopped claim.
- [ ] AC3: Lost launch/finish replies, cancel-versus-exit, PID reuse and DO restart cannot duplicate launch or signal a successor.
- [ ] AC4: Ordinary nonzero exit and settled timeout preserve partial source and permit subsequent read/edit/exec; uncertainty has a concrete supported continuation.
- [ ] AC5: No required design question remains and the proof introduces no generic coordinator/framework or shipping compatibility mode.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | A decision table in 493 with pinned versions, source links, positive/negative observations and consumed task amendments. |
| AC2 | Real pinned native fixture; identify observable scope and verify next-action behavior. |
| AC3 | Existing native/workerd fixture extended with bounded fault injection; provider-dependent semantics observed on an owned development fixture. |
| AC4 | End-to-end native journey, not just error-string assertions. |
| AC5 | Review revised dependent task contracts and owned fixture cleanup evidence. |

## Implementation plan

### Milestone 1 — Enumerate exact guarantees and reproduce the hard cases

Inspect pinned runtime/native code and current API/type contracts. Run small real fixtures for normal and escaped descendants, request loss, restart, identity and cleanup races; record first-failure evidence.

### Milestone 2 — Select the minimal mechanism and update dependent specifications

Compare only mechanisms supported by evidence. Record decision, limitations, failure/next-action table, fixture commands and bounded resource policy; amend the exact owning tasks before admitting 494.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Keep only reusable regression fixtures and concise decision evidence in 493. Delete temporary probes and measurements containing customer data. No product implementation or new abstraction beyond the proof is authorized by this investigation.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/cancellation.runtime.test.ts tests/runtime/native/lease-settlement.runtime.test.ts tests/runtime/native/stale-caller.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** The hosted native assumptions selected here require a bounded owned development proof before this task closes; 504 later verifies the integrated product. Missing cloud access is blocked, not a local pass.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `526-native-command-ownership-proof`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
