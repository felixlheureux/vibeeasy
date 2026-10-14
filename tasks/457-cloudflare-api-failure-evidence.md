# Task 457 — Retain Bounded Cloudflare API Failure Evidence

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 456. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Preserve useful Cloudflare HTTP failure details through the existing D1 and publication adapters. One provider HTTP error-envelope boundary across two existing adapters and their narrow failure helpers. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** ProductionDatabase/Publisher → CloudflareD1/CloudflarePublisher request → bounded response parse → canonical phase failure. Reuse existing bounded readers and private diagnostic field projection.

**State, trust and configuration:** Provider response text is untrusted and may contain secrets; selected code/message/status/request identity is protected evidence only. D1 create/publication lost response remains unknown; GET 404 and exact read-only reconciliation keep their existing meaning. No SDK with automatic mutation retries.

**Applicable rule → owner → proof:** Provider boundary + error fidelity → cloudflare-d1.ts/cloudflare-publisher.ts → actual fake-HTTP adapter response plus terminal projection contains selected evidence while public output/side-effect count remain stable. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Preserve useful Cloudflare HTTP failure details through the existing D1 and publication adapters. Current HTTP status and transport labels omit the provider reason/request identity needed to debug configuration and provider failures. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/deployments/cloudflare-d1.ts` — request/boundedJson/transport catch.
- `apps/platform/src/deployments/cloudflare-publisher.ts` — request/json and settings/content inspection catches.
- `apps/platform/src/deployments/production-database.ts` — narrow failure helper and existing reconciliation.
- `apps/platform/src/errors.ts` — existing protected provider fields; reuse.

**Confirmed gap at the planning baseline:** Transport and JSON exceptions are discarded; failed HTTP response bodies are cancelled before selecting provider errors; settings/content verification can turn an exception into a mismatch with no underlying evidence. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Read error envelopes within a bound during collection, cancel/release correctly, and never log full body/request/headers.
- Only selected documented fields may enrich existing diagnostics; do not spread a provider object into VibeEasyError or telemetry.
- Known missing resource, definitive rejection, rate limit and uncertain transport retain current product semantics. No extra verification request or repeat POST solely for diagnostics.

**Expected to change:** cloudflare-d1.ts and cloudflare-publisher.ts. **May change:** their narrow failure helper/owned bounded response reader if needed; reuse the existing redaction contract. **Do not change:** generic provider SDK/framework, new infrastructure, arbitrary provider fields in public contracts, HTTP retry changes. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

The parent's D1 and WfP API references document error envelopes. Verify exact endpoint variants used here, bounded code/message fields and which response/request headers are actually supplied; a missing provider request ID must be reported absent, never synthesized. Provider HTTP status is evidence, not a general proof of mutation non-execution. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve transport and selected HTTP evidence

1. Retain actual fetch/JSON/stream exception as cause at the existing semantic wrapper.
2. On non-success responses, select bounded provider code/message plus status/request identity using documented fields; retain useful text after targeted redaction.
3. Keep a secondary decode/cancel failure separate from the known HTTP failure; truncated or malformed body must not erase status or block the original error.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Cover publisher inspection and existing reconciliation

1. Distinguish a verified settings/content mismatch from inability to inspect; retain the inspection cause before projecting the current result.
2. Exercise both real adapter implementations with controlled HTTP responses and the actual terminal diagnostic mapper.
3. Check D1 create/publication unknown paths still perform only authorized exact reads and never an extra mutation.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 457-A | Fetch rejects with nested transport cause | Cause/phase retained; mutation outcome stays unknown. |
| 457-B | 401/403/429/5xx with provider error envelope | Selected code/message/status/request ID retained privately; credentials and arbitrary fields excluded. |
| 457-C | Invalid/truncated/oversized JSON or body read failure | Known status survives, parse/read cause and partial evidence explicit, bounded collection. |
| 457-D | Expected read-only 404 versus failed create response | Existing absent/unknown distinction preserved; no diagnostic-induced create retry. |
| 457-E | Publication auth binding/content inspection throws | Exception distinguished from verified mismatch; no success-shaped missing evidence. |
| 457-F | Provider error followed by cancellation failure and normal success | Primary not masked; ordinary successful adapters unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/cloudflare-d1.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/cloudflare-publisher.integration.test.ts
```

Controlled transport responses prove VibeEasy parsing/classification; existing provider suites prove actual provider shape. Do not expand cloud scenarios or perform real failed writes during local debugging. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves selected provider evidence from an owned development fixture; existing `test:provider:d1`/`test:provider:wfp` obligations remain explicit when endpoint behavior changes. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/code-architecture.md` and `docs/beta-defect-runbook.md` for retained provider fields; configuration only if a genuinely new bound owner is needed. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Transport, response parsing and selected provider rejection causes remain useful at the terminal boundary.
- [ ] HTTP status/request identity survives secondary decode/cleanup failure with truthful absence/partial markers.
- [ ] No raw request/body/credential data leaks into public or general diagnostic fields.
- [ ] D1/publication mutation counts and exact reconciliation behavior are unchanged.
- [ ] Verified mismatch/absence is distinguishable from failed observation.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

