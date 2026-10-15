# Task 519 — Introduce explicit owned PostgreSQL connections using the supported driver

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [526](526-native-command-ownership-proof.md)
**Open questions:** none

## Goal

Provide the single target connection/scope primitive for the backend using ordinary pg.Client and explicit connection ownership. Establish real PostgreSQL/Drizzle compatibility before migrating Auth and Platform; retire the old subclass in 522 after its last caller moves.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`packages/db/src/client.ts`, `src/index.ts`, `tests/client.test.ts`, current Platform/Auth database-scope helpers; pnpm-lock.yaml resolves pg 8.23.0, @types/pg 8.23.1, Drizzle 0.45.3 and Better Auth 1.7.7.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- The target owner creates a fresh pg.Client, awaits connect once, supplies that connected client to the pinned Drizzle adapter and closes it once after the owned action. A failed/closed client is never reconnected or reused; a new scope creates a new client. No query/connect/end subclass overrides, private _connected reads, global client or driver-level Pool in Workers.
- Keep the API small: one connected handle factory needed by long-lived local fixtures and one callback scope built on it. Choose names to fit package exports; business services receive a Database within scope or an explicit scope function, never a service locator.
- The shared scope owns connection/cleanup mechanics. Failed action plus failed close retains the primary error as cause with secondary cleanup evidence. Successful action plus close failure preserves the completed action and reports cleanup through an injected accountable sink; sink failure cannot rewrite a committed business result. No automatic query/transaction replay.
- Auth-specific framework-consumed error accumulation stays in its adapter; public error mapping, telemetry delivery and provider retry policy do not enter packages/db. No dependencies from db to Platform/Auth/Sentry.
- Preserve native pg Promise/callback behavior through the unmodified driver and actual Drizzle transactions; test real consumer shapes rather than implement every speculative overload. Independent queries remain driver-managed; remove the extra serial promise chain only through supported driver behavior.
- 520/521/522 are an explicit staged caller migration, with one final target and no runtime switch. Existing factory remains only for enumerated unmigrated callers until 522; these intermediate commits are not separately deployed.

### Research and implementation consequence

Reviewed [Hyperdrive lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/), [pg Client API](https://node-postgres.com/apis/client) and [Drizzle PostgreSQL integration](https://orm.drizzle.team/docs/get-started-postgresql). Hyperdrive owns origin pooling and cleans invocation-scoped edges; VibeEasy still closes shorter owned scopes and local Node fixtures explicitly. Current Drizzle web examples may target a newer major: use installed 0.45.3 source/types, not copied latest snippets. No package upgrade is part of this task.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [x] AC1: Real pg/Drizzle queries and transactions use a connected ordinary client and close exactly once, including no-query and connect-failure cases.
- [x] AC2: Primary/cleanup failure combinations preserve truthful outcomes and causal relationships.
- [x] AC3: Concurrent queries, rollback, callback shapes actually used and a later independent scope work without custom scheduling or private driver fields.
- [x] AC4: The new primitive introduces no global connection, transport policy, retry engine or backwards-compatible facade; all remaining old callers are inventoried for 520–522.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Real PostgreSQL/Testcontainers tests through the existing package/client harness. |
| AC2 | Focused injected connection boundary plus real commit/rollback observations. |
| AC3 | Pinned real adapter tests; failed connection is followed by a new client, not a reconnect. |
| AC4 | Package dependency/export review and exact caller inventory. |

## Implementation plan

### Milestone 1 — Implement and prove the owned primitive

Inspect the exact installed driver and Drizzle source/types, introduce the narrow connected handle and callback scope, and exercise actual real-DB consumer shapes.

### Milestone 2 — Prove failure precedence and define caller migration

Add small failure-boundary tests, document result/cleanup ownership and list actual Auth, Platform, Workflow, CLI and fixture consumers for the next tasks.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Update docs/code-architecture.md with the target primitive and explicit staged adoption state. Do not prematurely delete an in-use factory; 522 must remove it and all compatibility plumbing. No new package or database technology is needed.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 525 owns hosted Hyperdrive/Auth/Platform integration on the final candidate; local real adapter compatibility and failure proof are owned here.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `519-owned-postgres-connection-primitive`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Starting state: clean `main` at `2388ff23cea2e6b22209e596cf97a75ed852ef70`, tracking `origin/main`. Predecessor 526 is complete under its recorded human waiver. Suspended 513 and 434's separate host proof were untouched.

- AC1/AC3: `packages/db/src/owned-client.ts` owns a connected ordinary `pg.Client`/Drizzle handle and callback scope. It attempts one close after failed connect, makes handle close idempotent, and never reconnects or replays. Real PostgreSQL 18 tests cover parameterized Promise/config/callback queries, concurrent dispatch on pinned pg, Drizzle commit/rollback, separate later scopes and failed-connect recovery. A package unit test covers no-query and close counts.
- AC2: Failed action or connect plus failed close retains both errors in an `AggregateError` with the primary cause. Completed action plus failed close reports through the required injected sink without changing the result, even if that sink throws. Unit tests assert error identity, order and exact close.
- AC4: No global client, pool, retry, transport policy, new dependency or compatibility facade was added. Production `createDb`/`RequestScopedClient` callers remain in Auth `apps/auth/src/database-scope.ts` (520), Platform `apps/platform/src/database-scope.ts` (521), `scripts/admission/cli.ts` and `scripts/dashboard-dev.ts` (522). Test/fixture callers remain under `apps/auth/tests`, `apps/platform/src` tests, `apps/platform/tests`, `tests/cloud/providers`, `tests/llm-mcp`, `tests/local`, `tests/provider` and root architecture tests; 520–522 migrate their respective fixtures. Exact searchable inventory: `rg -l 'createDb|createDatabaseClient|RequestScopedClient|DatabaseClient' --glob '*.ts' apps packages scripts tests`.
- Research: lockfile pg 8.23.0, @types/pg 8.23.1 and Drizzle 0.45.3; inspected installed Drizzle node-postgres driver/session source and types. Current [pg Client API](https://node-postgres.com/apis/client), [Drizzle PostgreSQL integration](https://orm.drizzle.team/docs/get-started-postgresql) and [Hyperdrive lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/) support explicit connection/close. Current Drizzle examples target a later release, so implementation used pinned adapter behavior. No upgrade.
- Verification: db test (10 selected), db typecheck, focused real PostgreSQL owned-client integration (2 selected), required migrations integration (1 selected), Platform typecheck, architecture check and docs check passed. Fresh root `corepack pnpm check` passed 32/32 tasks, zero cached, including 45 Platform integration files/522 tests and local Worker lanes. Initial focused run selected zero cases due to an invalid direct `pg` test import in Platform; removing it restored discovery. A test formatting failure was corrected before the full gate.
- Removal/docs: no legacy caller removed before 520–522; original assertions remain. Updated `docs/code-architecture.md` and 514's removal/proof map. No public schema, configuration, infrastructure, resource naming or starter behavior changed.
- External acceptance: 525 owns hosted Hyperdrive/Auth/Platform integration on the coherent candidate; it was not run here. Open questions: none. Debug residue: none; Testcontainers containers stopped. Delivery SHA and verified `origin/main` result are reported in the final response.
