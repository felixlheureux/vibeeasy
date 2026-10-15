# Task 516 — Remove Project archival state and lifecycle branches

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [515](515-remove-project-archival-interfaces.md)
**Open questions:** none

## Goal

All existing owned Project rows remain ordinary discoverable Projects, with no archival state or archive-dependent runtime/release behavior. Remove the private model and its consumers before rebuilding workspace/source ownership.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`packages/db/src/schema/projects.ts` archivedAt and partial activity index; `packages/db/migrations/`; ProjectsService; `ide/{automatic-checkpoint,idle-retirement}.ts`; `sandbox/project-maintenance.ts`; `deployments/{intent,service,builder,publisher,activation,observation}.ts`; contracts errors and actual test fixtures.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Preserve every existing Project ID, Workspace membership, name/slug, source/revision/checkpoint, deployment, production D1, quota allocation and route. Formerly archived rows become visible/usable to their existing authorized members under ordinary rules. This transition does not wake compute, publish a release, retry a terminal deployment or delete resources.
- Remove archive/reopen service methods and archived-only variants of authorization. Consolidate getAuthorizedProject/getAuthorizedActiveProject only where archive was their sole semantic difference; retain authorization, entitlement and first-development rules at the actual mutation boundary.
- Use an additive Drizzle migration to remove archived_at and replace the owned partial activity index with the unconditional Workspace/activity/id index. Inspect catalog dependencies explicitly; no broad DROP CASCADE and no rewriting applied migration history. Historical migration SQL is not a runtime compatibility layer.
- Remove only archived predicates from deployment admission/publication/activation. Retain desired-generation, cancellation, actor/Project ownership and unknown-effect constraints. Previously terminal/cancelled attempts stay terminal. Review in-flight semantics: no new scheduler scan or automatic replay is introduced by column removal.
- Project capacity already counts all durable intents; it must not increase just because an archive flag disappears. Slug uniqueness and idempotent creation remain unchanged.
- Eliminate archival from idle scheduling and future source publication/retirement tasks. Idle compute retirement remains an internal source-preserving runtime policy. Proper Project deletion is future work and is not implemented, stubbed or implied here.

### Research and implementation consequence

Research reviewed 2026-10-15: PostgreSQL [ALTER TABLE dependencies](https://www.postgresql.org/docs/current/ddl-alter.html). The existing schema has unconditional Workspace/slug uniqueness and a non-archived-only partial activity index. Use pinned Drizzle migration generation and real PostgreSQL proof; do not infer provider cleanup from SQL removal.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [x] AC1: Migrated formerly archived and ordinary rows preserve identity, source/Live references, membership, quota counts and slug constraints, and are discoverable by their owner.
- [x] AC2: No public/private archival state, archive/reopen method, archive error or runtime/deployment predicate remains in active code/schema.
- [x] AC3: Column/index migration succeeds both from the prior schema and on a fresh database without loss of related records.
- [x] AC4: Removing archival triggers no runtime/provider operation, release replay or route change; cancellation/supersession checks still work.
- [x] AC5: Current docs and unfinished tasks describe the new lifecycle; no replacement deletion capability exists.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Real PostgreSQL seeded migration and Project API tests; cross-Workspace denial remains. |
| AC2 | Full semantic inventory and real integration assertions; historical migrations classified separately. |
| AC3 | Existing migrations integration runner; inspect actual catalog and preserved foreign keys. |
| AC4 | Recording narrow provider ports in real DB lifecycle/deployment tests; independent positive release guards. |
| AC5 | Docs/contract/AX checks and final diff; 489 performs the eventual coherent rollout. |

## Implementation plan

### Milestone 1 — Remove private archive decisions

Trace all consumers from the discovered column/method names. Replace archive-only authorization variants and predicates, preserving distinct permission/release checks.

### Milestone 2 — Migrate the schema and close all callers

Generate the additive migration and index change; migrate fixtures, error catalogue and lifecycle callers, then verify prior/fresh schemas and absent side effects.

### Milestone 3 — Prove removal and reconcile contracts

Run the retained failure/race journeys; update architecture, code architecture, interface and quota/lifecycle docs. Recheck 475/487/490 so no later task reinstates archival.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Delete archival service/state/config/error/test-only owners and active instructions. Retain independently meaningful authorization/quota/release assertions. Do not erase completed acceptance evidence or historical SQL merely to make a word search empty.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts tests/integration/projects-lifecycle.integration.test.ts tests/integration/project-entitlements.integration.test.ts tests/integration/deployment-activation.integration.test.ts tests/integration/deployment-controls.integration.test.ts
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm eval:ax
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 490/504 and final 525 own exact hosted retained-product/archival-absence proof; no provider deletion belongs to this task.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `516-remove-project-archival-state`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.

### Execution start — 2026-10-15

`main`, established target `origin/main` (`git@github.com:vibeeasy/platform.git`), base/predecessor `f7d40a7488c2322a6d53db278c63b21af401c713` (completed 515); clean initial worktree. The current human request admits next Task 516 despite the previous run's stop at 515. 513 remains suspended; 434/448 host deferrals are unchanged. No deployment or provider cleanup.

Research: PostgreSQL 18 official ALTER TABLE dependency documentation and Drizzle generate documentation reviewed against installed drizzle-kit 0.31.11 (declared ^0.31.4) / drizzle-orm 0.45.3. Generated 0031 drops only the owned partial index/column and adds the unconditional activity index, without CASCADE or edits to applied SQL. Worker edits remove domain predicates only; no provider API or binding change.

First focused attempt failed Docker preflight inside the sandbox, before discovery. With local Docker access the six selected migration/lifecycle/entitlement/activation/control suites passed 70/70 cases. The new seeded migration explicitly inspects pg_depend and compares retained rows/foreign keys. Further affected and final gates pending.

Affected integration checkpoint: 519/520 passed; the historical preview-free descriptor migration comparison still expected the subsequently removed archived_at field. Updated that historical fixture to compare every retained Project field explicitly, keeping the historical archived seeding and all source/immutability/failure assertions. Root typecheck first hit sandbox EPERM on Astro's local inspector listen, before useful code diagnostics; direct Platform/cloud/tooling TypeScript checks passed. Final gate requires local runtime access. Contracts 54/54 and AX 19/19 scenarios passed.

Final-candidate checkpoint: expanded seeded migration passes with production D1/development snapshots and actual canonical REST list decoding; newly included migration TypeScript passes. Focused correction history: wrong naming-helper import and service-list-vs-REST envelope in the new test were corrected against existing owners; no product workaround. Historical Accounts migration now passes all retained-field/source checks. Architecture/docs checks pass. Semantic inventory finds no archivedAt, project.archived, includeArchived or getAuthorizedActiveProject in active source/tests; remaining archived_at references are explicit historical SQL, removal assertions and retired-selector rejection.

Costly-run question: does the coherent final local candidate retain the complete deterministic contract? New evidence is passing focused migration, 519 prior affected cases and corrected historical comparison; cheaper checks cannot cover the cross-package/Worker/build boundary. Run fresh uncached root `corepack pnpm check` on the current worktree with local Docker/listening access, no cloud deployment/provider deletion. Existing runners own temporary PostgreSQL/workerd/build fixtures and teardown; no new external resources. Preserve the first failing boundary and return to focused diagnosis on failure.

### Final acceptance and delivery

- **AC1/AC3:** The fresh PostgreSQL 18 catalog runner applies all 32 migrations, checks every schema column/index/foreign key, and requires the unconditional activity index. The dedicated seeded 0030→0031 fixture inspects actual archived_at dependencies and compares every retained Project field, membership, source backup, paired development snapshot/checkpoint, production D1 ownership and succeeded/failed/cancelled release row. Existing IDs, Live/desired pointers, timestamps and capacity survive. Formerly archived owners can list/search through the service and actual REST list, authorize, recover the natural creation intent at cap, enable existing Database capability and rename; unrelated actors and conflicting slugs remain denied.
- **AC2/AC4:** Deleted private archive/reopen methods, includeArchived, duplicate active-only authorization, archivedAt schema/index, project.archived error and archive-only maintenance/release predicates. Existing source-intent fences, fresh membership checks, entitlement locks, development admission, terminal releases, desired-generation/cancellation and one-admitted-unknown-effect guards remain. The migration contains only index DDL and DROP COLUMN without CASCADE; no scheduler, runtime/provider operation, release replay or route write was introduced. Existing recording-provider activation/control/publisher/production ownership tests passed. Parent 514 maps removed owners to retained proof.
- **AC5:** Reconciled AGENTS.md and architecture, code/interface, vocabulary, quota/local-development, testing, dashboard/first-Project, application-standard and defect-runbook descriptions. Reviewed current queue tasks including 475/487/490: no later archive lifecycle is reinstated. Historical SQL/archived fixture seeding, completed evidence, unrelated source ZIP archives and retired-selector rejection remain explicitly distinct. No deletion substitute or compatibility state exists.
- **Verification:** focused required six-suite selection 70/70 passed; historical Accounts correction 2/2 passed; expanded seeded migration 1/1 passed with fresh TypeScript inclusion. Contracts 54/54 and AX 19/19 scenarios (77 calls, zero unsafe retries) passed. Fresh root `corepack pnpm check` passed 32/32 tasks with zero cached results in 4m29.141s: all 520 Platform integration, 717 Platform unit, 113 general Worker, 13 application-auth Worker, 8 CLI Worker, 395 dashboard and 381 root cases passed, along with other packages/Auth/starter suites, all types/builds, local D1 and static gates. The clean full gate includes the affected focused cases after debug cleanup.
- **Research:** [PostgreSQL 18 ALTER TABLE dependencies](https://www.postgresql.org/docs/current/ddl-alter.html) and [Drizzle generation](https://orm.drizzle.team/docs/drizzle-kit-generate), with installed drizzle-kit 0.31.11 / drizzle-orm 0.45.3, support additive generation and fail-closed dependency removal. Actual generated metadata differs from prior 0028 snapshot only in projects columns/indexes and snapshot identity (0029/0030 are SQL-only catalog migrations). [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) reviewed; provider APIs/bindings are unchanged. No hosted/provider acceptance is claimed: 489 owns coherent rollout, 490/504 and 525 retain exact hosted proof.
- **Cleanup:** temporary editing/context scripts removed from /tmp; no repository probes, bypasses, scratch files, owned live fixtures or provider resources remain. Verification logs intentionally remain under /tmp/516-*.log for failure/pass evidence, outside the commit. Tracked/untracked diff inspected; only this task's files are included. No unresolved residues.
- **Open questions:** none. Stop after 516; 526 is next but unstarted. 513 suspension and 434/448 host deferrals are unchanged. Delivery targets existing main→origin/main; final response supplies the completion SHA and actual remote verification. Push is not deployment or CI proof.
