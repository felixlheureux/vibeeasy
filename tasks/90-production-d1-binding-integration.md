# Task 90 — Production D1 Binding Integration

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose the Task-88 production D1 as the canonical `DB` binding to deployment publishing after Task-89 migrations succeed.

```text
- deployment internal binding descriptor + provider publisher integration seam
- <=2 milestones
- one binding/integration failure model
- no full deployment orchestration/activation redesign
```

## Goal

Make production publishing consume one provider-neutral internal binding descriptor for the app's migrated D1 resource and attach it as `DB` without exposing provider IDs publicly.

## Why now / dependency

Depends on Tasks 88–89. Task-32 deployment children then consume this completed production resource capability.

## Required context

Read:

```text
tasks/31-production-d1-and-migrations.md
tasks/88-production-d1-resource-provisioning.md
tasks/89-exact-source-d1-migrations.md
current DeploymentBuilder/ProductionPublisher ports
docs/app-standard.md
```

## Current implementation / starting map

Inspect the current internal deployment artifact/publisher boundary. Keep Cloudflare binding payload types inside provider adapter code.

## Locked decisions / invariants

```text
- canonical production binding name is exactly `DB`;
- normal agent/user contracts never contain D1 provider identity;
- production publisher receives an internal provider-neutral binding descriptor;
- development local D1 and production D1 share app API contract but never storage/data lifecycle;
- publishing cannot proceed as successful if required migration step failed;
- no `DATABASE_URL`/`VIBEEASY_DB` competing contract is introduced.
```

## Scope

### Expected to change

```text
internal deployment artifact/binding types
D1 provider adapter binding descriptor
ProductionPublisher adapter seam/tests
real disposable bind/query fixture where current publisher path supports it
```

### Do not change in this task

```text
deployment Workflow/orchestration
source transition
health/activation/cancellation
Task-87 development data
```

# Implementation playbook

## Milestone 1 — provider-neutral `DB` binding descriptor

Expose exactly the information deployment publishing needs from the Task-88 resource after Task-89 migration success, without leaking Cloudflare payload types into services.

**Gate:** type/architecture tests prove provider types remain adapter-local.

## Milestone 2 — publisher integration/real fixture

Attach the descriptor as `DB` in a disposable production Worker/publisher fixture and query persisted D1 data through the Worker where feasible.

# Failure / recovery cases to implement

```text
missing production DB resource
migration not completed
binding descriptor/provider payload mismatch
publisher rejects binding
```

# Tests

```text
canonical DB binding name
provider type isolation
no public provider ID leakage
publisher receives binding only after resource/migration success
real disposable bind/query fixture when configured
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real bind/query fixture
```

# Documentation impact

Update app-standard/architecture docs for final production `DB` binding semantics.

# Acceptance criteria

- [ ] production publisher can consume one internal D1 binding descriptor;
- [ ] binding name is `DB`;
- [ ] provider payload types/IDs remain internal;
- [ ] development snapshot data is not imported;
- [ ] real provider bind/query evidence passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Task 31's production D1 capability is complete and ready for deployment orchestration.

# Non-goals

```text
- No deployment Workflow.
- No health/activation/cancellation.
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
