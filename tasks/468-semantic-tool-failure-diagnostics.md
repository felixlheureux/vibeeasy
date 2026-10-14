# Task 468 — Preserve Semantic Tool and Language-Server Failures

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 467. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain useful semantic-tool failures across the language-server, sidecar and runtime boundary. One semantic observation protocol; no language-service or editing redesign. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** workspace code outline/diagnostics/definition/references → CloudflareCodeIntelligenceRuntime → outline-server.mjs → language-server JSON-RPC. Reuse current bounded failure categories, native source capture and startup cleanup aggregation.

**State, trust and configuration:** Source generation, path confinement and semantic process ownership remain authoritative. Ordinary TypeScript diagnostic results are customer output, not platform errors. A failed health read is not proof of a specific process defect. Preserve existing restart/cleanup policy and all semantic response/time/size owners.

**Applicable rule → owner → proof:** Error fidelity + native protocol → code-intelligence.ts/outline-server.mjs → real sidecar response/runtime error retains safe code/phase/cause without source snippets or arbitrary JSON-RPC data. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain useful semantic-tool failures across the language-server, sidecar and runtime boundary. The source audit found another upstream loss path outside ordinary workspace.exec: the sidecar replaces JSON-RPC errors, and health/response parsing can discard the reason before terminal capture. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`agent-interface.md`](../docs/agent-interface.md), [`configuration.md`](../docs/configuration.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/sandbox/code-intelligence.ts` — healthy(), semanticQueryFailure(), ready() and public semantic observations.
- `apps/platform/semantic/outline-server.mjs` — receive(), startup failure, request catch and failureCategory().
- `apps/platform/src/sandbox/code-intelligence.test.ts` / `semantic-diagnostics.test.ts` / `semantic-synchronization.test.ts` — existing regressions.
- `apps/platform/Dockerfile` — pinned language-server executable/image dependency; inspect exact version.

**Confirmed gap at the planning baseline:** JSON-RPC message.error becomes language_server_request_failed without selected code/reason; startup/request failure can become semantic_sync_failed. Healthy() catches everything into false; semanticQueryFailure drops bounded-response parsing failure. Existing primary+cleanup aggregation in ready() is already correct and must be retained. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep current public schema/source generation/path and result limits; no source or language-server request/response data in general telemetry.
- Select safe JSON-RPC code and bounded redacted explanation at the actual sidecar owner; never promote arbitrary error.data or source diagnostics into control metadata.
- An expected language diagnostic is not a Sentry defect; infrastructure/sidecar failures need protected evidence.
- Do not change restart readiness/timeouts to hide the loss; failed cleanup cannot replace the preserved original.

**Expected to change:** code-intelligence.ts and outline-server.mjs. **May change:** a small existing private semantic diagnostic type/projection and native fixture. **Do not change:** LSP implementation replacement, new sidecar/service, compiler upgrade, source sync policy or timeout increase. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Read the official Microsoft LSP JSON-RPC response-error contract and pinned typescript-language-server source/image version. Error code/message/data have different trust; only selected bounded evidence belongs in diagnostics. Verify actual native/HTTP/RPC crossing, not custom Error prototype preservation. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve semantic origin before category projection

1. Keep the first sidecar/startup/request error internally and select safe JSON-RPC code/phase instead of replacing it with semantic_sync_failed.
2. Retain bounded parse/read/health-observation failures alongside the public semantic category; explicit unavailable evidence must be distinguishable from a failed observation.
3. Reuse source capture/reference where the original stack cannot cross process/HTTP/RPC; do not expose a new public diagnostic endpoint.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove sidecar-to-tool evidence

1. Exercise startup rejection, JSON-RPC failure and malformed sidecar response through existing real semantic fixture paths.
2. Preserve current generation fences and cleanup aggregation with concurrent source change and restart cases.
3. Inspect actual authorized tool result/private record for useful reason and one terminal capture, while normal TypeScript diagnostics remain ordinary output.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 468-A | Language-server JSON-RPC error | Selected safe code/phase/cause preserved; arbitrary data/source omitted. |
| 468-B | Startup fails then /health is observed | Original startup evidence retained; no generic unexplained false-only result. |
| 468-C | Health/semantic error response read or parse rejects | Observation cause retained, category/partial evidence truthful. |
| 468-D | Semantic request fails then cleanup fails | Existing primary+cleanup model retained with both actual reasons. |
| 468-E | Source generation changes, expected invalid path and normal diagnostics | Current fences/validation/results unchanged; no defect reporting for expected source diagnostics. |
| 468-F | Oversized/cyclic/untrusted diagnostic and ordinary success | Bounds and secret/source exclusion hold; successful semantic operations unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/code-intelligence.test.ts src/sandbox/semantic-diagnostics.test.ts src/sandbox/semantic-synchronization.test.ts
```

Use existing native semantic process fixture when claiming real sidecar behavior; locate its actual native runner/selector from docs/testing.md and the import graph. A fake semanticQueryFailure response alone is not language-server proof. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance includes one actual synthetic semantic-tool infrastructure failure through the native source/caller path, not an ordinary TypeScript compilation error. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` for semantic stage lookup; agent-interface only if safe explanation behavior changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Named JSON-RPC/sidecar/health/parse loss points retain useful protected cause and phase.
- [ ] Ordinary compiler diagnostics and expected path validation remain quiet normal outcomes.
- [ ] Real sidecar/native proof connects origin evidence to the authorized semantic operation.
- [ ] Generation fencing, result bounds, restart/cleanup and public schemas remain unchanged.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

