# Task 524 — Document exact Project and release resource ownership for future deletion

**Task contract:** 2
**Kind:** investigation
**Status:** planned
**Priority:** P1
**Depends on:** [523](523-deployment-phase-state-ownership.md)
**Open questions:** none

## Goal

Produce a complete, source-verified resource ownership and reference map that future proper deletion can consume without recreating archival or inventing cleanup from naming conventions.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

Project/source/checkpoint/deployment/artifact/provider schemas; source GC 488; deployment publisher/activation; native runtime and maintenance successors; OpenTofu shared resources; current explicit cloud fixture cleanup. Inspect exact code and declarations, not only the old assessment.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Inventory Project rows, manifests/blobs, save attempts, pins/readers, executions/logs, physical compute, build staging/artifacts, candidate Workers, serving routes, production D1 and shared platform namespaces/domains/buckets. Classify actual owner and sharing/reference edges.
- For each class record creation/adoption authority, identity evidence, retention owner, active/unknown/pinned references, safe inspection, cleanup prerequisites/order, retry/unknown-delete semantics and current implementation gaps. Absence of a complete lifecycle is a finding, not evidence that a resource leaks.
- Distinguish user-owned production data and serving candidates from disposable build output. Unknown provider effects and route propagation protect the specific affected resources. Age or provider names alone never authorize deletion.
- This is a read-only design/inventory task. Do not implement Project deletion, soft-delete/tombstone fields, purge APIs, global GC, broad bucket expiry, provider mutations or changed retention. Existing 488 source GC remains the only source-retention authority.
- Record concrete seams for a later deletion feature to use existing domain owners, with no second Project lifecycle or generic cleanup engine. Product choices such as account deletion semantics are explicitly outside this task; all facts and decisions required for the inventory itself must be resolved.

### Research and implementation consequence

Reviewed R2 object consistency and KV eventual serving consistency. Re-read exact provider deletion/listing APIs only for classes whose inventory depends on them. This task produces source/design evidence; no resource listing is fabricated and no retention/deletion operation is performed.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: Every currently owned resource class has exact schema/code/provider identity and reference edges, including shared resources.
- [ ] AC2: Unknown effects, active/propagating releases and readers/pins have explicit protection and inspection rules.
- [ ] AC3: Archive state is absent and no deletion capability or provider mutation is introduced.
- [ ] AC4: Future deletion can identify the responsible owner and prerequisites for every resource without relying on names or an unresolved ownership question.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Traceable ownership table linked to actual files and current accepted design. |
| AC2 | Scenario walkthrough against code and existing retained assertions. |
| AC3 | Diff and operation inventory; fresh retired-feature scan. |
| AC4 | Cross-check against runtime/source/deployment creation paths; findings assigned exact existing or future ownership. |

## Implementation plan

### Milestone 1 — Trace creation and reference ownership

Build the table from code/schema/config and compare all creation/adoption paths with current retention/cleanup consumers.

### Milestone 2 — Review failure cases and publish the concise contract

Walk active route, lost upload/delete, pending save, active reader and shared-bucket cases. Put durable ownership facts in current architecture docs and record bounded future product scope in 514.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Update the existing resource ownership sections in docs/architecture.md and docs/code-architecture.md; use docs/resource-naming.md for naming distinctions if needed. Do not create a parallel resource database or duplicate long provider documentation.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm docs:check
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Documentation-only investigation: task-contract, local links and `corepack pnpm docs:check` are the preassigned final gate. No executable code change is planned; code changes require a separately scoped owner.

**External acceptance owner:** None: read-only source inventory. Provider-observed facts must be labelled separately if available; implementation/deletion acceptance belongs to a future explicitly scoped task.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `524-project-resource-ownership-inventory`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
