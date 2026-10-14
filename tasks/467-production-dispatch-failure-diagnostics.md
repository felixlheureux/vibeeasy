# Task 467 — Expose Production Dispatch Failure Stages

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 466. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make production routing failures diagnosable without coupling Dispatch to the control plane. One tiny serving-plane catch/log/response boundary and generated logging settings if missing. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Production hostname → shared Project/route parser → KV get → exact dispatch namespace worker.fetch. Reuse canonical routing contract and existing protected Worker log destination; no Platform/Auth/DB call.

**State, trust and configuration:** KV route is serving projection, not deployment business truth. Keep one KV read and current TTL, exact immutable candidate and no latest fallback. Customer worker response/exception is untrusted; distinguish routing infrastructure from application behavior without dumping customer output.

**Applicable rule → owner → proof:** Tiny Dispatch + protected evidence → apps/dispatch/src/index.ts → actual handler output/log identifies phase and safe correlation while old route/fail-closed behavior remains intact. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make production routing failures diagnosable without coupling Dispatch to the control plane. The current catch logs the same literal for KV, route validation and dispatch failure, so operators cannot locate the failing stage. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), [`platform-infrastructure.md`](../docs/platform-infrastructure.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/dispatch/src/index.ts` — hostname/KV/route/dispatch catch.
- `apps/dispatch/scripts/wrangler-config.ts` / `wrangler.jsonc` — actual log settings generation.
- `apps/dispatch/tests/index.test.ts` — route/fail-closed tests.
- `packages/contracts` production route parsing/naming exports — existing strict semantic owner.

**Confirmed gap at the planning baseline:** Every exception becomes the literal production_route_unavailable, with no stage, cause classification or reference. The generated config must be checked for an actual searchable protected log destination, not assumed from console.error. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Dispatch remains independent of PostgreSQL, Auth, Platform, Sandbox and Sentry provisioning; no control-plane fetch to report an error.
- Keep one KV get, strict route parsing, exact candidate dispatch, current TTL and old-release availability. No retry/fallback routing.
- Log a bounded structured first-party phase/type/reason/reference plus safe owned Project context. Selected trusted provider details may be preserved; arbitrary customer exception text/body/headers/source are not safe by default.
- Expected invalid host/missing route and application HTTP responses are not automatically platform defects; distinguish customer execution from VibeEasy routing failure.
- If original customer detail is deliberately unavailable, say which boundary/phase failed and that detail was omitted; do not pretend a generic wrapper is the root cause.

**Expected to change:** Dispatch index.ts and focused tests. **May change:** existing generated Worker logging configuration with invocation URLs disabled if needed for searchable custom records. **Do not change:** new dependency service/DB/Sentry project, route cache, new routing state, customer-app instrumentation, generic cross-app error framework. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Recheck Workers for Platforms dispatch failure behavior and Workers Logs settings/source-map limitations. Verify which exception fields belong to platform/runtime versus arbitrary User Worker code. Runtime-terminated requests may require provider outcome evidence; do not claim JavaScript catch can handle CPU/OOM termination. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain safe phase-specific dispatch evidence

1. Track hostname/route read/route validation/candidate lookup/customer fetch phase through the existing single request path.
2. At the accountable catch, project bounded known-safe evidence and a reference; preserve useful provider/native cause only where its provenance is established.
3. Return existing fail-closed status/body with safe correlation when appropriate; no raw provider/customer details in the public application response.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove serving independence and searchable configuration

1. Exercise KV rejection, malformed route, missing exact candidate and customer execution failure separately; assert stage/type/reference and absence of request/content canaries.
2. Verify ordinary 404, customer response and successful streaming remain unchanged; a sink throw must not change the chosen product response.
3. Check generated deployment logging settings and current diagnostic lookup/runbook; use existing custom logs with invocation URLs off, then hand actual ingestion proof to final acceptance.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 467-A | KV get rejects | Protected routing-read cause/phase/reference; one KV call, safe 502. |
| 467-B | Malformed/cross-Project route | Owned validation reason, fail closed, no fallback or provider call. |
| 467-C | Exact candidate lookup/fetch throws | Distinguish platform dispatch from customer execution stage; retain safe provenance or explicit omitted detail. |
| 467-D | Customer 4xx/5xx response and missing route/invalid host | Pass through application response or existing 404; no fabricated platform defect. |
| 467-E | Log sink throws; response streams; ordinary success | Product serving unchanged, no extra dependency/request or body buffering. |
| 467-F | Customer source/credential/query canary in exception | No raw sensitive detail; useful first-party stage/reference still visible. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/dispatch exec vitest run --config vitest.config.ts tests/index.test.ts
```

Verify the exact package filter from the current package manifest before execution; use the existing Dispatch unit runner. Local handler tests prove failure routing, not actual Workers Logs retention. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance retrieves a synthetic Dispatch-origin structured log on the exact serving revision and proves production routing needs no control-plane availability. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md`, `docs/architecture.md` and `docs/configuration.md` only for the implemented tiny diagnostic/log setting contract. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Distinct KV/route/candidate/customer-execution failure stages are visible with safe correlation.
- [ ] Useful owned/provider evidence is preserved where trusted; sensitive customer details are explicitly omitted.
- [ ] One-read/exact-route/fail-closed behavior and control-plane independence remain intact.
- [ ] Expected missing route/application responses stay truthful and do not create platform noise.
- [ ] Generated logging configuration and final hosted lookup have an explicit owner; console emission is not claimed as ingestion.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

