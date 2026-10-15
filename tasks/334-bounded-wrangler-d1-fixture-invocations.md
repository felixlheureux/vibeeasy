# Task 334 — Reduce Bounded Wrangler D1 Fixture Invocations

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [333](333-notes-authenticated-fixture-cost-reduction.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

Read parent 323, current local-D1 portability/testing rules and:

```text
apps/platform/tests/runtime-node/local-d1-export.runtime.test.ts
apps/platform/vitest.worker-cli.config.ts
apps/platform/src/sandbox/local-d1.ts
apps/platform/src/sandbox/development-db-snapshots.ts
```

Only the test file is expected to change. Production adapters are inspected to understand the compatibility guarantee, not changed for speed.

Audited helpers and behavior:

- `project(name)` creates a unique fixture directory, explicit state directory and export-context `.wrangler/state` symlink.
- `run(args)` calls the package-local pinned Wrangler with `execFileSync`, bounded time, CI/metrics settings and captured output.
- `query(configPath, sql)` currently reads the first CLI result's `results` array.
- Three cases make 7, 6 and 2 source-visible CLI launches respectively, for 15 total. Measure actual launches before and after; this is not a mandatory target count or wall-clock percentage.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope / delegated choices

Optimize compatible setup/read operations before considering case consolidation. Cases may remain three; no target to force a large shared journey. Keep actual export/import operations that prove different state identities. A local multi-result parser may be added if necessary; it must be narrow, validate count/shape/success and preserve query result order/identity without inventing a generic SDK.

No production D1 resource, provider account credentials, remote Wrangler call, port change, output truncation that hides errors or persisted global test state.

### Stop condition / non-goals

Stop at fewer redundant CLI starts. No mocked exports, SQL engine substitution, new provider resource, relaxed timeout, broad command framework, shared test database or production adapter rewrite.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Successor:** [335](335-postgres-migration-proof-query-consolidation.md)

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome in the existing local D1 export contract test: fewer Wrangler process launches through safe setup/read batching while retaining actual CLI export/import and persistence-root proof. Three milestones maximum, one primary test file and at most a small local parser helper. No exporter rewrite, new SQLite substitute or general command runner.

### Engineering-quality gate

**A/B — Authority:** pinned Wrangler CLI plus real local D1 owns the contract. Reuse explicit config/state directories and package-local executable selection. Do not replace CLI export/import with mocked output or a different in-memory SQLite implementation.

**C — State/isolation:** each fixture owns exact source/target state and temporary SQL/output files. Batching may combine statements only where order and failures remain observable. Preserve independent Project A/B state and run cases selected alone. No one test imports another test's output.

**D — Trust:** SQL and markers are synthetic test inputs. Treat CLI JSON as unknown until its complete expected envelope is validated. Do not log full SQL exports or unbounded stdout/stderr. Cleanup removes only the unique fixture root, never a caller-supplied directory or another project's state.

**E — External facts:** inspect installed Wrangler's multi-statement execute JSON format, error exit semantics and local export persistence behavior. Verify against [D1 execute](https://developers.cloudflare.com/d1/wrangler-commands/#execute) and the exact pinned source/CLI output. Do not assume one JSON array item per SQL statement or that an exit-code zero means every collected result is valid. Record actual format and consequences.

**F — Bounds:** retain existing 30-second child deadline and existing test budgets; no first-fix timeout increase. Preserve or make explicit a modest fixture-specific stdout/stderr byte bound if the current child API default is implicit. Size the bound to observed synthetic fixture output, not arbitrary huge exports. No product RuntimeConfig changes.

**G — Rule → proof:** true CLI contract → real pinned execute/export/import; result completeness → per-statement/result validation; Project isolation → independent empty B before import; portability → exact restored values/schema/trigger behavior; cleanup → exact owned root after success/failure.

### Required assertion and invocation ledger

#### Case A — explicit state, round trip and Project isolation

Retain the case `exports the explicit state, round-trips SQL, and isolates Projects` and all its obligations:

```text
A schema initialized from the explicit supported-application D1 fixture migration
A seeded marker belongs to A's explicit --persist-to state
export without --persist-to uses the export-context symlink and finds A's marker
B export before import lacks A's marker
A SQL imported into B's explicit state
B later export contains marker
B actual query returns the exact expected row
```

The export's lack of `--persist-to` is deliberate pinned compatibility evidence. Do not add that flag to make the test simpler or collapse A/B into one directory.

Candidate reduction: create a bounded temporary SQL file containing the exact retained migration bytes followed by the fixture seed, and execute it once if pinned CLI behavior preserves all setup failure checks. Do not hand-rewrite the migration schema. Keep a meaningful distinction between source state selection and export-context selection.

#### Case B — SQL values and supported schema

Retain `round-trips supported schema, text, NULL, and safe INTEGER boundaries`:

```text
real source table/index/trigger/audit setup
negative and positive Number.MAX_SAFE_INTEGER rows
text and NULL values preserved
actual export and target import
exact sorted values read back
expected index and trigger present by type/name
trigger-generated audit rows preserved with the expected IDs
```

Candidate reduction: combine the three independent read-only observations into one bounded CLI invocation **only after proving the response format lets all three result sets be checked independently**. Do not silently use only `parsed[0]` and drop schema/audit checks. A failure or malformed envelope in any result must fail the case.

#### Case C — unsupported virtual tables

Retain `detects an FTS virtual table using only a boolean schema query`: actual FTS5 creation and actual `pragma_table_list` boolean detection. This proves the owning local schema query, not simply a regex on export text. Combining creation and inspection is optional only when both execution and returned boolean remain proven. Keep it independently selectable.

## Behavior and acceptance

- [ ] AC1: every A/B/C assertion maps to a real retained CLI observation;
- [ ] AC2: process launches decrease where batching is supported, with measured counts;
- [ ] AC3: multi-result parsing validates every required result and fails on incomplete/error output;
- [ ] AC4: explicit persistence-root/symlink and cross-Project isolation proof remains;
- [ ] AC5: values, NULL, safe integers, index/trigger/audit and FTS detection remain covered;
- [ ] AC6: individual/full CLI and fresh complete gate pass with bounded output and owned cleanup.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Partial multi-statement error → fail with safe diagnostics and clean owned state. Unexpected number/shape of CLI results → fail closed, not empty array. Export reads wrong persistence root → marker/isolation assertion fails. Import omits trigger/index/value → exact restored observation fails. Child timeout/cancellation → existing failure remains, cleanup does not target another fixture. Larger output → bounded failure, never silent tail-only success parsing.

## Implementation plan

### Milestone 1 — Observe current process and result contracts

Run all three cases unchanged and each selected alone. Count actual `run()` invocations and process starts; capture safe result shapes and elapsed phases. Probe multi-statement execute in an owned temporary fixture, including one deliberately invalid statement and malformed/incomplete result handling. Separate these diagnostic runs from timing samples.

**Gate:** if the pinned CLI cannot reliably expose every observation, retain separate invocations rather than weakening validation.

### Milestone 2 — Batch only compatible work

Combine exact schema-plus-seed setup and/or independent read-only observations according to verified output semantics. Preserve explicit persistence flags, symlink context and source/target ownership. Update `query()` or add a narrow helper so it validates the entire expected result envelope, not only the first element. Keep nonzero child exits, deadlines and bounded diagnostics.

**Validate:** all assertions from Cases A/B/C still inspect real source/target state; an invalid statement, missing result, wrong result ordering or extra malformed result cannot yield a false pass.

### Milestone 3 — Independent proof and measured counts

Run each case alone and the full file repeatedly under comparable conditions. Confirm fixture root cleanup after a failing CLI invocation and no external network. Count actual launch reductions and measure process/setup/test time against Task 324. Do not conflate OS cache warming with fewer process launches. Keep a compact parser-negative test only if a parser is added; do not add a new heavy CLI suite for every parser error.

## Removal and documentation

### Documentation impact

Record before/after invocation map, actual JSON schema observed, preserved assertions, output bounds and timing samples here. Update local CLI fixture guidance only if its command interface changes; production migration/portability contract remains unchanged.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.worker-cli.config.ts tests/runtime-node/local-d1-export.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.worker-cli.config.ts tests/runtime-node/local-d1-export.runtime.test.ts -t 'round-trips supported schema'
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.worker-cli.config.ts tests/runtime-node/local-d1-export.runtime.test.ts -t 'detects an FTS'
corepack pnpm --filter @vibeeasy/platform test:worker:cli
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

Use the verified fresh path after Task 332; before it, `check` is uncached. No hosted D1 or provider test is required because this task does not change provider/product behavior.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`334-bounded-wrangler-d1-fixture-invocations`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
