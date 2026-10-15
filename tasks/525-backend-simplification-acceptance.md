# Task 525 — Accept the complete backend simplification without reliability regression

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [524](524-project-resource-ownership-inventory.md), [490](490-source-autosave-hosted-acceptance.md), [504](504-workspace-reliability-hosted-acceptance.md), [517](517-shared-backend-diagnostic-primitives.md), [518](518-bounded-backend-response-reading.md), [522](522-retire-custom-postgres-client.md), [523](523-deployment-phase-state-ownership.md)
**Open questions:** none

## Goal

Preserve [529](529-workspace-request-budget-acceptance.md) and 504-Q request/duration acceptance through the final shared-backend changes. Rerun affected count/config/idle assertions where call paths or scheduling changed; reuse hosted evidence only for an identical relevant candidate/config and assertion. No new baseline may silently normalize a request regression.

Verify that the final combined backend is simpler in ownership and lifecycle while preserving source, authorization, command continuation, exact release and independent Live serving. This acceptance precedes the test-performance baseline so measurements use the final architecture.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

Parent 514 coverage/removal matrix, accepted 490/504 ledgers, 515–524 completion evidence and 526 native proof, current task queue and docs/testing.md. Use existing local/cloud fixture owners; no new universal test framework.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Accept one exact final commit/image/config/schema combination. Earlier passes are reusable only for unchanged code/environment and exact assertions; never call 470/490/504 evidence a pass of changed 517/518/523 behavior without checking it.
- Demonstrate ordinary failure → inspect → read → repair → execute → durable save → exact release using real retained paths, plus owner restart, physical replacement, loss of reply, output flood and save pressure. Preserve the distinction between local settlement and external uncertainty.
- Verify no archive/reopen surface, state, guards or hidden deletion substitute remains. Test preservation and ordinary authorized access to a previously archived fixture; no implicit wake/replay/release after migration.
- Require evidence of fewer authorities/duplicated mechanics and explicit connection lifetimes. Count owners, blocking transitions and independent maintenance implementations before/after; do not require arbitrary line/file-count reductions or invent performance percentages.
- Preserve 513 suspension, 434 host deferral, separate production environment and all scoped waivers. This task does not silently resume them. Hosted acceptance/deployment uses existing procedures only under actual environment authority; absent access stays awaiting_acceptance.
- No unsafe cleanup, timeout increase, weakened coverage or mass retry to obtain a pass. Defects become bounded owning fixes with original evidence retained, followed by affected revalidation.

### Research and implementation consequence

Use the pinned versions and official-source consequences recorded by each child; revalidate changes in provider/runtime since those proofs. Public documentation, local simulation and actual hosted behavior are separate evidence.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: Source/runtime failures permit the defined next useful action and saved source survives confirmed compute replacement without false loss/success claims.
- [ ] AC2: Archival is absent and migrated Projects/source/Live references, quota counts and cross-Workspace authorization remain correct.
- [ ] AC3: Auth/Platform use ordinary connected pg scopes with no private driver API/global client, and provider waits hold no migrated deployment SQL scope.
- [ ] AC4: Shared diagnostics and bounded I/O retain actionable secret-free causes, correlation and cleanup behavior across the actual adapters.
- [ ] AC5: Exact-source build, production SQL inspection, activation uncertainty and prior Live/control-plane independence remain correct.
- [ ] AC6: Obsolete code/config/docs are removed; ownership/state complexity and operational measurements are recorded; all required gates/questions are closed.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Fresh 504 continuation matrix and 490 durability/provenance assertions against final candidate. |
| AC2 | Real DB migration plus authenticated REST/MCP/dashboard development fixture. |
| AC3 | Local actual-adapter proof plus hosted Hyperdrive request/Workflow observations. |
| AC4 | Fresh hosted sink/BFF/provider/source-stream cases from 470 mapped to changed owners. Explicitly rerun [527](527-retirement-reconciliation-cause-preservation.md)'s retirement-plus-inspection failure/no-replay regression and [528](528-auth-session-origin-diagnostics.md)'s real DB direct/HTTP/page session-origin/cleanup cases at their replacement owners; retain matched hosted boundary evidence. |
| AC5 | Configured real-cloud release and loss/inspection fixtures; no mocked provider pass. |
| AC6 | Complete removal map, final fresh deterministic/cloud evidence, owned cleanup and Git delivery. |

## Implementation plan

### Milestone 1 — Audit the final candidate and evidence map

Resolve actual revisions, owners, removal inventory, test discovery and environment prerequisites; record before/after ownership and remaining exact assertions.

### Milestone 2 — Run integrated failure and retained-service journeys

Run cheapest faithful local cases first, then exact authorized hosted source/command/Auth/release cases; diagnose failures narrowly and preserve evidence.

### Milestone 3 — Close the architecture and delivery record

Reconcile docs/tasks/queue, classify retained independent mechanisms, verify owned cleanup and report all required results and remote delivery.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Resolve current documentation drift in owning docs; do not rewrite historical passes. Remove owned probes and stale retired-feature instructions. No implementation is considered accepted if required behavior remains a TODO or an undefined future task.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm check
corepack pnpm eval:ax
corepack pnpm test:cloud:production-release
corepack pnpm test:cloud tests/cloud/project-access.cloud.test.ts tests/cloud/control-panel.cloud.test.ts tests/cloud/checkpoint-download.cloud.test.ts tests/cloud/development-process-lifecycle.cloud.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** This task owns final integrated hosted proof. Also run the actual current 490/504 selectors and declared full cloud acceptance gate in docs/testing.md; list nonzero discovered cases. Named-host acceptance held by 434 remains separate.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `525-backend-simplification-acceptance`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
