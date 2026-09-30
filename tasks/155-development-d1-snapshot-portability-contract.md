# Task 155 — Development D1 Snapshot Portability Contract

**Priority:** P0 — required before Task 87

## Task-size gate — must pass before implementation

One outcome: make the beta development-DB checkpoint contract truthful about what Cloudflare Wrangler logical SQL export/import can preserve, and fail/document unsupported D1 shapes before Task 87 claims exact recovery.

```text
- snapshot portability/support contract
- app standard + validation/tests
- no alternate DB snapshot engine
- no raw Miniflare/SQLite copying
```

## Goal

Define and enforce the supported beta subset for logical D1 checkpoint portability so "recoverable development DB state" never over-promises unrestricted SQLite equivalence.

## Why now / dependency

Task 85 correctly chose Cloudflare's supported logical path:

```text
wrangler d1 export --local
→ logical SQL artifact
→ R2
→ later wrangler d1 execute --local --file
```

Current Cloudflare documentation warns that logical export has limitations, notably:

```text
- virtual tables such as FTS5 are not exportable;
- numeric export passes through JavaScript number semantics and can lose exact precision outside the safe-integer range.
```

Task 87 currently describes restoring the "same exact development DB". That statement is too strong unless VibeEasy either rejects unsupported database shapes or narrows the beta contract.

Do not replace the supported logical export path with private Miniflare/SQLite-file copying.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/85-development-db-snapshot-storage.md
tasks/87-development-db-restore-and-cloud-acceptance.md
docs/app-standard.md
docs/architecture.md
docs/testing.md
docs/external-dependency-research.md

apps/platform/src/sandbox/development-db-snapshots.ts
apps/platform/src/development-db-snapshots/service.ts
apps/platform/tests/integration/local-d1-export.integration.test.ts
templates/starter/migrations/**
```

## Upstream Cloudflare research — revalidate before implementation

Use current official Cloudflare D1 import/export documentation and pinned Wrangler source.

Verify:

```text
- virtual table / FTS export restriction;
- large integer precision limitation during export;
- import/export command behavior in pinned Wrangler;
- whether newer Wrangler changes either limitation;
- exact failure mode/messages available before or during export.
```

Relevant official docs:

```text
D1 import/export best practices
D1 Wrangler commands
SQLite/D1 feature documentation where relevant
```

## Locked decisions / invariants

```text
- logical SQL remains the beta durable snapshot format;
- do not depend on private Miniflare/SQLite file layout;
- the app standard must explicitly state the supported checkpoint-portable D1 subset;
- unsupported DB shape must not silently produce a "ready" checkpoint that cannot restore exactly;
- virtual tables/FTS are unsupported for checkpoint portability unless Cloudflare adds a supported export path and VibeEasy proves it;
- exact integer round-trip outside JavaScript safe-integer range is not promised by the beta logical-export contract;
- normal D1 INTEGER usage within Number safe integer range remains supported;
- snapshot checksum proves byte identity of the exported SQL artifact, not semantic equivalence to arbitrary unsupported original SQLite state;
- Task 87 acceptance must test semantic round-trip inside the supported subset;
- no customer SQL/data enters telemetry.
```

## Implementation decisions still open

```text
- exact pre-export detection for virtual tables;
- whether unsupported virtual table detection happens with a bounded sqlite_schema query or from Wrangler export failure classification;
- exact public/product error code versus internal workspace-unavailable classification for unsupported checkpoint portability;
- whether unsafe-integer detection is feasible generically without scanning arbitrary customer data;
- exact wording in app-standard and MCP guidance.
```

For unsafe integers, documentation may be the only practical generic MVP guard if exact data scanning would be invasive/expensive. Do not pretend validation exists if it does not.

## Engineering proof obligations

Prove:

```text
- ordinary starter schema/data exports and imports losslessly within supported subset;
- virtual-table/FTS database cannot be finalized as a recoverable snapshot;
- unsupported shape produces explicit actionable failure rather than generic corruption;
- snapshot byte checksum semantics remain clearly distinct from DB semantic portability;
- large-integer precision limitation is documented in the canonical application standard;
- Task 87 no longer claims unrestricted SQLite/D1 exactness;
- no raw database contents are logged while detecting unsupported shapes.
```

# Implementation playbook

## Milestone 1 — define beta checkpoint-portable D1 subset

### Deliverable

Update `docs/app-standard.md` and architecture/task language with the exact portability contract.

At minimum:

```text
Supported:
  ordinary D1/SQLite tables/indexes/triggers supported by Wrangler logical export
  schema/data using values that round-trip through supported export/import

Not guaranteed/supported for recoverable checkpoints:
  virtual tables / FTS5
  exact integers outside JavaScript safe-integer range
```

Avoid claiming that unsupported D1 features are globally forbidden for all application runtime use unless that is the intended product decision. The restriction may be specifically on checkpoint recoverability.

## Milestone 2 — fail safely on unsupported export shape

### Deliverable

Before a snapshot becomes ready, detect/classify at least the unsupported virtual-table case.

Do not expose SQL schema bodies in telemetry.

### Validate before continuing

Tests create an FTS/virtual table fixture and prove checkpoint snapshot creation fails before marking metadata ready.

## Milestone 3 — semantic round-trip proof

### Deliverable

Extend pinned-Wrangler integration coverage:

```text
supported schema + representative values
→ export
→ clean local target
→ import
→ query
→ exact expected semantic values
```

Include boundary-safe integer cases.

Task 87 will build its cloud proof on this supported subset.

## Prohibited shortcuts

```text
- claim all SQLite/D1 state is exactly recoverable;
- copy raw .wrangler/Miniflare SQLite files;
- silently ignore virtual tables during export;
- scan/log arbitrary customer table contents for validation;
- invent a second snapshot format for MVP;
- upgrade Wrangler merely hoping export limitations disappear without proof.
```

## Failure / recovery cases

```text
virtual table exists
Wrangler export explicitly rejects DB
logical export succeeds but metadata finalization fails
unsafe integer value exists
future Wrangler behavior changes
```

## Tests

```text
supported schema round-trip
supported data round-trip
virtual-table checkpoint rejection
snapshot row never ready on unsupported shape
safe-integer boundary documentation/test fixture
no SQL/schema leakage in errors/telemetry
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Use the exact pinned Wrangler binary for compatibility tests.

## Documentation impact

Required:

```text
docs/app-standard.md
docs/architecture.md
tasks/36-development-d1-preview-state.md
Task 87 wording
MCP/operator guidance only if users/agents need to know the portability restriction
```

## Acceptance criteria

- [x] beta checkpoint-portable D1 subset is explicit;
- [x] virtual-table/FTS checkpoint snapshots fail safely;
- [x] logical export checksum is not misrepresented as unrestricted DB equivalence;
- [x] large-integer precision limitation is documented;
- [x] supported subset round-trips semantically through pinned Wrangler;
- [x] deterministic repository gate is green.

## Stop condition

Stop when Task 87 can make a truthful recovery claim over a defined supported subset. Do not introduce another snapshot engine.

## Non-goals

```text
- No raw SQLite snapshotting.
- No FTS portability implementation.
- No arbitrary customer-data scanning.
- No production D1.
```

## Completion report

Report exactly:

```text
Implemented:
Cloudflare portability research:
Supported beta D1 subset:
Unsupported-shape behavior:
Round-trip evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
