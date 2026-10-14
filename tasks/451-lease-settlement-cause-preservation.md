# Task 451 — Preserve Lease and Settlement Failure Causes

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 450. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain the causal evidence behind lease loss and uncertain settlement. Scope is the lease client and its coordinator recovery boundary. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Headless IDE → withProjectLease/projectOperations → ProjectCoordinator lease/effect RPC. Reuse `enrichError`, Task 443 native source capture and the primary-plus-cleanup pattern in `database-scope.ts`.

**State, trust and configuration:** The coordinator's durable token/epoch/effect records own admission. Heartbeat or release transport failure does not establish settlement or permit a successor. Keep pending effects, source-preserving recovery, cancellation lifetime and current timing owners in RuntimeConfig.

**Applicable rule → owner → proof:** Error/recovery → `ide/coordinator-client.ts` and `sandbox/coordinator.ts` → real failure plus failed read-only reconciliation remains diagnosable while the same lease fence remains enforced. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain the causal evidence behind lease loss and uncertain settlement. Generic ownership-lost results currently conceal the RPC or storage failure that explains why work stopped. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/ide/coordinator-client.ts` — heartbeat, revoke, effect settlement, release/completion.
- `apps/platform/src/ide/project-operation.ts` — ownershipLost and AsyncLocalStorage operation context.
- `apps/platform/src/sandbox/coordinator.ts` — source-preserving recovery/recycle and block failure.
- `apps/platform/src/ide/lease-admission.ts` — admission consumer and existing retained first cause.
- `apps/platform/src/sandbox/project-sandbox.ts` — keepalive alarm refreshWork catch and its stale-hold cleanup.
- `apps/platform/src/database-scope.ts` — known-good dual-failure preservation.

**Confirmed gap at the planning baseline:** Heartbeat catch ignores its exception; revoke/release/completion and inspectCommitted catches discard evidence. A failed settle can replace ownership failure. Coordinator recovery can return false after discarding the recovery and block exceptions. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not reacquire a lease or replay a side effect to improve diagnostics.
- Preserve current token/epoch checks, inspect-first outcome and source-preserving barrier; expiry or absent processes is not settlement.
- A resolved heartbeat=false is a domain observation distinct from a rejected heartbeat RPC; report that distinction.

**Expected to change:** coordinator-client.ts, project-operation.ts, coordinator.ts and the narrow native keepalive-alarm catch. **May change:** the narrow recovery result/capture handoff and lease-admission consumer if required to carry an origin reference. **Do not change:** lease duration/heartbeat changes, force reset/retirement, public lease tokens or a second coordinator. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Use the parent RPC research: custom prototypes/origin stacks are not guaranteed across workerd. Verify current DO error/retry flags against official Cloudflare error-handling docs, but do not treat provider retryable as permission to replay an admitted mutation. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain the first failure through lease closure

1. Track the first ownership-loss reason and distinguish explicit ownership rejection from transport/storage failure.
2. Preserve primary plus inspection/revoke/settlement/release/completion errors with phases and the existing diagnostic graph; keep exact success reconciliation behavior.
3. Settle owned background cleanup within the current lifetime seam so it neither becomes an unhandled rejection nor vanishes when the response ends.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Preserve coordinator recovery origin evidence

1. Before a false/blocked recovery result loses exception context, retain bounded native origin evidence and an appropriate caller reference through the existing capture contract.
2. Keep successful exact completion authoritative even after a lost response, while retaining why observation/release was uncertain.
3. Exercise the real workerd coordinator boundary and document primary/secondary capture ownership without log-and-rethrow duplication.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 451-A | Heartbeat rejects; revoke also fails | Original transport cause and secondary revoke phase retained; work fenced, no successor admitted. |
| 451-B | Effect action fails; inspectCommitted also fails | Both causes survive; action remains unresolved and is not repeated. |
| 451-C | Ownership check fails; settleEffect rejects | Original ownership cause is not replaced by settlement failure. |
| 451-D | Release reply lost; completion confirms exact token/epoch | Successful reconciliation stays successful; no duplicate effect or false failure. |
| 451-E | Release and completion both reject after checkpoint finalization | Checkpoint completion remains unknown; both causes visible; committed checkpoint not rolled back. |
| 451-F | Recovery/barrier and blocking-storage operation fail | Origin/secondary evidence survives, compute is preserved, admission remains closed after restart. |
| 451-G | Native keepalive refreshWork fails; stale-hold cleanup also fails | Retain original/secondary cause, distinguish expected stale token from transport failure, and never clear a replacement hold. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/ide/coordinator-client.test.ts src/ide/lease-admission.test.ts src/sandbox/coordinator-lease.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/coordinator.runtime.test.ts
```

Use real workerd RPC for remote-field/source-reference claims; unit ports prove state decisions. Reuse existing native lease-settlement proof if that boundary changes, with its configured Docker runner from docs/testing.md. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves one synthetic lease/recovery occurrence with origin/caller correlation, uncertainty and unchanged fence. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/architecture.md` / `docs/code-architecture.md` for diagnostic ownership only; `docs/beta-defect-runbook.md` for lease cause interpretation. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Every named heartbeat/effect/release/completion loss point preserves actual cause and secondary phase.
- [ ] Exact successful reconciliation retains its existing result; ambiguous completion stays fenced.
- [ ] Coordinator false/blocked recovery carries discoverable protected origin evidence.
- [ ] Real RPC proof does not depend on custom Error identity or expose internal lease credentials.
- [ ] No additional mutation, reset, timeout change or duplicate terminal defect is introduced.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

