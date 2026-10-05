# Task 88 — Production D1 Resource Provisioning

**Priority:** P0
**Parent:** [31 — Production D1 Provisioning and Migration Safety](31-production-d1-and-migrations.md)
**Depends on:** [87 — Development DB Restore and Cloud Acceptance](87-development-db-restore-and-cloud-acceptance.md)
**Successor:** [89 — Exact-Checkpoint Production D1 Migrations](89-exact-source-d1-migrations.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: exactly one owned production D1 resource per Project
[x] one provider-create/reconciliation failure model
[x] PostgreSQL resource claim + narrow Cloudflare D1 control-plane adapter
[x] no migration execution
[x] no Worker publishing
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
production deployment Workflow
→ ProductionDatabaseService.ensure(projectId)
→ PostgreSQL Project D1 claim
→ Cloudflare D1 control-plane adapter
→ exact provider UUID persisted after reconciliation
~~~

Development checkpoint/preview code cannot obtain this capability.

## B. Known-good repository pattern

Reuse current provider-port/application-service boundaries, typed Cloudflare configuration, PostgreSQL uniqueness/compare-and-set patterns, safe provider errors, and Task-104-compatible ownership evidence.

## C. State, race, and retry model

Current Cloudflare create API returns the database UUID; it does not currently document a caller-supplied UUID field. Therefore:

~~~text
first ensure
→ transaction creates/loads durable claim with deterministic exact provider name
→ commit
→ list?name=<claimed-name>
   zero → POST create claimed name
   one compatible result → record exact UUID
   multiple/mismatch → ownership conflict

POST success response lost
→ list exact claimed name
→ converge to one provider UUID or remain explicit conflict/unknown

provider UUID recorded
→ later ensure uses GET exact UUID and validates expected name/config
~~~

Never generate a different name on retry. Never adopt a merely similar name.

## D. Trust and data-boundary model

Project internal ID, D1 deterministic name, provider UUID/account and API responses are internal. Public Project/deployment resources expose none of them. Only platform control-plane code holds D1 Write credentials.

## E. External guarantees vs observations

Re-check the current D1 create/list/get API. At authoring, create accepts name plus jurisdiction/location/read-replication and returns UUID; list accepts a name filter. Do not revive the stale caller-supplied-UUID assumption from the previous task text.

## F. Configuration and constant ownership

Account/token/provider coordinates use existing Cloudflare configuration owners. Product defaults such as jurisdiction/read replication are explicit code/policy decisions, not caller fields. Do not create per-request env knobs.

## G. Applicable contract/developer rules

~~~text
resource ownership → PostgreSQL production-D1 record
provider control → narrow Cloudflare D1 adapter
retry truth → exact claim name before UUID, exact UUID after persistence
public boundary → provider-neutral
testing → PostgreSQL concurrency + real disposable D1 fixture
~~~

## Goal

Ensure one persistent production D1 resource per Project with safe convergence when Cloudflare create succeeds but its response/local persistence is lost.

## Why now / dependency

Development already proves local D1 + checkpoint snapshots without real Project D1. Production releases need one durable database before migrations/bindings can exist.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
tasks/31-production-d1-and-migrations.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/104-maintenance-resource-ownership-foundation.md
packages/db/src/schema/**
current Cloudflare config/provider adapters
~~~

## Current implementation / starting map

No production-D1 resource table/service exists. Development D1 snapshots are a separate R2/PostgreSQL subsystem and must remain separate.

## Locked decisions / invariants

~~~text
- one production D1 per Project
- create only when a production Workflow needs it
- deterministic provider name contains stable internal Project identity and environment namespace
- durable claim exists before provider create
- provider call outside transaction
- exact-name reconciliation is permitted only for this already-durable creation claim in the designated account
- zero result may retry same create; one compatible result converges; multiple/mismatch fail closed
- after provider UUID is stored, exact UUID is authoritative
- ordinary provider listing/name is never sufficient destructive purge proof
- development paths cannot call production D1 ensure
- no public provider ID/name leakage
~~~

## Implementation decisions still open

~~~text
- exact production_database table name/fields and lifecycle enum
- exact deterministic name encoding/length
- beta jurisdiction/location/read-replication default
- Cloudflare SDK versus narrow fetch adapter consistent with current repo dependencies
~~~

## Scope

### Expected to change

~~~text
production D1 schema/migration
ProductionDatabaseService/port
Cloudflare D1 control-plane adapter
provider/config composition
concurrency/reconciliation tests
real disposable D1 fixture
~~~

### May change if required

~~~text
Task-104 ownership inventory types
docs/architecture.md
docs/configuration.md
~~~

### Do not change in this task

~~~text
migration execution
WfP binding/publishing
development snapshots
permanent purge implementation
public D1 IDs
~~~

## External research questions

1. Are D1 names unique in the designated account, and what exact result is returned for duplicate-name create?
2. Does `list?name=` behave as exact match or search; what additional exact equality check is required?
3. What provider errors distinguish definitive create rejection from ambiguous transport failure?
4. Which jurisdiction/location/read-replication fields must be persisted/validated?
5. What current D1 API/SDK permissions are minimal for create/list/get?

# Engineering proof obligations

~~~text
concurrent ensure → one durable claim/name
claim committed before create
create success + DB persistence failure → exact-name reconciliation
create response loss → no new name/resource
multiple exact-name/mismatched result → conflict, never adoption
ready UUID + later name/config mismatch → integrity failure
development ensure/checkpoint → zero production D1 calls
public maps/logs → no provider UUID/account/token
~~~

# Implementation playbook

## Milestone 1 — durable deterministic resource claim

Add the one-per-Project production D1 record and transactionally claim its deterministic provider name before external work.

## Milestone 2 — convergent provider ensure

Implement list/create/get reconciliation, then persist exact provider UUID. Once UUID exists, never fall back to a different list result.

## Milestone 3 — real provider contract fixture

Create/reconcile/query/delete only one fixture-owned D1 in a designated non-production account. Capture exact duplicate-name/list semantics before finalizing algorithm.

# Cross-cutting implementation rules

~~~text
- no caller-selected provider identity
- no random name on retry
- no DB transaction across Cloudflare calls
- no broad list/adopt
- no development capability leak
- no public provider metadata
~~~

# Failure / recovery cases to implement

~~~text
concurrent first ensure
create validation/auth failure
create timeout/response loss
create success/local write failure
list returns zero/one/multiple
persisted provider UUID later missing
persisted UUID identity/config mismatch
~~~

# Tests

Real PostgreSQL for claims/concurrency and a real disposable D1 fixture for create/list/get ambiguity semantics. Mocks may cover provider error normalization only.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document production D1 creation timing, one-per-Project ownership, current name→UUID reconciliation boundary, and independence from development snapshots.

# Acceptance criteria

- [ ] one Project has one durable production-D1 claim;
- [ ] claim/name exists before provider create;
- [ ] current API assumptions are verified against a real fixture;
- [ ] create-response/local-write loss converges without duplicate D1;
- [ ] exact UUID becomes authoritative once persisted;
- [ ] development cannot provision production D1;
- [ ] provider identity remains internal;
- [ ] focused/full gates pass.

# Stop condition

Stop when one production database can be safely ensured/reconciled. Do not execute migrations or publish Workers.

# Non-goals

~~~text
- No migrations
- No production data copy
- No WfP publishing
- No purge
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- resource claim/concurrency:
- create reconciliation:
- config/ownership boundary:
Research:
Real D1 fixture:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
