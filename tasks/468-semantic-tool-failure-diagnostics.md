# Task 468 — Preserve Semantic Tool and Language-Server Failures

**Status:** Complete locally (2026-10-15); matching hosted semantic-tool evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 467. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Named JSON-RPC/sidecar/health/parse loss points retain useful protected cause and phase.
- [x] Ordinary compiler diagnostics and expected path validation remain quiet normal outcomes.
- [x] Real sidecar/native proof connects origin evidence to the authorized semantic operation.
- [x] Generation fencing, result bounds, restart/cleanup and public schemas remain unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-15

Authoritative path: existing code observation application path → sandbox semantic
runtime → private5174 sidecar → pinned language-server JSON-RPC. Source generation,
Project mutation lease/role/process ownership and restart/cleanup policy remain.
One request failure, no automatic command replay, no new public endpoint/schema.
Native first failure must survive later child exit and readiness observation. A
failed health read is an observation failure, not proof that a process died; retain
it if recovery also fails, without changing a successful recovery into a defect.
Expected path errors/compiler diagnostics stay ordinary results. Private response
bounds/deadlines and original primary+cleanup semantics are preserved.

Research: pinned SDK1.0.0 and matching1.0.0 digest shim, language-server6.0.1,
workspace TypeScript5.9.3 fixture. Current official Sandbox reference/1.0 changes
https://developers.cloudflare.com/sandbox/reference/ and
https://developers.cloudflare.com/sandbox/sdk/migrate/changes-in-1-0/ confirm
DurableObject-owned container plus matched helpers. The skill's older0.x command
examples are stale here; actual installed stable1.0.0/image/current docs and repo
native ownership win. No SDK/image/compiler upgrade,0.x bridge or preview port.
Official LSP ResponseError (https://microsoft.github.io/language-server-protocol/)
and exact6.0.1 bundled ResponseError source inspected: numeric code, message and
optional arbitrary data are separate; data/raw message may include source. Exact
package inspected in owned temporary root then removed. Preserve original response
locally as cause; only finite code/method/category/owned explanation and selected
first-party sidecar coordinates cross native HTTP/RPC. Never rely on prototypes.

Sizing: one private semantic error protocol and its two owners, optional small
pure shared semantic projection/type module, existing native fixture and caller
proof. No LSP replacement, architecture/framework, sync/generation/deadline change.
Reuse Auth-session targeted JSON decoder copy to omit raw excerpts while retaining
native type/source frames. First focused owner proof, then one normal local image
build and selected actual sidecar fixture with real pinned language server, then
fresh serial full acceptance. No cloud/deployment. Native resources exact-owned.


Costly experiment record: focused20/20 passed. Question: does the actual pinned
6.0.1 language server return its real JSON-RPC -32601 through this changed image,
and does startup ENOENT survive native health/runtime plus one scoped MCP terminal
record? Cheaper pure/HTTP tests cannot establish native process/HTTP crossings.
Target: normal linux/amd64 Project image and existing semantic-restart fixture,
selected once, no other costly lane running. Build uses the canonical Dockerfile,
no overlay/different SDK. Fixture owns random Sandbox identity and global native
image/container/proxy receipts; finally destroys only owned resources. Normal
local base image remains the documented reusable prerequisite; no cloud/deploy.

Focused milestone1: three existing owners,23/23 cases passed. New cases retain
-32601/method/phase through actual runtime → scope-admitted MCP runner → actual
Telemetry private record/public result, with one terminal capture; real response
read TypeError/EPIPE remains the original object, malformed JSON keeps SyntaxError
and frames without the source excerpt. Health transport/parse/unready distinctions
survive failed role settlement. Existing primary+cleanup, deadlines, generation,
path and normal compiler diagnostics regressions remain green. Cyclic graphs and
invalid/oversized private shapes are bounded, unexpected fields/frames/getters
rejected without execution. Native proof remains pending until executed below.

Native first failure: selected existing io semantic test hit unchanged60000ms;
image4e0b179d77855ad554cd4a6fea22e6add078e518bf621250cd4e77107661b6ef,
2026-10-15 01:16:27. Last known boundary is fixture container creation, first
failing boundary not attributed by old fixture output. Global cleanup verified
3 owned creations/zero residue; exact8fbd879d4c66 andde87c3c8ad21 no longer exist.
Hypothesis: source/setup/native startup stalled, or the combined new phases exceed
the existing budget. No evidence yet supports a timeout/product correction.
Next selected run adds existing fixed nativePhase receipts at mkdir/source write,
install/start/query/negative journey, never source/argv/native output. Sameimage,
selector, serialrunner and60s. Cheaper fake/Node tests cannot locate a native stall.
Predictions: last receipt localizes an unsettled native operation; completed phases
would instead establish budget cost. Do not increase timeout or repeat blindly.

## Completion evidence — local candidate

Implemented first-failure retention at JSON-RPC receive/request/startup/child-exit
and explicit health observation. One shared private semantic projection selects
finite RPC code/method, native code/type and at most2 first-party frames per node,
4 nodes/2 aggregate children. Raw LS message/data/source stay local, graph marked
partial. Decoder rejects extra fields and invalid enum/topology/frame evidence.
The code-owned image copies this module; public semantic DTOs and all original
source/coordination/generation/path/result/response/deadline/restart owners remain.
Diagnostics document-close cleanup retains primary+secondary errors. Existing
startup cleanup aggregation remains; recovery failures retain failed observations
without turning successful restart into a defect. No new emitter/service/SDK.

Research: Microsoft current3.18 base protocol and pinned6.0.1 ResponseError code,
message/data source; SDK1.0.0 native ownership verified. No version/config tuning.
Actual proof is distinguished from supported protocol/type guarantees below.

| Case | Executed owner / observed result |
| --- | --- |
| A | Existing native io semantic fixture uses real pinned TLS6.0.1. Test changes only the owned container's outgoing outline method to an unsupported method; actual LS -32601 survives sidecar HTTP, actual runtime, workspace:read admitted MCP runner, public actionable explanation and actual Telemetry private record. One terminal platform.error; sidecar coordinates retained. No fake LS/prod debug hook. |
| B | Same real container restores image sidecar, temporarily renames its own fixture TypeScript dependency, observes actual ENOENT/startup in health and runtime outcome_unknown; original dependency restored, owned Sandbox destroyed. |
| C | Existing runtime owner injects real rejecting response streams and malformed JSON; original TypeError/EPIPE or sanitized SyntaxError+native frames survive. Health transport/parse/unready distinguish failed observation from explicit unavailable; failed recovery retains both. |
| D | Existing unknown startup+cleanup test retains both actual native uncertainty and owned cleanup refusal; diagnostic request document-close now aggregates primary+secondary rather than masking it. |
| E | Existing diagnostics/source synchronization/current-generation/path/position/bounds cases plus actual native first→second source generation, process exit and actual runtime restart all pass; successful results/normal TypeScript errors emit no defect. |
| F | Bounded cyclic/aggregate, extra-field, oversized-shape, invalid frame and accessor rejection tests pass; arbitrary RPC data/source canary excluded from actual terminal record and MCP result. Ordinary native outline/restart success preserved. |

Native command: `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/io.runtime.test.ts -t 'starts the actual image semantic role'`.
Second selected run passed1/1,24 unrelated tests intentionally not selected;
54.31s test/59.04s total. All native assertions above executed. First60s timeout
cause remains unproven; no product/timeouts/concurrency correction was made. Safe
phase receipts did not provide visible intermediate output in this runner. Removed
those temporary wrappers; retained the actual negative assertions only in the io
caller (other lease fixture retains original positive-only path). Cleanup verified
3 owned creations/zero residue on both runs. Canonical normal image build passed,
manifest4e0b179d77855ad554cd4a6fea22e6add078e518bf621250cd4e77107661b6ef.
Reusable documented base image intentionally remains; no debug container/tag/probe.

Clean focused command: three specified unit owners23/23, Platform tsc passed,
architecture316 files passed, docs passed. Fresh final full gate follows below.
Costly final gate question: does the coherent clean candidate preserve all local
repository contracts after focused+actual native proof? Task mandates fresh
`corepack pnpm check`, no cheaper owner proves the aggregate. Run serially after
native cleanup with existing32-task/Turbo worker limits, own temporary log; no
cloud, no deployment. Native evidence is not hosted ingestion.470 owns matching
synthetic native/tool/private record retrieval on the serving revision. Runbook
adds stage lookup and partial evidence meaning; no public contract change.

Before→after at actual native output: unavailable generic language_server_request_failed
now retains JSON-RPC -32601, semantic.sidecar.lsp.response, first-party source
coordinates and 'Language server does not support the semantic request method'.
No raw method parameters/LS message/data/Project source enter terminal diagnostics.


Final fresh `corepack pnpm check`:32/32 successful,0 cached,3m53.77s.
Clean focused23/23 passed after temporary probe removal; original native scenario
and image-source mechanisms unchanged. Debug review found no tracked/untracked
scratch, bypass, trace or config change outside the declared implementation/docs/
fixtures. Owned logs removed after recording; reusable local base image retained
as documented. No cloud work/deployment; no hosted ingestion claim. Next469.
