# Task 89 — Exact-Source D1 Migrations

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: apply ordered production D1 migrations from a trusted exact Project source revision with safe ledger/replay/failure semantics and no customer access to Cloudflare control-plane credentials.

```text
- exact-source migration bundle + narrow trusted migration executor
- <=3 milestones
- one migration replay/ambiguous-result failure model
- no Worker publishing/activation
```

## Goal

Given an internally trusted exact Project source SHA and the Task-88 Project-owned production D1 resource, derive the exact `migrations/` bundle for that SHA and apply only pending migrations through Cloudflare's supported migration mechanism before production code can be considered migration-ready.

## Why now / dependency

Depends on Task 88 and the existing deployment domain's exact `SourceRevision` concept. **Do not depend on Task 91 being implemented yet**; Task 91 later becomes the normal producer of the exact production SHA.

Task 90 consumes the migration-ready production DB binding; Tasks 91–98 compose it into the deployment workflow.

## Required context

Read:

```text
tasks/31-production-d1-and-migrations.md
tasks/88-production-d1-resource-provisioning.md
tasks/TEMPLATE.md engineering-quality gate
docs/app-standard.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/deployments/service.ts current exact SourceRevision/ports
apps/platform/src/github/** trusted source adapter
pinned Wrangler 4.134 D1 migration implementation/types
current Sandbox outbound/credential-isolation patterns
```

## Current upstream research — revalidate before implementation

Current D1 migration contract:

```text
- official Wrangler migration system uses ordered flat `.sql` migration files and records applied names in the D1 migration ledger;
- `wrangler d1 migrations apply <database-or-binding> --remote` applies pending migrations and Cloudflare documents per-migration rollback/failure behavior plus a backup before apply;
- the CLI still relies on trusted config/binding information rather than a clean `--database-id + --migrations-dir` standalone interface;
- current 2026 Wrangler/D1 has recent remote SQL-splitting/provider edge cases (for example trigger `BEGIN` parsing issues reported against 4.125) that local D1 validation may not reproduce;
- therefore VibeEasy must pin/use its exact Wrangler version, test the production-supported migration subset against real D1, and return migration failure rather than silently implementing a home-grown SQL parser/ledger to work around upstream bugs;
- D1 REST `/import` exists for bulk SQL files, but it is not automatically equivalent to Wrangler's ordered migration ledger/replay semantics.
```

Authoritative sources to re-check:

```text
https://developers.cloudflare.com/d1/reference/migrations/
https://developers.cloudflare.com/d1/wrangler-commands/
pinned workers-sdk Wrangler D1 migration source/types
current workers-sdk D1 migration issues/changelog affecting the pinned version
real provider fixture against the designated D1 account
```

## Locked decisions / invariants

```text
- migration input is an internal exact Project `SourceRevision`/SHA, never the mutable live workspace/branch;
- canonical generated-application path remains flat ordered `migrations/*.sql` unless app-standard explicitly changes it;
- bundle is resolved/fetched by trusted VibeEasy source adapter at exact SHA and copied into a runtime-owned trusted directory; customer Wrangler config is not trusted deployment configuration;
- migration filenames/order are validated deterministically before provider work (no duplicate names, path traversal, nested surprises unless current supported app-standard explicitly allows them);
- migration file count + individual/total bytes are bounded before execution;
- no arbitrary repository scripts, package scripts, shell hooks, or `npm run migrate` are executed;
- use Cloudflare's supported D1 migration ledger/mechanism rather than a new VibeEasy SQL parser/transaction engine unless official/pinned behavior is proven insufficient and the task is explicitly replanned;
- control-plane D1 credential never becomes available to generated application code/build scripts/background processes;
- if Wrangler CLI is the chosen mechanism, run it in a **platform-controlled isolated migration runner** containing only pinned Wrangler + trusted generated config + copied migration files, with no customer processes; inject credential only to that operation or via an existing credential-interception boundary;
- generated trusted Wrangler config binds `DB` to the exact Task-88 provider database ID and exact copied migrations directory; never use customer-controlled Wrangler deployment config for production resource selection;
- migration result is tied to exact Project source SHA and production DB identity in internal durable deployment/resource state where later tasks need it;
- already-applied migration names replay/skip through official ledger semantics;
- modified/reused applied migration name is detected by VibeEasy checksum metadata when Cloudflare's ledger does not record checksums;
- production code rollback never automatically rolls back D1 schema/data;
- Task-87 local development snapshot/data is never imported to production;
- migration output/errors are bounded/redacted; SQL bodies and Cloudflare token are never telemetry/public errors.
```

## Implementation decisions still open

```text
- exact trusted source-bundle fetch method at immutable SHA;
- direct supported Cloudflare migration API versus isolated pinned-Wrangler runner after inspecting current source; default preference is official migration semantics without exposing credentials to customer execution;
- exact internal VibeEasy migration-checksum metadata location for applied-name checksum drift detection;
- exact timeout/polling/reconciliation behavior for an ambiguous remote migration request;
- exact allowed app-standard migration SQL constraints needed because of current known provider/tooling limitations (do not over-restrict without evidence).
```

## Scope

### Expected to change

```text
trusted exact-source migration bundle reader/validator
small internal migration manifest/checksum type/state
narrow ProductionMigrationExecutor port + Cloudflare implementation
focused exact-source/replay/failure tests
real disposable D1 migration contract fixture
starter/app-standard migration fixture only if needed
```

### Do not change in this task

```text
Task-88 resource identity
Workers-for-Platforms publisher
public production.deploy intent
activation/cancellation
Task-87 development snapshot restore
customer-controlled deploy scripts
```

## External research questions

Before coding answer against **Wrangler 4.134 / current D1**:

```text
1. What exact ledger table/name semantics does pinned `d1 migrations apply` use and what happens on failure/retry?
2. Does pinned Wrangler still have the reported remote trigger/SQL-splitting limitations; what migration fixture proves the subset VibeEasy's app standard supports?
3. Can official migration semantics be invoked safely from platform code without exposing D1 Write credentials to a customer build runtime? If not, what minimal isolated trusted runner is required?
4. How can an ambiguous timeout/result be inspected (migration ledger/query/provider status) before retrying?
5. What exact provider operation deadline/backoff is appropriate and which failures are terminal versus retryable/inspect-first?
```

**Stop rule:** if the only implementation would put a broad Cloudflare D1 Write token inside a runtime where customer code/background processes can read it, do not ship that shortcut. Split/add a trusted migration-runner mechanism instead.

## Engineering proof obligations

Prove:

```text
- modifying mutable Project source after exact SHA resolution cannot alter the migration bundle;
- source adapter rejects path traversal/symlink/outside-bundle ambiguity and validates ordered filenames/count/bytes;
- exact migration bundle checksum/manifest is known before provider apply;
- control-plane credential is absent from generated-application/build process environment/filesystem/argv/logs;
- first apply records migrations and resulting schema on the exact Task-88 DB;
- rerun against unchanged exact SHA safely skips already applied migrations;
- same migration name with different checksum fails before provider mutation (or at least before being accepted as already-applied);
- failed migration never records VibeEasy migration readiness and blocks later publishing/activation;
- successful earlier migrations + failed later migration are represented truthfully according to Cloudflare's real ledger semantics; do not claim all-or-nothing batch rollback if provider is per-migration;
- timeout/unknown provider result is inspected against migration ledger/schema/checksum state before any blind re-apply;
- no dev snapshot rows/data are sent to production;
- migration SQL/provider messages remain out of generic telemetry; safe migration filename/code/stage is enough for diagnostics.
```

# Implementation playbook

## Milestone 1 — immutable trusted migration bundle + checksums

### Deliverable

Exact Project `SourceRevision` produces one validated ordered migration manifest and runtime-owned files, independent of live Project workspace/mutable branch.

### Implementation direction

Use the trusted GitHub/source adapter at exact SHA or an existing immutable source artifact. Canonicalize paths, reject non-regular/symlink/path-escape entries as appropriate, enforce flat app-standard naming/order and Task-78-like count/byte safety. SHA-256 each file and the ordered manifest.

### Validate before continuing

Tests mutate live Project source after SHA selection and prove bundle unchanged; duplicate/order/path/size/checksum cases fail before provider call.

**Gate:** provider migration cannot read customer mutable working-tree/config paths.

## Milestone 2 — trusted replay-safe production migration executor

### Deliverable

One narrow executor applies pending official migrations to the exact Task-88 DB with credential isolation, checksum drift protection, deadline, and inspect-first handling of ambiguous outcomes.

### Implementation direction

If using Wrangler, generate a platform-owned temporary config with exact account/database/binding/migrations directory and invoke pinned Wrangler only inside the trusted migration runner. Never execute package/customer scripts. Persist/check VibeEasy checksums outside the D1 official ledger as needed to detect modified applied files.

### Validate before continuing

Failure injection covers replay, modified applied file, migration N failure after earlier success, provider timeout after possible apply, credential redaction, and retry inspection.

## Milestone 3 — real provider migration fixture

### Deliverable

Disposable Task-88 D1 proves the exact production mechanism with representative starter migration plus at least one migration construct affected by current Wrangler/D1 limitations when relevant.

### Validate before continuing

Create owned D1, apply, query resulting schema/data, replay unchanged, exercise known-sensitive syntax fixture or document unsupported constraint, then cleanup exact owned DB.

# Prohibited shortcuts specific to this task

```text
- read migrations from live Sandbox/branch after source SHA selection;
- run customer `npm run migrate` / arbitrary scripts;
- use customer-controlled wrangler config to choose production database/account;
- put D1 Write token into a customer build/runtime environment;
- implement a regex SQL splitter/custom migration engine because Wrangler has a bug;
- trust migration filename alone when an already-applied file's contents changed;
- blind rerun after remote timeout without inspecting ledger/state;
- claim whole migration batch rolled back when provider only rolls back the failed migration;
- import development snapshot/data into production.
```

# Failure / recovery cases to implement

```text
missing/invalid/oversized migration bundle
path/symlink escape
migration filename/order conflict
already-applied unchanged migration
already-applied name with changed checksum
migration N fails after prior migrations succeeded
provider timeout/unknown result
credential/config mismatch
current provider known SQL-splitting limitation
```

# Tests

```text
exact-SHA immutable bundle
ordered/checksummed manifest
safe replay
checksum drift rejection
failed migration blocks migration-ready state
partial earlier-success semantics truthful
unknown-result ledger reconciliation
credential isolation/redaction
no development snapshot import
real D1 provider fixture
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check

# configured real D1 migration fixture
```

# Documentation impact

Update app-standard/architecture docs for flat migration layout, exact-Project-source semantics, checksum immutability, and any provider-confirmed SQL constraints.

# Acceptance criteria

- [ ] migration bundle comes from one trusted exact Project source SHA and is immutable/bounded/checksummed;
- [ ] production migration mechanism uses official/pinned D1 semantics through a credential-isolated platform-owned path;
- [ ] replay and modified-applied-migration behavior are deterministic;
- [ ] ambiguous results are inspected before retry;
- [ ] migration failure blocks migration-ready state without false rollback claims;
- [ ] development DB data is never imported;
- [ ] real provider fixture passes or current provider limitation is explicitly captured/fail-closed;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when exact-Project-source production migrations are independently proven; do not publish/activate production code.

# Non-goals

```text
- No automatic DB rollback.
- No Worker publishing.
- No dev→prod data copy.
- No custom general SQL migration framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- exact-source bundle/checksum:
- credential-isolated migration mechanism:
- replay/unknown-outcome model:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
