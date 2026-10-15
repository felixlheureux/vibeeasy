# Task 522 — Remove the custom PostgreSQL client and its last callers

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [521](521-platform-owned-database-lifetimes.md)
**Open questions:** none

## Goal

The repository has one supported database connection model. Remove RequestScopedClient, lazy-connect/query-chain overrides and private driver state after migrating remaining tooling and fixture callers.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`packages/db/src/client.ts` and exports; real remaining createDb/createDatabaseClient usages across scripts, migrations, local/cloud test fixtures and entrypoints; packages/db/tests/client.test.ts. Use 519 inventory and a fresh repository-wide search.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Every remaining caller explicitly owns connection lifetime through the canonical connected handle/scope. CLI/test database lifetimes may be longer than a request but are explicit and closed by their existing owner; no global Workers client or hidden fallback.
- Delete the subclass, its private field read, promise chain, old lazy factory and now-exclusive tests/aliases. No dynamic flag, overload compatibility wrapper or second factory selected by environment.
- Preserve real PostgreSQL isolation, migration fixtures and cause fidelity. Replace tests of custom implementation details with real connection/transaction/cleanup behavior. Do not mock Drizzle/SQL to make adoption pass.
- Keep existing provider/client pins unchanged. Missing supported adapter behavior is a blocker with a reproducer, not permission to restore the old layer under another name.
- Record the final connection creation/close owners and prove the whole repository gate. This completes the pre-runtime database foundation; it does not change release retries or claim hosted rollout.

### Research and implementation consequence

Reuse the already-tested pinned mechanism from 519. No speculative driver upgrade or new provider research beyond verifying current pins have not changed; if they did, rerun owning compatibility checks.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: No RequestScopedClient/private _connected/custom query scheduling or lazy compatibility factory remains in active source or exports.
- [ ] AC2: CLI/migration and test fixtures connect explicitly, preserve isolation and close owned clients without leaks.
- [ ] AC3: Auth and Platform retain passing owned-scope behavior after the last old export disappears.
- [ ] AC4: Docs state one implemented database mechanism and no permanent transitional mode.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Semantic absence scan, types and full repository gate. |
| AC2 | Real PostgreSQL migration/client/fixture suites and process/resource cleanup evidence. |
| AC3 | Affected Auth/Platform suites and 519–521 proof inventory. |
| AC4 | Docs and dependency graph checks; complete source caller inventory. |

## Implementation plan

### Milestone 1 — Migrate remaining owned consumers

Use exact search results to migrate scripts/fixtures and narrow remaining callers; preserve fixture ownership and current test discovery.

### Milestone 2 — Delete the old implementation and prove completeness

Remove old exports/types/fixtures, run final real boundary checks and full gate, and update connection ownership documentation.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Delete the old implementation and its exclusive documentation. Historical completed results remain dated; current docs cannot teach lazy subclass behavior after this task.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts tests/integration/admission-and-workspace.integration.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 490/504 and 525 own exact hosted integration after coherent deployment, not this local factory removal.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `522-retire-custom-postgres-client`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
