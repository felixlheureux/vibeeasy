# Task 517 — Consolidate shared backend diagnostic primitives

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [504](504-workspace-reliability-hosted-acceptance.md)
**Open questions:** none

## Goal

Auth and Platform share one pure implementation of identical redaction and byte-budget/error-walk mechanics while preserving each accountable capture boundary and its privacy policy.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/src/errors.ts` redactDiagnosticString and bounded projection; `apps/auth/src/diagnostics.ts`; Sentry/console adapters and 450–470 regression fixtures. Inspect 519–522 cleanup consumers and current browser/server dependency graph.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Extract only demonstrably identical pure mechanics into one narrowly named backend-safe module/package. Choose the location after checking existing package ownership; do not put private diagnostic records into public contract DTOs or create a generic common/utils framework.
- Keep sink capture, occurrence identity, known-secret lists, domain context, public explanation allowlists and native private tails at their present owners. No global dedupe, catch-log-rethrow layers or new telemetry system.
- A data-only bounded projection may be shared only where truncation/descriptor/cycle/aggregate policies match; explicit small domain adapters are preferable to a mode-rich universal serializer.
- Preserve actual error type/message/cause/aggregate relationships and selected source frames. Tests prove useful detail survives as well as credentials being removed. Never forward arbitrary SQL, command output, customer source or provider bodies.
- Do not export Node/provider dependencies into the dashboard browser graph. Mechanic extraction must remove duplicate implementations and their synchronized maintenance without weakening independent boundary expectations.

### Research and implementation consequence

Internal extraction with unchanged pinned Sentry/native protocols; no invented provider guarantee. Reuse exact accepted diagnostic tests from 470 and installed SDK types; revalidate only if an adapter mechanism changes.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: Equivalent redaction and UTF-8 budgets behave identically in Auth and Platform through their actual capture paths.
- [ ] AC2: Nested/repeated causes, aggregates, cycles, getter traps, oversized text and multibyte boundaries retain useful bounded evidence.
- [ ] AC3: Origin capture and terminal correlation remain single-owned; failure of one sink does not suppress another or change the product result.
- [ ] AC4: Duplicated pure implementations are removed, while distinct privacy/capture policies remain explicit and package imports stay valid.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Shared canary corpus plus retained independent Auth/Platform integration assertions. |
| AC2 | Pure mechanic tests and real SDK-envelope regressions. |
| AC3 | Existing 450–470 capture/failure-containment tests, plus [527](527-retirement-reconciliation-cause-preservation.md)'s dual-failure graph and [528](528-auth-session-origin-diagnostics.md)'s pre-reduction session origin through their current owners. Keep collection at the domain boundary; shared projection must not add capture. |
| AC4 | Source/dependency inventory and architecture checks. |

## Implementation plan

### Milestone 1 — Extract the proven common mechanics

Compare exact current implementations and policy expectations, select narrow exports and migrate both owners without introducing modes for unrelated cases.

### Milestone 2 — Prove actual boundary fidelity

Run old independent capture assertions through the new implementation, delete duplicate mechanics and document the remaining policy owners.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Remove duplicate redaction/budget/walk code and obsolete exports. Update docs/code-architecture.md and the accountable capture/retrieval sections of docs/beta-defect-runbook.md; no new general observability handbook.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/errors.test.ts
corepack pnpm --filter @vibeeasy/auth test:unit tests/sentry.test.ts
corepack pnpm check:architecture
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 525 owns fresh hosted sink/correlation and privacy proof for this final refactor candidate.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `517-shared-backend-diagnostic-primitives`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
