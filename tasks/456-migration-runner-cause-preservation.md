# Task 456 — Preserve Migration Runner Causes Across Process and RPC Boundaries

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 455. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Expose the actual migration failure through the existing runner chain without weakening uncertain-apply handling. One tightly coupled process → native runner → migration service diagnostic protocol; split if it grows beyond that chain. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** ProductionMigrations → ProductionMigrationRunner → migration-tooling/runner.mjs → official Cloudflare/D1 tooling. Reuse build diagnostic framing as a pattern, Task 443 origin capture and current apply-started receipts.

**State, trust and configuration:** Migration admission/receipt state owns whether apply may have begun. A timeout, lost response or failed observer cannot authorize reapply. Keep deployment-owned compute, independent observer, bounded bytes and no SQL/source/data in general diagnostics.

**Applicable rule → owner → proof:** Provider/process error fidelity → migration helper/runner/service → actual child-process frame, RPC result and terminal capture preserve phase/status/cause with unchanged durable fence. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Expose the actual migration failure through the existing runner chain without weakening uncertain-apply handling. Several layers independently replace failures, so improving only the final Sentry serializer cannot recover them. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/migration-tooling/runner.mjs` — compatibility/official CLI/nonzero exit/main catch/final cleanup.
- `apps/platform/src/sandbox/production-migration-runner.ts` — ignored stderr, command/exclusive catches and cleanup.
- `apps/platform/src/deployments/production-migrations.ts` — admission/apply/observer reconciliation.
- `apps/platform/src/deployments/migration-errors.ts` and `production-migrations-composition.ts` — classification/RPC boundary.

**Confirmed gap at the planning baseline:** The CLI emits a generic runner rejection; native stderr is ignored; nonzero/parse/exclusive/cleanup catches discard the cause; orchestration can collapse apply and observation errors to a boolean or generic migration failure. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep migration data output separate from a small diagnostic frame; do not forward raw CLI stderr that may contain SQL or credentials.
- Only a trusted bounded runner frame can supply diagnostic fields; customer migration text cannot select retry/classification.
- Apply-started plus uncertain response remains inspect-first; diagnostics cannot clear admission or reexecute SQL.

**Expected to change:** runner.mjs, production-migration-runner.ts, production-migrations.ts and migration-errors.ts. **May change:** production-migrations-composition.ts and a small migration-owned frame parser if existing primitives cannot carry it. **Do not change:** migration engine/schema/history redesign, CLI replacement, new automatic apply retries, unrestricted stdout/stderr forwarding. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify pinned native Node/Cloudflare CLI version and exit/JSON/error behavior from installed types/source plus official D1 docs. Which failures are pre-apply versus potentially committed? Read current RPC rules and the actual observer protocol; preserve VibeEasy's stricter non-replay invariant even if a provider reports retryable. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Carry a bounded process-origin diagnostic

1. Define/reuse a small migration-owned structured diagnostic with operation phase, safe category/code, exit/signal and redacted cause; independent of SQL/result payload.
2. Retain actual compatibility/CLI/spawn/parse exceptions before generic classification; handle error-output and cleanup failures as secondary, without unbounded collection.
3. Have the native runner capture origin evidence before RPC and retain primary+cleanup instead of replacing them; parsing failure must preserve its own phase and any known process status.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Preserve evidence through apply reconciliation

1. Keep primary apply/admission and failed observer evidence distinct through the existing migration service and failure helper.
2. Exercise the actual process frame/native runner/RPC chain, then PostgreSQL admission and apply-started observer paths.
3. Prove malformed/truncated/untrusted frames fail safely without inventing a provider cause, and known successful observation still settles exactly once.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 456-A | Compatibility/CLI spawn fails before apply | Useful original category/phase retained; existing pre-effect classification preserved. |
| 456-B | CLI nonzero with safe provider code and secret/SQL canaries | Selected reason/exit survives; no token, SQL statement or result data crosses output boundary. |
| 456-C | Runner output malformed/oversized; diagnostic read fails | Bounded parse/read phase, explicit partial evidence, no generic unexplained rejection. |
| 456-D | Apply reply lost; observer also rejects | Both causes retained; no reapply; durable uncertain admission remains. |
| 456-E | Primary operation plus native cleanup failure | Both failures survive with roles; instance stays uncertain. |
| 456-F | Apply confirmed once; repeated/restarted observer | Existing exact settlement behavior remains; no extra apply, meaningful success/failure counts. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/production-migration-tooling.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.migrations-native.config.ts tests/runtime/native/production-migrations.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/production-migrations.integration.test.ts
```

Use the current offline native and Testcontainers setup. Process/RPC guarantees require those real boundaries; fake executor exceptions alone prove only application decisions. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves a synthetic migration-origin occurrence and its deployment summary, confirms phase/cause and unchanged uncertain-apply state, and cleans only fixture-owned resources. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md`, `docs/code-architecture.md` for the implemented private frame, and testing guidance if fixture selection changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Every named CLI/native/service loss point preserves useful origin or explicit missing/partial evidence.
- [ ] The process frame has strict bounded validation and targeted redaction, with no SQL/data/credential disclosure.
- [ ] Primary, observer and cleanup failures stay distinct through actual native/RPC execution.
- [ ] Potentially committed apply is never replayed because diagnostics improved.
- [ ] Existing successful reconciliation, database admission and deployment outcome remain unchanged.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

