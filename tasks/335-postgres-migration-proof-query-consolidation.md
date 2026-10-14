# Task 335 — Consolidate PostgreSQL Migration-Proof Queries

**Status:** Queued
**Priority:** P1 within the P0 performance workstream — secondary measured query/maintenance improvement, not assumed dominant runtime cost.
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Depends on:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Successor:** [336](336-measured-validation-concurrency-policy.md)

## Task-size gate

One outcome in one migration integration test: reduce redundant catalog queries and brittle count maintenance without weakening real migration/schema evidence. Two milestones, no migration rewrite, database reset, ORM change or generic schema-comparison framework.

## Goal and exact starting map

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

The current test receives an already-migrated invocation-owned real PostgreSQL database. It compares complete column metadata against Drizzle, reads global indexes, then queries constraints per table and some overlapping table/column projections. The old audit counted 18; current source at `d0cdfa6` hardcodes 30. Both are source observations, not a target to freeze after later migrations. Do not rewrite committed migrations to simplify this test.

## Engineering-quality gate

**A/B — Authority:** committed migration SQL/journal and the actual PostgreSQL catalogs are independent sources to compare. The Drizzle schema supplies expected schema shape, not proof of what PostgreSQL installed. Retain real catalog reads and behavioral constraint tests.

**C — State/isolation:** catalog data must represent the same tested migrated database. Do not reuse a schema snapshot from an earlier test process or another database. Preserve fixture-owned template rows and rejection scenarios without adding global destructive cleanup. Avoid new relation DDL/locking across concurrently running suites.

**D — Trust:** database identifiers and expected table sets come from trusted repository schema, not untrusted input. Build parameterized bounded catalog queries; no string-concatenated arbitrary SQL. Test failures show bounded names/definitions, not connection URLs or secrets.

**E — Facts:** verify the pinned Drizzle migrator/journal representation and PostgreSQL 18 catalog/identifier behavior before comparing migration identities or hashes. A journal entry count derived from the database itself is tautological. Current official docs are background; installed migrator implementation determines which migration fields are actually available.

**F — Constants:** preserve server-version range and PostgreSQL identifier byte-limit handling. Read supported identifier limit from PostgreSQL as today; do not replace it with guessed character truncation. Remove a brittle count literal only by deriving expectations from committed independent data, never by weakening the check to `>0`.

**G — Rule → proof:** schema shape → full actual catalog projection; constraint names/definitions → bounded actual catalog query mapped by relation; migration completeness → committed journal versus applied records; enforcement → existing negative insert/update tests. No product/public/UI contract changes.

## Mandatory preservation ledger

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

## Proposed narrow query changes

1. Use the already-collected complete column projection for repeated existence/nullability/forbidden-column checks when it proves the same fact. Keep negative absence assertions explicit; do not infer absence merely because a model omits a field.
2. Read required constraint metadata for the bounded expected table set/public schema in one query, keyed by actual relation name. Preserve per-table checks and canonical PostgreSQL-truncated names. Do not collect unrelated unbounded schemas and truncate later.
3. Include the one required explicit composite FK definition in a bounded query or retain its dedicated query if that is clearer. Never replace exact `pg_get_constraintdef` proof with an ORM-generated string.
4. Derive expected migration count from the committed journal, validating its basic structure/entry uniqueness/order using the existing migrator format. Compare applied metadata identities/order/hashes only where the installed migrator exposes a reliable corresponding representation. At minimum, preserve a complete independently derived count plus actual schema evidence. Do not invent unavailable fields or require rewriting historical metadata.
5. Keep registry/cross-template behavioral assertions intact. Several related observations may be returned together if every former result remains independently asserted.

No requirement to minimize every SQL statement. Prefer clear bounded comparison to a giant opaque catalog query. Treat this as measured round-trip/maintenance cleanup, not a justification for a schema-testing framework.

## Implementation playbook

### Milestone 1 — Inventory independent expectations and query costs

Run the current migration file unchanged. Count actual catalog queries and list every expected result. Read the committed journal and installed migrator to identify a truthful independent expected migration count. Map redundant projections to the existing complete catalog observations; flag special definitions/behavior that cannot be replaced.

**Validate:** each removed query has a retained actual observation carrying the same proof, not a comparison of two values from the same ORM model. Confirm fixture database and expected relation set are bounded.

### Milestone 2 — Consolidate and verify failure detection

Implement the narrow query changes and independently derived count. Preserve sorting and deterministic diagnostics for missing/misnamed constraints/columns. Keep current behavioral catalog updates and negative rejection assertions. Use disposable fixture/probe input to demonstrate missing migration metadata, a removed expected constraint/column or incorrect FK definition still fails the appropriate check; never mutate shared development data for this proof.

Run the file alone, alongside constraint-enforcement tests, and within the full integration lane. Count query reduction and compare timings against Task 324. A faster catalog read must not accidentally hide changes caused by later fixture writes or reuse stale cross-database results.

## Failure/recovery cases

Malformed/duplicate/out-of-order committed journal → explicit diagnostic; no skip or guessed count. Missing applied migration or schema object → fail. Names collide under identifier truncation → preserve per-relation identity and exact expected naming, not set membership across all tables alone. Wrong same-Project/composite FK → exact definition/enforcement still catches it. Fixture cleanup/query failure → close connection, retain original cause; no migration reset/fallback.

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/migrations.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/migrations.integration.test.ts tests/integration/deployments.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

Use the verified fresh command after Task 332; no provider/cloud proof is needed for unchanged product migrations. Do not rerun database generation/migration mutation against persistent local/development targets.

## Documentation impact

Record old query → retained observation mapping, independent journal semantics, query counts and measured effect here. Product migration rules, schema history and completed migration tasks remain unchanged.

## Acceptance criteria

- [ ] all schema/catalog/legacy-absence/registry/activation assertions retain independent real PostgreSQL evidence;
- [ ] constraint observations are bounded and keyed by relation with correct identifier semantics;
- [ ] migration count is derived from validated committed history rather than a brittle literal or database self-comparison;
- [ ] special composite FK and real forbidden-row enforcement remain covered;
- [ ] missing/incorrect schema or migration evidence still fails via targeted probes;
- [ ] actual query reduction and timings are recorded, with focused/integration/fresh full gates green.

## Stop condition / non-goals

Stop at bounded test-query consolidation. No migration regeneration/reordering/reset, production schema alteration, removed constraint tests, ORM upgrade, global fixture service or giant schema-audit framework.

## Completion report

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
