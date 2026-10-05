# Task 88 — Production D1 Resource Provisioning

**Priority:** P0
**Status:** Complete — 2026-10-05.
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

The deployment-owned `ProductionDatabaseService`, narrow Cloudflare D1 adapter and PostgreSQL `production_databases` claim table are implemented. Lazy composition is available only to deployment code; no public/development path constructs it. Development D1 snapshots remain a separate R2/PostgreSQL subsystem. Workflow integration, migration execution and publishing remain successor work.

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

- [x] one Project has one durable production-D1 claim;
- [x] claim/name exists before provider create;
- [x] current API assumptions are verified against a real fixture;
- [x] create-response/local-write loss converges without duplicate D1;
- [x] exact UUID becomes authoritative once persisted;
- [x] development cannot provision production D1;
- [x] provider identity remains internal;
- [x] focused/full gates pass.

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

Implemented: one persistent production-D1 claim per Project, deterministic `projdb-<100-bit Project token>-<env>` naming, account/config retention, exact-name create reconciliation and exact-UUID validation after persistence. The additive Drizzle migration preserves the existing baseline and creates no provider resources. PostgreSQL uniqueness, ready-pair checks, compare-and-set and a restrictive Project foreign key preserve ownership through concurrent calls, archive and failed releases. Only deployment composition can construct the capability. The dedicated optional `PRODUCTION_D1_API_TOKEN` is allowlisted to Platform; ordinary development still needs only its preview signing secret. Config doctor recognizes the optional secret and provisioning requires it explicitly. Provider responses and Drizzle parameter-bearing failures are normalized without leaking account/UUID/token into errors or telemetry.

Engineering evidence:

- Resource claim/concurrency: 17 real-PostgreSQL cases passed, including independent-client first claims, competing UUID observations, alternate-unique-index contention, provider ownership uniqueness and ready-pair constraints. The first race run exposed a target-only `ON CONFLICT` failure on the account/name index; unqualified conflict handling plus stored-claim validation fixed it, without weakening the constraints or test.
- Create reconciliation: actual concurrent Cloudflare creates returned one resource; the successful response was deliberately discarded after retaining private fixture ownership. Both service invocations converged on its UUID, and later ensure made no create call. A PostgreSQL trigger independently rejected persistence after successful creation; retry recovered the exact existing resource without another POST.
- Failure/recovery: zero/one/multiple exact results, similar names, definite validation/auth rejection, unresolved create, missing recorded UUID, changed name/configuration/account and mismatched UUID all retain truthful state or fail closed. Ready resources never fall back to inventory or replacement. Private fixture receipts outlive the disposable Testcontainer on unresolved cleanup, and test/cleanup failures are retained together.
- Config/ownership boundary: account-scoped D1 Write is isolated inside the adapter; the existing operator token is not projected into Platform. Environment naming/configuration is not a caller field. Service results carry only a provider-neutral internal Project reference. Architecture tests reject provisioning imports/construction from Projects, IDE, Sandbox and browser domains. No migration/publish/development-snapshot behavior changed.

Research: checked current official [create](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/), [list](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/), [get](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/get/), [data location](https://developers.cloudflare.com/d1/configuration/data-location/), D1 changelog, Worker best practices and pinned Wrangler 4.147.0/configuration. Documented create supplies the UUID rather than accepting caller identity; list describes a search and omits complete replication details, so exact equality and GET validation are required. `total_count` is documented as unfiltered; bounded page exhaustion is used instead. Beta policy is unrestricted jurisdiction, no location hint and disabled read replication. GET missing remains an integrity failure after UUID persistence.

Real D1 fixture: initial credentials returned HTTP 401/code 10000. The operator added D1 Write to the existing token; both test/development credential read preflights then passed. Disposable test-account observations confirmed duplicate create HTTP 400/code 7502, partial and exact name search, unrestricted jurisdiction returned as `null`, disabled read replication, production version and exact UUID GET. `SELECT 1` succeeded. Each fixture's exact receipt-owned UUID was deleted and GET confirmed HTTP 404/code 7404. These are observed provider behaviors, not claims of documented exactly-once or list consistency guarantees. No production database, account reset or Worker deployment was performed.

Tests:

- `corepack pnpm --filter @vibeeasy/platform test:integration production-database migrations`: passed; final full gate includes all 17 provisioning cases plus migration/schema proof.
- `corepack pnpm --filter @vibeeasy/platform test:unit cloudflare-d1`: 10 tests passed, covering naming, bounded framing/search, config/version checks and safe failure normalization.
- `corepack pnpm test:provider:d1`: final concurrent actual-provider/PostgreSQL proof passed, with verified cleanup; retry zero. The new explicit fixture owns a 60-second budget and 10-second request ceiling, separate from unchanged production runtime timing.
- `corepack pnpm --filter @vibeeasy/config test`: 25 passed.
- `corepack pnpm check`: final deterministic gate passed, 1,247 tests across 26 uncached successful tasks; includes Platform 242-test integration, local Worker/starter proof, typechecks, architecture/config/docs/lint and the existing 13-scenario deterministic AX corpus.
- `git diff --check`: passed.

Docs impact: updated architecture, code architecture, configuration, resource naming, testing, local setup and Doppler bootstrap to describe the implemented ownership/reconciliation boundary and explicit provider gate.

Deviations from task: deterministic PostgreSQL failure/concurrency cases use a narrow owned provider-port fault seam for controlled impossible/conflicting states; actual concurrent create/list/get/response-loss behavior is independently proven against real D1. No provider availability enters ordinary checks. Optional credential projection is staged without requiring unused D1 credentials for existing development paths. The only shared error change corrects its explicit `undefined` type for strict tooling compilation; public error semantics are unchanged.

Follow-ups intentionally not done: Task 89 exact-checkpoint migrations, Task 90 production `DB` binding, Workflow release integration, persistent purge and production rollout. Configure the dedicated deployment credential before enabling production releases; the broad operator credential remains tooling-only.
