# Task 88 — Production D1 Resource Provisioning

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: durably ensure exactly one owned production D1 resource per Project with provider-create unknown-outcome reconciliation.

```text
- PostgreSQL production-resource intent + narrow D1 control-plane adapter
- <=3 milestones
- one provider-create/concurrency reconciliation model
- no migration execution/publisher binding yet
```

## Goal

Make production deployment able to ensure one real Cloudflare D1 database per Project only when production needs it, with a durable provider identity claimed before creation, safe retry after ambiguous provider outcomes, and no public provider-ID leakage.

## Why now / dependency

Depends on Task 87 proving development uses zero real Project-owned D1. Tasks 89–90 add exact-source migrations and production Worker binding.

## Required context

Read:

```text
tasks/31-production-d1-and-migrations.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/TEMPLATE.md engineering-quality gate
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
current deployment provider-port/composition patterns
packages/db schema/migrations
Task-43 typed Cloudflare control-plane configuration
```

## Current upstream research — revalidate before implementation

Current Cloudflare D1 control-plane API supports:

```text
POST /accounts/{account_id}/d1/database
  body includes name and optional uuid, jurisdiction/location/read-replication fields;
GET /accounts/{account_id}/d1/database/{database_id};
GET /accounts/{account_id}/d1/database?name=...;
DELETE /accounts/{account_id}/d1/database/{database_id};
Create requires D1 Write; Get/List can use D1 Read/Write.
```

Important current fact:

```text
The official create schema documents an optional client-supplied `uuid`.
If the designated account/provider contract proves Cloudflare honors this UUID for creation,
VibeEasy can persist the expected provider UUID before the create side effect and reconcile
ambiguous outcomes by exact GET-by-ID rather than unsafe name adoption.
```

Authoritative sources:

```text
https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/
https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/get/
https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/
current Cloudflare TypeScript API types if a client package is used
```

## Locked decisions / invariants

```text
- first real Project-owned D1 is created only for production deployment, never Project creation/preview/checkpoint;
- PostgreSQL enforces at most one standard production-D1 intent/resource per Project;
- durable intent exists before provider create;
- provider calls happen outside PostgreSQL transactions;
- prefer a persisted expected provider UUID supplied to D1 create **if current provider fixture confirms the documented UUID mechanism works**;
- when expected provider UUID is supported, unknown create outcome is reconciled by exact GET(expected_uuid) and validation of expected name/ownership fields;
- deterministic provider name still includes full internal Project identity for operations/debugging but name alone is not sufficient ownership proof when exact expected UUID is available;
- if current provider does not honor client-supplied UUID, stop and document/research an equally strong ownership/reconciliation mechanism before falling back to name-only adoption;
- never adopt/delete an arbitrary same-name D1 that cannot be tied to VibeEasy's durable Project creation intent;
- repeated/concurrent ensure converges to one local/provider identity;
- provider UUID/name remain internal trusted state and never ordinary REST/MCP fields;
- create response/provider error bodies are normalized/redacted before application service sees public-safe results;
- development paths cannot acquire this provider capability accidentally;
- deletion remains Task 107 maintenance/purge responsibility and requires Project/resource ownership proof.
```

## Implementation decisions still open

```text
- focused production-D1 metadata table vs extending an existing explicit provider-resource table;
- exact deterministic D1 name format and jurisdiction/location/read-replication beta defaults;
- exact narrow Cloudflare adapter implementation (fetch/current official SDK), consistent with existing config/error patterns;
- state names such as claimed/creating/ready/error/reconciling.
```

## Scope

### Expected to change

```text
DB schema/migrations for one production D1 intent/resource per Project
narrow deployment-owned ProductionDatabase/D1 provider port
Cloudflare D1 control-plane adapter/composition
focused PostgreSQL concurrency/reconciliation tests
explicit real-provider D1 contract fixture
```

### Do not change in this task

```text
migration bundle/execution
Workers-for-Platforms publishing/binding
Task-87 development snapshots
maintenance deletion implementation
public API fields containing D1 IDs
```

## External research questions

Before coding answer with current provider evidence:

```text
1. Does the designated Cloudflare account accept a VibeEasy-generated UUID in D1 Create and return/use that exact UUID?
2. What response/error occurs when creating again with the same UUID/name, and what exact GET result proves the first create committed?
3. What D1 name/UUID validation constraints apply?
4. Which create fields (jurisdiction/location/read replication) are immutable or operationally important enough to persist/validate during reconciliation?
5. What provider errors are definitive validation/auth failures versus retryable/ambiguous transport failures?
```

**Stop rule:** do not implement name-only adoption as a shortcut if exact UUID ownership is documented but unverified; provider fixture must decide the mechanism first.

## Engineering proof obligations

Prove:

```text
- two concurrent ensure calls for one Project create one durable intent and cannot choose competing expected provider IDs;
- expected provider identity is persisted before POST create;
- D1 Create runs after local claim and outside DB transaction;
- create success + local ready update failure → retry GETs exact expected provider ID and converges;
- create request timeout/disconnect → exact GET reconciliation distinguishes committed vs absent before any retry;
- exact provider ID exists but name/ownership/config does not match expectation → hard ownership conflict, never adopt/delete;
- provider definitively reports absent after ambiguous create → retry create uses the same expected identity/intent;
- one provider result is persisted as ready with uniqueness enforced;
- no public mapper/error/telemetry exposes provider UUID or account ID;
- development create/ensure/checkpoint paths cannot call the ProductionDatabase provider port.
```

# Implementation playbook

## Milestone 1 — durable expected provider identity/claim

### Deliverable

One Project has one production-D1 intent row containing the expected immutable provider identity/name and explicit lifecycle state.

### Implementation direction

Create/resolve the row under a PostgreSQL uniqueness/serialization invariant. Generate the expected provider UUID once when the intent is first claimed if the provider contract is confirmed. A retry must reuse it; never generate a new UUID after an ambiguous provider call.

### Validate before continuing

Concurrent Testcontainers tests produce one intent/expected provider identity per Project.

**Gate:** do not call D1 create until local identity is stable.

## Milestone 2 — idempotent provider ensure/reconciliation

### Deliverable

Narrow adapter ensures the expected D1 exists and validates its identity/config without public/provider leakage.

### Implementation direction

Algorithm when client-supplied UUID is supported:

```text
load durable Project D1 intent
→ GET expected UUID
   → exists + expected identity: persist/reuse ready
   → exists + mismatch: ownership conflict
   → absent: POST create with exact expected UUID/name
      → success: GET/validate exact UUID then persist ready
      → ambiguous failure: GET exact UUID before deciding retry/fail
      → definitive error: map canonical provider error
```

Never hold DB transaction across GET/POST.

### Validate before continuing

Failure-injection tests cover provider success/local DB failure, response-loss/timeout, concurrent ensure, mismatch conflict, and definitive failure.

## Milestone 3 — real provider identity contract

### Deliverable

A destructive-test-safe D1 fixture proves the exact create-ID/reconciliation mechanism in the designated non-production account and cleans only the fixture-owned UUID.

### Validate before continuing

Create with expected UUID, retry/reconcile same UUID, GET exact resource, then delete exact owned fixture. If Cloudflare does not support the documented expected UUID behavior, stop/update task mechanism rather than weakening ownership silently.

# Prohibited shortcuts specific to this task

```text
- create D1 before durable local intent;
- generate a new provider UUID on retry;
- name-only `list?name=` adoption when exact expected provider identity is available;
- catch create error and immediately POST create again without GET reconciliation;
- hold PostgreSQL transaction during Cloudflare API call;
- expose database_id/account_id in public Project/deployment resources;
- use Wrangler CLI from request handlers for runtime resource creation;
- delete a conflicting resource simply because its deterministic-looking name matches.
```

# Failure / recovery cases to implement

```text
concurrent ensure
provider create succeeds, DB ready update fails
provider timeout/disconnect after possible create
provider exact UUID absent after ambiguous outcome
provider UUID exists with unexpected name/config
provider auth/rate-limit/validation failure
Project inaccessible
```

# Tests

```text
one durable expected identity per Project
true concurrent/retry convergence
provider success/local failure recovery
ambiguous-create GET reconciliation
ownership mismatch fail-closed
no development path provisioning
provider identity absent from public contracts/telemetry
real expected-UUID fixture
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# configured real D1 provisioning/reconciliation fixture
```

# Documentation impact

Update architecture/platform-infrastructure docs for Project-owned production D1 ownership, expected-identity reconciliation, and least-privilege provider permission only.

# Acceptance criteria

- [ ] one durable production-D1 intent/identity is enforced per Project;
- [ ] provider identity is claimed before create and reused on every retry;
- [ ] ambiguous create outcomes reconcile by a proven owned identity rather than blind retry/name adoption;
- [ ] development paths create no real D1;
- [ ] provider identity remains private;
- [ ] no generic cloud-resource framework is introduced;
- [ ] real provider contract fixture passes or blocks implementation with an explicit researched alternative;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Project production-D1 identity/provisioning is convergent and ownership-safe; do not implement migrations or Worker bindings.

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
Engineering evidence:
- durable expected provider identity:
- unknown-create reconciliation:
- ownership conflict proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
