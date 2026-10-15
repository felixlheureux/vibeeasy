# Task 522 — Remove the custom PostgreSQL client and its last callers

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: No RequestScopedClient/private _connected/custom query scheduling or lazy compatibility factory remains in active source or exports.
- [x] AC2: CLI/migration and test fixtures connect explicitly, preserve isolation and close owned clients without leaks.
- [x] AC3: Auth and Platform retain passing owned-scope behavior after the last old export disappears.
- [x] AC4: Docs state one implemented database mechanism and no permanent transitional mode.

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

Starting state: clean `main` at `7d83e9ab`, tracking `origin/main`; no staged, unstaged, untracked or unpushed task work. 519–521 were complete; suspended 513, 434's named-host deferral and accepted 470 evidence were preserved.

- AC1: Deleted `RequestScopedClient`, its connect/query/end overrides, private `_connected` read, `createDb`, `createDatabaseClient` and `DatabaseClient` exports. Repository-wide active TypeScript search for those identifiers/calls is empty. `packages/db` now exports only the connected handle/scope and binding resolver.
- AC2: CLI and dashboard startup, migration setup/isolation, Platform native/integration, local, LLM, provider and cloud fixtures explicitly await `createConnectedDatabase` and close their own handles. Separate contender clients remain separate for SQL lock/race proof; isolated database cleanup closes clients before `DROP DATABASE`. CLI reports redacted close failure without replacing a completed command result. Cloud fixtures connect at their owning asynchronous entry points and deduplicate concurrent connection requests. No cloud suite was run in this local task.
- AC3: Auth's owned scope remained unchanged and passed its real PostgreSQL integration suite. Platform's complete 45-file PostgreSQL integration lane passed after the source archive fault injection was corrected to close the injected ordinary client. The retained `owned-client` unit and real PostgreSQL tests cover connection order, close once, failed connect/action/close causes, callback/transaction behavior and independent later scopes; 519–521 evidence remains intact.
- AC4: Updated `docs/code-architecture.md` to describe one implemented mechanism, `docs/testing.md` to state explicit fixture ownership, and 514's removal/current-state map. The queue advances only after this completed local foundation. No public schema, configuration, infrastructure, resource naming or starter behavior changed.
- Decisions/research: reused the pinned pg 8.23.0, @types/pg 8.23.1 and Drizzle 0.45.3 adapter proved by 519, with no version upgrade. The dashboard launcher keeps its existing connection/query timeouts using an ordinary `pg.Client` supplied to the canonical handle; root tooling declares those already pinned packages directly. Inspected installed Vitest 4.1.11 suite collector: it awaits async suite factories, so suite-scoped fixture clients are connected before DB-backed service construction. Hosted Hyperdrive/transport acceptance remains with 525 and coherent rollout/hosted source acceptance with 489/490/504; none was claimed here.
- Verification: `corepack pnpm --filter @vibeeasy/db test` (2 files/5 tests) and typecheck; Platform focused migrations/admission/projects (4 passed/25 tests, then naming 7 tests); corrected source archive focused (8 tests); `corepack pnpm --filter @vibeeasy/auth test:integration` (2 files/36 tests); `corepack pnpm typecheck:tooling`, Platform typecheck, `docs:check`, `check:architecture`, frozen offline install and `git diff --check` passed. Fresh final root `corepack pnpm check` passed 32/32 tasks, zero cached in 7m46s, including Platform integration 45 files/523 tests, Platform Worker 15 files/113 tests, Platform unit 59 files/718 tests, Auth integration 2 files/36 tests and root 36 files/381 tests. The first full Platform run had 1/523 failure because a mechanical edit pointed fault injection at a nonexistent handle; preserving the intended closed-client cause and rerunning its focused file resolved it before the fresh root gate.
- Removal/cleanup: retired subclass-only tests were removed; binding shape and the owned-client failure/cleanup assertions remain. Temporary codemods were removed, Testcontainers and test runners exited, and no owned debug probe remains. Open questions: none. Delivery SHA and verified `origin/main` result are reported in the final response; push is not deployment or hosted proof.
