# Task 89 — Exact-Checkpoint Production D1 Migrations

**Status:** Complete — 2026-10-05; no deployment or production cutover.

**Priority:** P0
**Parent:** [31 — Production D1 Provisioning and Migration Safety](31-production-d1-and-migrations.md)
**Depends on:** [88 — Production D1 Resource Provisioning](88-production-d1-resource-provisioning.md)
**Successor:** [90 — Production D1 Binding Integration](90-production-d1-binding-integration.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: safely migrate the Project production D1 from one exact durable checkpoint source
[x] exact DirectoryBackup source + official Cloudflare migration executor
[x] one replay/unknown-result model
[x] no Worker publishing
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
deployment.sourceCheckpointId
→ development_checkpoints ready row
→ exact development_source_backups record
→ immutable DirectoryBackup object in R2
→ exact gitCommitSha + backup SHA-256
→ trusted deployment/migration runner restores/extracts source
→ migrations/
→ official Cloudflare D1 migration mechanism
→ exact Task-88 production D1 UUID
~~~

No GitHub/repository fetch participates.

## B. Known-good repository pattern

Reuse verified DirectoryBackup metadata/store, immutable checkpoint relations, bounded source handling, platform-controlled process execution, current Cloudflare tooling pinning, safe provider diagnostics, and D1's official migration ledger.

## C. State, race, and retry model

Each deployment records migration provenance for exact checkpoint/source-backup + ordered migration manifest/checksums.

~~~text
before apply
→ read d1_migrations/current VibeEasy provenance
→ classify pending/already-applied/drift

apply result lost
→ inspect official ledger + checksum/provenance before any replay

migration N fails after earlier migrations
→ preserve truthful partial official ledger
→ deployment fails/reconciles
→ never claim whole batch rollback
~~~

## D. Trust and data-boundary model

Migration SQL is customer source data. It may be executed only against the exact Project-owned production D1 by a platform-controlled runner. SQL bodies and Cloudflare credentials never enter generic telemetry/public errors/generated application environment.

## E. External guarantees vs observations

Current Cloudflare D1 docs use ordered SQL migrations and `d1_migrations`. Current `cf d1 migrations apply <DATABASE_ID> --dir ...` accepts an exact database ID and targets remote D1 by default. Re-check the pinned/current CLI and D1 behavior before implementation; do not shell to stale remembered Wrangler behavior.

## F. Configuration and constant ownership

Cloudflare credential/account and migration runner tooling version belong to control-plane config/tooling. Migration count/file/total-byte correctness bounds belong to code/QuotaPolicy if already defined; do not make SQL safety policy operator-tunable.

## G. Applicable contract/developer rules

~~~text
source truth → exact ready checkpoint + DirectoryBackup
DB identity → Task-88 exact provider UUID
migration semantics → official Cloudflare ledger/tooling
checksum provenance → PostgreSQL internal deployment/migration records
credential isolation → platform-controlled runner only
testing → immutable-source tests + real disposable D1 migration fixture
~~~

## Goal

Apply production schema changes from exactly the source captured by a release deployment, with replay-safe official D1 migration semantics and a beta migration policy that cannot silently break the still-active production Worker.

## Why now / dependency

Task 88 provides the real production database. Production release Workflows need migration readiness before publishing/activating a candidate.

## Required context

~~~text
AGENTS.md
docs/app-standard.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
tasks/31-production-d1-and-migrations.md
tasks/88-production-d1-resource-provisioning.md
tasks/215-directorybackup-source-persistence-foundation.md
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/development-source-backups.ts
current SourceBackupStore / DirectoryBackup restore path
pinned Cloudflare CLI/tooling
~~~

## Current implementation / starting map

Production migration task text still references GitHub exact SHA; backend source durability is now DirectoryBackup + R2 + checkpoint metadata. Current D1 migration docs/CLI have also evolved.

## Locked decisions / invariants

~~~text
- exact checkpoint/source backup is the migration source
- no live Sandbox/mutable workspace source
- no GitHub
- no customer wrangler config
- migrations are bounded regular source files under the app-standard migration path
- no arbitrary package migration scripts/hooks
- use official Cloudflare D1 migration ledger/mechanism
- platform runner selects exact provider database ID
- production D1 credentials never enter customer build/runtime
- migration manifest/checksum is persisted as internal provenance
- unchanged applied migration replay is safe
- applied migration name with changed checksum is a hard drift error
- unknown apply result is inspect-first
- development DB snapshot data is never imported
- beta production migrations must be forward-compatible with the currently active candidate until cutover
- destructive/incompatible schema changes are unsupported unless a later explicit schema/data cutover design exists
~~~

## Implementation decisions still open

~~~text
- exact official CLI package/version (`cf` preferred if current supported command remains suitable) versus a directly reusable official library seam
- exact trusted source restore/extraction location
- exact internal migration provenance table/fields
- enforceable subset of forward-compatible app-standard migrations and what must remain documented review responsibility
~~~

Do not build a home-grown SQL parser simply to pretend arbitrary migration compatibility can be proven.

## Scope

### Expected to change

~~~text
exact checkpoint migration-bundle reader
migration manifest/checksum state
platform-controlled D1 migration runner
production migration service/port
replay/drift/failure tests
real disposable D1 migration fixture
app-standard docs/tests for production migration compatibility
~~~

### May change if required

~~~text
starter migration conventions
QuotaPolicy bounds
deployment phase state consumed by Task 92
~~~

### Do not change in this task

~~~text
production D1 creation algorithm
WfP publishing
development snapshot restore
dev→prod data copy
production rollback engine
~~~

## External research questions

1. What current official Cloudflare command/library gives migration apply/list against exact database ID without customer config?
2. What exact `d1_migrations` ordering/failure/retry semantics does the current tool implement?
3. How should ambiguous command/API outcome be inspected before replay?
4. Which migration constructs are incompatible with keeping the currently active Worker healthy before cutover?
5. What beta-safe app-standard restrictions can be enforced without an unsafe regex SQL parser?

# Engineering proof obligations

~~~text
mutable source changes after checkpoint → migration bundle unchanged
backup SHA/source relation mismatch → no provider call
path/symlink/size/count violation → no provider call
unchanged replay → skip/converge
same applied name + changed checksum → fail
migration N failure → no migration-ready result
apply response loss → ledger/provenance inspection before replay
active old candidate remains schema-compatible after permitted migration fixture
development rows → absent from production
credentials/SQL bodies → absent from public/generic telemetry
~~~

# Implementation playbook

## Milestone 1 — immutable checkpoint migration bundle

Restore/read the exact DirectoryBackup source for the deployment checkpoint, validate migration paths/bounds/order and compute file + ordered-manifest checksums.

## Milestone 2 — trusted official migration executor

Apply only pending migrations to exact Task-88 database with platform credentials and official Cloudflare ledger semantics. Persist/check VibeEasy provenance for checksum drift and inspect ambiguous outcomes.

## Milestone 3 — real D1 + compatibility fixture

Prove initial apply, replay, drift detection, partial failure truth, and a representative old-candidate-compatible migration against disposable D1.

# Cross-cutting implementation rules

~~~text
- no live workspace source
- no GitHub
- no customer config/scripts
- no Cloudflare token in build/customer process
- no custom general SQL engine
- no blind retry after unknown apply
- no false all-or-nothing rollback claim
~~~

# Failure / recovery cases to implement

~~~text
missing/invalid source backup
migration path/symlink/bounds violation
already-applied unchanged migration
applied-name checksum drift
migration N failure after prior success
runner timeout/response loss
provider/credential mismatch
migration deemed unsupported for backward compatibility
~~~

# Tests

Use exact source-backup fixtures, real PostgreSQL provenance state and a real disposable D1. Unit fakes do not establish Cloudflare migration semantics.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update app-standard/architecture docs for checkpoint-source migrations, official tooling, forward-compatible/expand-first beta policy, and unsupported destructive migration behavior.

# Acceptance criteria

- [x] exact ready checkpoint/DirectoryBackup owns migration source;
- [x] migration bundle is bounded/ordered/checksummed;
- [x] platform-controlled official Cloudflare migration mechanism targets exact D1 UUID;
- [x] official ledger + VibeEasy checksum provenance make replay/drift explicit;
- [x] unknown result is inspected before retry;
- [x] failed/partial migration truth is preserved;
- [x] beta compatibility contract protects current production during pre-cutover migration;
- [x] dev data is never imported;
- [x] real provider fixture passes;
- [x] full gate passes.

# Stop condition

Stop when exact-checkpoint schema migration is safe and independently proven. Do not publish/activate code.

# Non-goals

~~~text
- No destructive schema rollback
- No dev→prod data copy
- No WfP publishing
- No generic SQL migration framework
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- exact checkpoint source/provenance:
- official migration mechanism:
- replay/unknown outcome:
- migration compatibility policy:
Research:
Real D1 fixture:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Completion evidence — 2026-10-05

Implemented:
- Deployment-owned migration service resolves `sourceCheckpointId`, a ready same-Project checkpoint, exact backup record/SHA and the recorded production D1 UUID/account. The old admission service still leaves its checkpoint reference nullable; Task 92 owns replacement release admission. This service rejects that legacy incomplete intent rather than deriving source from live IDE state.
- Separate `ProductionMigrationRunner` native class/image restores verified DirectoryBackup source, compares regular migration files to exact Git blobs and enforces unique numeric ordering, UTF-8 byte/count limits and checksum manifests. No GitHub, customer config/scripts/hooks, development snapshot data or application process participates.
- Pinned official `cf@1.0.0-beta.12` applies migrations remotely by UUID with `d1_migrations`. Its package source sets SDK `maxRetries: 0`; migrations execute sequentially with the ledger insertion in each migration's query. The trusted child uses a fresh platform directory/config and isolated credential environment, with CLI telemetry disabled. The image dependency graph is locked with npm ci.
- PostgreSQL stores exact checkpoint, backup digest, provider UUID, ordered manifest/checksum, observed applied names and readiness. One non-ready run per Project is a durable non-expiring fence. Only the insert winner applies; fresh admitted checksum/ledger reads prevent an earlier observation from bypassing another completed release's provenance.
- Replay observes the ledger and unchanged provenance. A fully observed lost acknowledgement converges without SQL replay. Partial/missing/unknown results retain the fence and require explicit reconciliation; no expiry, blanket retry or schema rollback is provided.
- SQLite's native authorizer permits ordinary new tables and indexes only on tables created in the same file. Destructive/alter/data-write/trigger/view/virtual-table/PRAGMA/ATTACH/function execution is rejected before D1 calls. This is a conservative beta subset, not a general SQL parser or a claim of application-level compatibility.

Research:
- Reviewed current [D1 migration documentation](https://developers.cloudflare.com/d1/reference/migrations/), [official cf command mapping](https://developers.cloudflare.com/cf/wrangler/reference/), current Workers guidance, Node SQLite authorizer documentation, pinned Sandbox 1.0.0 types/source and cf beta.12 package metadata/source.
- Confirmed numeric ordering, exact UUID-only CLI targeting, default ledger schema, per-migration ledger insertion, no automatic SDK retry, and noninteractive JSON output. cf does **not** accept remembered Wrangler-style `--json`/`--yes` flags; the first fixture exposed that mismatch, corrected before final proof. Current cf is beta; its exact version is pinned rather than inferred from task prose.

Engineering evidence:
- 14 focused real-PostgreSQL tests: pre-apply provenance, exact source/account mismatch rejection, checksum/foreign-name/order/removal drift, winner-only concurrent delivery, completed-response loss, unavailable inspection, partial failure and cross-release stale-observation rejection.
- Actual Node/SQLite source-policy tests cover committed bytes, symlink/directory/size/SHA rejection, compatible new tables/indexes, and unsupported SQL. Bundle tests prove ordering, checksums, duplicate sequences and UTF-8 limits.
- Real disposable D1 suite: 2/2 passed. Official initial apply/replay, additive expansion, retained old-table reads and production rows, empty new-table data, and migration-N failure with earlier ledger entries preserved. Receipt-owned database deletion and absence checks passed. SQL/provenance drift is enforced by VibeEasy's PostgreSQL service; D1's own ledger does not store checksums.
- Offline native source fixture: 1/1 passed against the locked linux/amd64 image and actual workerd/DirectoryBackup/R2 gateway. Later mutable SQL was discarded in favor of the exact backup; corrupt digest failed closed. Final cleanup verified three receipt-owned Docker creations and zero residue. The first native run exposed an omitted native stdin pipe; that was corrected without changing a timeout.
- Starter production build passed. Final deterministic gate and diff/document checks are recorded below.

Failure evidence and limits:
- Early deterministic runs exposed the new migration-count assertion, missing explicit native-lane ownership and formatting/cleanup control-flow errors. These were corrected while preserving the exhaustive ownership and failure assertions; no test was replaced with a mock or weakened.
- Source/runtime and real D1 proofs are separate explicit lanes. No hosted migration runner, production application publication, activation, development deployment, persistent database reset or WfP operation was performed.
- Unresolved partial execution intentionally blocks later releases until explicit reconciliation. More permissive ALTER/data/schema-cutover support remains unsupported, not silently approved.

Docs impact: updated architecture, app standard, configuration, resource naming, testing and local-development docs. Public tools/contracts are unchanged; AX-specific hosted evaluation was not required.

Follow-ups intentionally not done: Task 90 binding capability, Task 92 release admission/orchestration, publishing/cutover and destructive migration recovery.

Final validation:
- `corepack pnpm check`: all 26 tasks passed, 1,285 deterministic tests, zero cache hits (65.7 seconds).
- `corepack pnpm --filter @vibeeasy/platform test:runtime:migrations`: 1/1 passed; receipt-owned Docker cleanup confirmed zero residue.
- `corepack pnpm test:provider:d1`: 2/2 passed; exact receipt-owned D1 deletion/absence checks passed.
- `corepack pnpm --filter vibeeasy-starter build`: passed.
- `corepack pnpm docs:check` and `git diff --check`: passed after completion-record updates.
