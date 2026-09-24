# Task 88 — Production D1 Resource Provisioning

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: durably ensure exactly one production D1 resource per app with safe retry/reconciliation semantics.

```text
- PostgreSQL production-resource representation + narrow D1 provider port
- <=3 milestones
- one provider-create unknown-outcome model
- no migration execution/publisher binding yet
```

## Goal

Make production deployment able to ensure one real Cloudflare D1 database per app without creating it during development and without leaking provider identity publicly.

## Why now / dependency

Depends on Task 87 proving development uses zero real D1. Tasks 89–90 add exact-source migrations and deployment binding.

## Required context

Read:

```text
tasks/31-production-d1-and-migrations.md
tasks/87-development-db-restore-and-cloud-acceptance.md
docs/code-architecture.md
docs/external-dependency-research.md
current deployment provider ports
packages/db schema/migrations
```

## Current implementation / starting map

Inspect existing deployment-owned provider-port patterns and any provider-resource schema from current code. Avoid a generic cloud-resource framework.

## Locked decisions / invariants

```text
- first real app D1 is a production deployment resource;
- exactly one standard production D1 per app is enforced durably;
- provider calls happen outside DB transactions;
- intent/claim is durable before provider side effect;
- retries/unknown create outcomes reconcile to the same owned resource;
- deterministic VibeEasy naming/tags are used when supported for reconciliation;
- never adopt/delete a similarly named provider DB without proven ownership;
- provider D1 ID/name is not an ordinary public field;
- development/checkpoint operations never call this provider port.
```

## Implementation decisions still open

```text
- focused app-database table vs reuse of an existing explicit resource representation;
- exact deterministic provider name/tag shape;
- exact provider lookup/reconciliation API in pinned Cloudflare surface.
```

## Scope

### Expected to change

```text
DB schema/migrations for production D1 identity/state
narrow deployment-owned D1 provider port + Cloudflare adapter
focused provisioning/reconciliation tests
```

### Do not change in this task

```text
migration bundle/execution
production Worker publishing
Task-87 development snapshots
maintenance deletion policy
```

## External research questions

Verify current Cloudflare D1 create/list/get/delete identifiers, naming constraints, request failure semantics, and metadata/tagging capabilities needed for safe reconciliation.

# Implementation playbook

## Milestone 1 — durable one-per-app resource representation

Add explicit production D1 state/identity with DB uniqueness and internal-only provider fields.

**Gate:** DB tests prove one resource row/intent per app.

## Milestone 2 — idempotent provider ensure

Claim intent, call Cloudflare outside transaction, persist result, and safely resume provider-created/local-persistence-failed or timeout/unknown outcomes.

**Gate:** repeated/concurrent ensure does not create competing durable/provider identities.

## Milestone 3 — provider contract fixture

Against the designated development account, create/ensure one disposable D1 resource and verify retry/reconciliation identity, then clean the fixture safely.

# Failure / recovery cases to implement

```text
provider create succeeds, DB update fails
provider timeout after possible create
concurrent ensure
provider lookup returns ambiguous/unowned resource
inaccessible app attempts resource access
```

# Tests

```text
one durable resource per app
concurrent/retry convergence
provider success/local failure recovery
development paths do not provision real D1
provider identity absent from public contracts
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real D1 provisioning fixture
```

# Documentation impact

Update architecture/platform-infrastructure docs for production D1 ownership only.

# Acceptance criteria

- [ ] one durable production D1 identity is enforced per app;
- [ ] provider create/retry/unknown outcomes reconcile safely;
- [ ] development paths create no real D1;
- [ ] provider identity remains private;
- [ ] no generic cloud-resource framework is introduced;
- [ ] real provider fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when production D1 identity/provisioning is convergent; do not implement migrations or Worker bindings.

# Non-goals

```text
- No migration execution.
- No Workers-for-Platforms binding.
- No production data browser/UI.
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
