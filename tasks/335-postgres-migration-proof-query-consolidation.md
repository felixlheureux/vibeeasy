# Task 335 — Consolidate PostgreSQL Migration-Proof Queries

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P1
**Depends on:** [334](334-bounded-wrangler-d1-fixture-invocations.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

Read parent 323 and current migration/testing guidance.

Expected change:

```text
apps/platform/tests/integration/migrations.integration.test.ts
```

Inspect only:

```text
packages/db/migrations/meta/_journal.json
packages/db/migrations/*.sql
packages/db/src/schema/index.ts and exported schema owners
apps/platform/tests/integration/support/integration-setup.ts
apps/platform/tests/integration/deployments.integration.test.ts
apps/platform/src/projects/templates/registry.ts
```

The current test receives an already-migrated invocation-owned real PostgreSQL database. It compares complete column metadata against Drizzle, reads global indexes, then queries constraints per table and some overlapping table/column projections. The old audit counted 18, the `d0cdfa6` review found 30, and current source at `671ef875` hardcodes 32. These are dated source observations, not a target to freeze after later migrations. Do not rewrite committed migrations to simplify this test.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop at bounded test-query consolidation. No migration regeneration/reordering/reset, production schema alteration, removed constraint tests, ORM upgrade, global fixture service or giant schema-audit framework.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P1 within the P0 performance workstream — secondary measured query/maintenance improvement, not assumed dominant runtime cost.
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome in one migration integration test: reduce redundant catalog queries and brittle count maintenance without weakening real migration/schema evidence. Two milestones, no migration rewrite, database reset, ORM change or generic schema-comparison framework.

### Engineering-quality gate

**A/B — Authority:** committed migration SQL/journal and the actual PostgreSQL catalogs are independent sources to compare. The Drizzle schema supplies expected schema shape, not proof of what PostgreSQL installed. Retain real catalog reads and behavioral constraint tests.

**C — State/isolation:** catalog data must represent the same tested migrated database. Do not reuse a schema snapshot from an earlier test process or another database. Preserve fixture-owned template rows and rejection scenarios without adding global destructive cleanup. Avoid new relation DDL/locking across concurrently running suites.

**D — Trust:** database identifiers and expected table sets come from trusted repository schema, not untrusted input. Build parameterized bounded catalog queries; no string-concatenated arbitrary SQL. Test failures show bounded names/definitions, not connection URLs or secrets.

**E — Facts:** verify the pinned Drizzle migrator/journal representation and PostgreSQL 18 catalog/identifier behavior before comparing migration identities or hashes. A journal entry count derived from the database itself is tautological. Current official docs are background; installed migrator implementation determines which migration fields are actually available.

**F — Constants:** preserve server-version range and PostgreSQL identifier byte-limit handling. Read supported identifier limit from PostgreSQL as today; do not replace it with guessed character truncation. Remove a brittle count literal only by deriving expectations from committed independent data, never by weakening the check to `>0`.

**G — Rule → proof:** schema shape → full actual catalog projection; constraint names/definitions → bounded actual catalog query mapped by relation; migration completeness → committed journal versus applied records; enforcement → existing negative insert/update tests. No product/public/UI contract changes.

### Mandatory preservation ledger

Retain at least all audited obligations, plus any newer assertions:

```text
server is PostgreSQL 18 (not merely any positive version)
all expected migrations are applied according to independent committed history
actual public columns/nullability exactly match exported Drizzle table definitions
all expected indexes, foreign keys, checks and unique constraints are installed
PostgreSQL truncates constraint identifiers by the actual byte limit correctly
development_source_backups table exists
checkpoint source_backup_id is NOT NULL and snapshot_id is nullable
removed source_sha columns remain absent where required
exact composite development_checkpoints_project_source_backup_fk definition remains
required current tables/indexes exist; forbidden legacy tables remain absent
App catalog key/version/source_ref/accounts_enabled values match current registry
Basic/Website/Game active versions and database/accounts flags match their current registry
retired Starter template and version rows remain absent; no legacy catalog restoration
removed workspace_bootstrap_claimed_at column remains absent
same-template activation succeeds; cross-template activation is rejected
```

The separate `deployments.integration.test.ts` attempts invalid cross-Project pointers/checkpoints and invalid rows. It must remain: catalog name inspection is not constraint enforcement. Do not delete it because the consolidated query can see the FK names.

### Proposed narrow query changes

1. Use the already-collected complete column projection for repeated existence/nullability/forbidden-column checks when it proves the same fact. Keep negative absence assertions explicit; do not infer absence merely because a model omits a field.
2. Read required constraint metadata for the bounded expected table set/public schema in one query, keyed by actual relation name. Preserve per-table checks and canonical PostgreSQL-truncated names. Do not collect unrelated unbounded schemas and truncate later.
3. Include the one required explicit composite FK definition in a bounded query or retain its dedicated query if that is clearer. Never replace exact `pg_get_constraintdef` proof with an ORM-generated string.
4. Derive expected migration count from the committed journal, validating its basic structure/entry uniqueness/order using the existing migrator format. Compare applied metadata identities/order/hashes only where the installed migrator exposes a reliable corresponding representation. At minimum, preserve a complete independently derived count plus actual schema evidence. Do not invent unavailable fields or require rewriting historical metadata.
5. Keep registry/cross-template behavioral assertions intact. Several related observations may be returned together if every former result remains independently asserted.

No requirement to minimize every SQL statement. Prefer clear bounded comparison to a giant opaque catalog query. Treat this as measured round-trip/maintenance cleanup, not a justification for a schema-testing framework.

## Behavior and acceptance

- [x] AC1: all schema/catalog/legacy-absence/registry/activation assertions retain independent real PostgreSQL evidence;
- [x] AC2: constraint observations are bounded and keyed by relation with correct identifier semantics;
- [x] AC3: migration count is derived from validated committed history rather than a brittle literal or database self-comparison;
- [x] AC4: special composite FK and real forbidden-row enforcement remain covered;
- [x] AC5: missing/incorrect schema or migration evidence still fails via targeted probes;
- [x] AC6: actual query reduction and timings are recorded, with focused/integration/fresh full gates green.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Malformed/duplicate/out-of-order committed journal → explicit diagnostic; no skip or guessed count. Missing applied migration or schema object → fail. Names collide under identifier truncation → preserve per-relation identity and exact expected naming, not set membership across all tables alone. Wrong same-Project/composite FK → exact definition/enforcement still catches it. Fixture cleanup/query failure → close connection, retain original cause; no migration reset/fallback.

## Implementation plan

### Milestone 1 — Inventory independent expectations and query costs

Run the current migration file unchanged. Count actual catalog queries and list every expected result. Read the committed journal and installed migrator to identify a truthful independent expected migration count. Map redundant projections to the existing complete catalog observations; flag special definitions/behavior that cannot be replaced.

**Validate:** each removed query has a retained actual observation carrying the same proof, not a comparison of two values from the same ORM model. Confirm fixture database and expected relation set are bounded.

### Milestone 2 — Consolidate and verify failure detection

Implement the narrow query changes and independently derived count. Preserve sorting and deterministic diagnostics for missing/misnamed constraints/columns. Keep current behavioral catalog updates and negative rejection assertions. Use disposable fixture/probe input to demonstrate missing migration metadata, a removed expected constraint/column or incorrect FK definition still fails the appropriate check; never mutate shared development data for this proof.

Run the file alone, alongside constraint-enforcement tests, and within the full integration lane. Count query reduction and compare timings against Task 324. A faster catalog read must not accidentally hide changes caused by later fixture writes or reuse stale cross-database results.

## Removal and documentation

### Documentation impact

Record old query → retained observation mapping, independent journal semantics, query counts and measured effect here. Product migration rules, schema history and completed migration tasks remain unchanged.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/migrations.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/migrations.integration.test.ts tests/integration/deployments.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

Use the verified fresh command after Task 332; no provider/cloud proof is needed for unchanged product migrations. Do not rerun database generation/migration mutation against persistent local/development targets.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`335-postgres-migration-proof-query-consolidation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response.

### Task-specific evidence and stopping boundary

**Completed local candidate — 2026-10-16.** Started from clean `main` at
`e5db19de` tracking `origin/main` (`git@github.com:vibeeasy/platform.git`);
no staged, unstaged or untracked work, prior 335 commit or owned test process.
334 and 324 are complete. The historical 497 assignment in the runner message
had no surviving Git change and did not change this task's admission. 513's
human hold and all later hosted acceptance remain untouched. Only this test,
this task record and the queue files changed. No product schema, migration,
registry, API, configuration, or active domain documentation contract changed;
the test-specific mapping and measurement belong here.

**AC1–AC4 preservation map.** The existing full `information_schema.columns`
comparison still checks every public column and nullability against exported
Drizzle tables. Its *actual catalog rows* now also provide explicit negative
checks for `deployments.worker_name`,
`development_db_snapshots.source_sha`,
`projects.workspace_bootstrap_claimed_at` and checkpoint `source_sha`, plus
positive `development_source_backups` existence and checkpoint
`source_backup_id` NOT NULL / `snapshot_id` nullable. These replace five
overlapping standalone column/table queries; the whole-projection assertion
still detects unexpected columns. The explicit `to_regclass` batch retains
required workspaces/Projects/deployments/beta/rate-limit/activity-index and
forbidden legacy-table checks. The public `pg_indexes` read retains every
expected Drizzle index assertion. One parameterized query restricted to the
22 expected public relations replaces 22 per-table `pg_constraint` reads
and the global-name composite-FK definition read. A relation-keyed map retains
every expected FK/check/unique name, the server-reported identifier byte limit,
and the exact `development_checkpoints_project_source_backup_fk` definition.
The App, Basic, Website and Game catalog assertions, retired Starter key and
version absence, same-template activation and cross-template rejection are
unchanged. `deployments.integration.test.ts` still tests invalid cross-Project
writes; catalog inspection does not replace its enforcement proof. All reads
come from the same invocation-owned migrated PostgreSQL 18 fixture, with
connection closure still in `finally` and no shared DB mutation.

The committed `meta/_journal.json` is independently validated for version 7,
PostgreSQL dialect, nonempty entries, sequential indices/tags, unique tags,
strictly increasing safe timestamps and boolean breakpoints. Expected count,
timestamp order and SHA-256 of each committed SQL file are compared with *all*
rows in `drizzle.__drizzle_migrations`; no count comes from that table itself.
Installed `drizzle-orm@0.45.3` `migrator.js` reads these journal entries and
SQL files, while its `pg-core/dialect.js` inserts `hash` and `created_at`
for applied migrations and uses the latest timestamp for admission. The
identifier limit is read with `SHOW max_identifier_length`; PostgreSQL 18's
[identifier documentation](https://www.postgresql.org/docs/18/sql-syntax-lexical.html)
specifies a byte limit, and its
[constraint catalog](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
keys table constraints by `conrelid`. No migration SQL or journal was edited.

**AC5 failure detection.** Disposable in-memory probes against fresh owned
containers were removed after each run. Dropping one applied result row failed
the independent expected count (31 observed, 32 committed). Deleting the
checkpoint composite FK from its relation map failed its named FK assertion;
substituting a wrong but same-named definition passed the name check and failed
the exact definition check. Duplicating journal entry zero at index one failed
with `Invalid committed PostgreSQL migration journal entry 1`. The unchanged
complete column projection checks missing/incorrect columns, and the separate
deployment test exercises forbidden writes. No persistent database or committed
migration was altered for probes.

**AC6 measured local result.** Temporary `db.execute` wrappers in copies of
the unchanged baseline and consolidated case observed **45 → 18** SQL calls
with 22 exported schema tables, a reduction of 27. Those probe files were
removed. The unchanged one-case focused baseline passed in 6.37 s wall
(Vitest 5.60 s; case 152 ms); the consolidated one-case run passed in 5.89 s
(Vitest 5.12 s; case 139 ms). These are one sample each, not a stable speedup
claim; Task 324 recorded no comparable migration-only timing. The separate
45-file integration lane passed 521/521 in 83.18 s Vitest / 83.98 s wall.
The force-fresh root gate passed **32/32 tasks, zero cached** in 8m9.063s
(489.34 s wall); its Platform integration lane passed 45 files/521 cases.
The 324 full baseline was 501.16 s on an earlier candidate, so its full-gate
time is context, not an isolated effect of these query changes.

**Design review.** The changed entry point is the checked TypeScript Vitest
case in `apps/platform/tests/integration/migrations.integration.test.ts`;
Platform typecheck and fresh Vitest execution cover it. The fixture setup
alone owns PostgreSQL migration and cleanup; this test reads the resulting
catalog and exercises the existing activation policy. Committed journal/SQL
and exported schema are the bounded trusted expectations; actual PostgreSQL
rows remain independent evidence. The single relation-keyed catalog read
removes repeated calls and a global-name definition lookup without introducing
a second schema owner, runtime manager, generic comparator or new production
path. Explicit journal validation prevents malformed history from becoming a
success-shaped count. Existing negative catalog and cross-Project write
assertions retain the failure boundary. No product retry, authorization,
resource or cleanup policy changed.

**Verification and cleanup.** Focused migration 1/1 and paired migration plus
deployment 2/2 passed; Platform typecheck, `corepack pnpm check:architecture`
(315 source files), `corepack pnpm --filter @vibeeasy/platform
test:integration`, and `corepack pnpm check --force --summarize` passed on
the final executable candidate. The first edited focused run failed because
the new journal URL climbed one directory too far; the path was corrected.
One probe launch hit a rootless Docker port bind collision before test
discovery; inspection found the port free and Testcontainers removed its
created container, then the probe ran and failed for the intended assertion.
No timeout or retry policy changed. The temporary probe file and edits were
removed; no owned process or temporary repository artifact remains. Local
PostgreSQL proof is complete; no cloud/host/CI/deployment proof was run or
required by this local-validation task. **Open questions: none.**
