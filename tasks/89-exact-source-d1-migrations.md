# Task 89 — Exact-Source D1 Migrations

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: apply ordered production D1 migrations from the exact production source revision with safe replay/failure semantics.

```text
- deployment source artifact + D1 migration executor/ledger
- <=3 milestones
- one migration replay/failure model
- no Worker publishing/activation
```

## Goal

Make deployment produce a trusted `migrations/` bundle from the exact source SHA and apply only pending migrations to the Task-88 production D1 before code activation.

## Why now / dependency

Depends on Task 88 and the deployment exact-source preparation seam. Task 90 integrates the migrated DB binding into production publishing.

## Required context

Read:

```text
tasks/31-production-d1-and-migrations.md
tasks/88-production-d1-resource-provisioning.md
docs/app-standard.md
docs/external-dependency-research.md
current DeploymentBuilder/source preparation ports
pinned Wrangler/D1 migration tooling
```

## Current implementation / starting map

Inspect the existing exact-SHA build/source path and canonical starter migration layout. Never read migrations from the mutable live development Sandbox.

## Locked decisions / invariants

```text
- migration bundle comes from the same exact source SHA being deployed;
- canonical path is `migrations/` per app standard;
- no arbitrary repository scripts are executed as migrations;
- ordering is deterministic;
- already-applied migrations replay safely/skipped appropriately;
- failed migration blocks later production activation;
- production source rollback does not imply DB rollback;
- Task-87 development snapshot rows are never imported;
- migration/provider output is bounded/redacted.
```

## Implementation decisions still open

```text
- exact supported D1 migration/ledger mechanism in pinned toolchain;
- exact migration identity/checksum rule available from provider/tooling;
- exact artifact shape connecting builder/source prep to migration executor.
```

## Scope

### Expected to change

```text
internal deployment artifact/source bundle type
D1 migration executor/provider adapter
focused exact-source/replay/failure tests
starter fixture migrations if needed
```

### Do not change in this task

```text
D1 provisioning identity
Workers-for-Platforms publisher
production activation/cancellation
Task-87 development snapshot restore
```

## External research questions

Verify current D1 migration tooling/API semantics for ordering, ledger state, replay, modified-applied migration detection, and failure behavior.

# Implementation playbook

## Milestone 1 — trusted exact-source migration bundle

Extract/validate `migrations/` from the exact deployment source artifact/SHA with path/size bounds and deterministic ordering.

**Gate:** tests prove mutable workspace/main changes after resolution cannot alter the bundle.

## Milestone 2 — ordered replay-safe D1 migration execution

Apply pending migrations to Task-88 resource using supported ledger/tooling. Surface safe stage-specific failure without provider body leakage.

**Gate:** apply + re-run fixture is idempotent and failed migration does not report success.

## Milestone 3 — real provider migration fixture

Create disposable D1, apply starter migration, replay safely, query resulting schema/data, then clean fixture.

# Failure / recovery cases to implement

```text
missing/invalid migration bundle
migration ordering conflict
already-applied migration
modified/reused applied migration when detectable
migration fails midway
provider timeout/unknown result requiring inspect-first reconciliation
```

# Tests

```text
exact-SHA bundle
ordered migration apply
safe replay
failed migration blocks completion
no development snapshot import
bounded/redacted errors
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
# configured real D1 migration fixture
```

# Documentation impact

Update app-standard/architecture docs for exact-source production migration semantics.

# Acceptance criteria

- [ ] migrations come from exact deployed source revision;
- [ ] ordering/replay semantics are deterministic;
- [ ] migration failure blocks subsequent activation path;
- [ ] development snapshot data is not imported;
- [ ] errors remain bounded/provider-neutral;
- [ ] real provider migration fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when exact-source migrations are independently proven; do not publish/activate production code.

# Non-goals

```text
- No automatic DB rollback.
- No Worker publishing.
- No dev→prod data copy.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
