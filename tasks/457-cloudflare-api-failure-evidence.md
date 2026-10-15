# Task 457 — Retain Bounded Cloudflare API Failure Evidence

**Status:** Complete locally (2026-10-14); matching hosted retrieval remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 456. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Transport, response parsing and selected provider rejection causes remain useful at the terminal boundary.
- [x] HTTP status/request identity survives secondary decode/cleanup failure with truthful absence/partial markers.
- [x] No raw request/body/credential data leaks into public or general diagnostic fields.
- [x] D1/publication mutation counts and exact reconciliation behavior are unchanged.
- [x] Verified mismatch/absence is distinguishable from failed observation.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: existing D1/publication REST adapters and their domain failure
helpers. Reuse canonical bounded private error projection/redaction, not a new
SDK or telemetry owner. PostgreSQL claims and one admitted publication mutation
stay authoritative; no new request, retry, credential projection or cloud write.
Read-only exact 404 remains absence; transport/inspection uncertainty cannot
become a verified mismatch or replay permission. Provider JSON/header fields are
untrusted data; select code/message and documented Ray response identity only,
redact all known tokens/managed-app secrets, bound collection before parsing and
retain HTTP primary plus read/decode/cancel secondary. Existing 64 KiB D1 and
256 KiB publication control limits stay with their owning adapters. One private
Cloudflare response seam across those two adapters passes the sizing gate.

Research: native fetch/Streams under the existing Platform compatibility date;
no provider SDK/version upgrade. Checked official [D1 create](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/),
[WfP upload](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/subresources/scripts/methods/update/),
[script settings](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/subresources/scripts/subresources/settings/methods/get/),
[HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
and [Ray IDs](https://developers.cloudflare.com/fundamentals/reference/cloudflare-ray-id/).
Endpoints document errors[].code/message and extra source/documentation fields;
only code/message are selected. Cf-Ray is a documented response identity, not a
promise that every API/error response supplies it; absent identity remains
explicit, never synthesized. Endpoint/method/reconciliation behavior is unchanged,
so local controlled Responses prove this parsing change; actual hosted retrieval
remains 470, and no real failed mutation is needed or authorized for debugging.

Experiment: controlled real Response/Streams through CloudflareD1, followed by
the existing publisher integration owner using isolated real PostgreSQL and
narrow HTTP fixtures. Assert the terminal private projection, public exclusion
and exact mutation counts. Run those focused owners serially, then fresh full
acceptance for the final candidate. Fixture teardown owns exact databases/clients;
no concurrent costly native/integration/full suites (human contention reminder).

Focused diagnosis: D1 25/25 passed. Publisher 4/5 passed; the failed new settings
assertion expected Zod text, but the actual canonical graph correctly marks
Zod's message accessor unsupported. Hypothesis confirmed by actual retained
`ZodError`/partial marker, not a lost HTTP fetch. Add an owned explanation at
settings-contract validation while retaining the original Zod cause; no getter
invocation, raw issues/input dump, semantic mismatch fallback or timeout change.
Multipart inspection, all provider status/transport variants and unchanged three
success/mismatch journeys already passed; rerun the exact focused owner after
this coherent correction. All fixture PostgreSQL cleanup settled.

## Final-candidate validation record

D1 owner passes 27/27, including actual nested transport, status/envelope/read/
cancel failures and byte/count/text truncation proof. Publisher PostgreSQL owner
passes 5/5 journeys, including eight independent upload failure variants, actual
multipart/settings/metadata inspection rejection and retained verified mismatch,
plus all three existing success/DB/Accounts/credential journeys. TypeScript and
focused Biome/architecture/docs pass. No probes, bypasses, timeout changes or
unsettled owned fixture resource remains. Run fresh `corepack pnpm check` once
for this credible candidate: focused tests cannot establish repository-wide
compatibility of the narrow helpers; preserve Turbo's cache:false/concurrency:1,
no overlapping expensive suite, local-only fixtures and exact existing teardown.
The task-owned scratch gate log is removed after recording bounded evidence.

Final review found that masking a known opaque token after the canonical graph
budget could leave a truncated token fragment in a multibyte stack. Add a small
optional known-secret input to the existing private text/graph projector so it
redacts bounded input before byte truncation; default callers remain unchanged.
Actual D1 transport regression covers this boundary. Candidate content now uses
the same private Cloudflare byte reader as control JSON, so content read/cancel
secondary evidence is retained too; artifact/publication business readers are
unchanged. These are tightly coupled trust/response seams, not a new serializer,
provider framework or endpoint change. Validate affected projector and adapters
before the full gate; no broad acceptance has been attempted yet.

Final exact-candidate proof: D1 28/28 plus the affected canonical errors owner
20/20 passed. Publisher owner 5/5 passed again after shared content-reader and
pre-budget secret corrections (0.273 s execution, isolated PostgreSQL teardown).
TypeScript/architecture/docs are clean; ordinary successful adapters and existing
three full mapping/credential/mismatch journeys remain intact. No debug probe or
temporary configuration was introduced. Final full-gate question/scope/cleanup
above remains applicable to this corrected exact candidate; execute it serially
now, with no cloud/provider suite or simultaneous native work.

## Case ledger — final local candidate

**D:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/cloudflare-d1.test.ts src/errors.test.ts` — 28 D1 cases + 20 affected error cases passed.

**P:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/cloudflare-publisher.integration.test.ts` — 5/5 journeys passed with isolated real PostgreSQL (0.273 s execution).

| Case | Exact owning proof within D/P | Actual retained evidence and product outcome |
| --- | --- | --- |
| 457-A | D `retains nested transport evidence and redacts a known bare token without replaying create`; P `preserves publisher transport/HTTP/partial/cleanup evidence without another upload` | Distinct fetch/handshake/socket causes and ECONNRESET survive with phase; known bare account/managed-app secrets disappear. One POST/PUT, existing inspect-first/unknown outcome. Passed. |
| 457-B | D `retains selected HTTP %s reason/status/Ray identity without provider payloads` (401/403/429/503); P upload journey's same statuses | Selected D1 code 7500/publication code 10021 and distinctive permission/authorization explanation remain beside HTTP status and supplied Ray ID. Arbitrary source/documentation/result/body fields and credentials excluded. Rate-limit class and unknown publication outcome unchanged. Passed. |
| 457-C | D partial response variants, invalid success-envelope framing, bounded explanations and multibyte opaque-secret cases; P malformed/oversized/control/content read paths | Known HTTP 503 or 200 survives. Parse/read/limit/cancel phases and explicit missing identity/text/graph/reason truncation survive; malformed body/source canaries absent. Reads bounded before buffering/parsing; known secrets masked before graph truncation. Passed. |
| 457-D | D `preserves exact read 404 absence and keeps create 404 failure without extra mutation`; P retained three full mapping journeys' exact 404/script:null checks | GET absence stays absence, failed create stays failed/unknown; exact GET/POST counts and one admitted existing upload path preserved. No new verification or mutation solely for diagnostics. Passed. |
| 457-E | P `distinguishes failed multipart/settings observation from a verified mismatch with read-only requests`; retained full mapping/Accounts journeys | Actual multipart parser error and invalid settings/metadata explanations remain unknown with original cause/partial Zod evidence. Valid metadata lacking assets and actual auth/DB/content mismatches remain mismatch. All inspection requests are GET. Passed. |
| 457-F | D cleanup variant; P upload cleanup variant and candidate-content read/cleanup variants; all retained success journeys | Primary HTTP/byte-limit evidence remains alongside distinct cancel rejection; no cancellation masks the primary. Ordinary asset/module/DB/Accounts/credential mapping still succeeds and no extra PUT occurs. Passed. |

Changed-boundary example: before, a 403 produced only
`production_database_http_403`; after, the actual adapter's terminal private
projection contains `Cloudflare API returned HTTP 403`, selected
`owned D1 permission denied [REDACTED]`/code 7500, HTTP status 403 and the supplied
Ray identity. An independent body/cancel failure keeps HTTP status and separate
read/cleanup causes rather than replacing that result. Missing identity is
explicit, not synthesized; long selected text/reason lists mark omission.
The fixtures execute the origin and canonical terminal projector, not capture-call
spies; no new capture owner/sink/event was introduced. Existing caller telemetry
owns occurrence capture. Hosted ingestion/retrieval remains 470, not local proof.

## Completion report — 2026-10-14

Implemented: one private bounded Cloudflare JSON/content response reader and
selected HTTP evidence through existing D1/publication failure helpers. Nested
transport/read/parse/cancel causes survive; malformed inspection remains unknown,
while verified mismatch and exact missing-resource observations are unchanged.
All acceptance checks map to the 457-A–F ledger above.

Engineering evidence:
- authoritative path reused: CloudflareD1/CloudflareProductionPublisher → existing domain failure classes → canonical private projection; no new capture owner, SDK or public DTO.
- invariants/atomicity/concurrency model: existing D1 claim/publication intent and one admitted mutation unchanged; diagnostic handling performs no extra fetch, create or upload and grants no replay certainty.
- config/constant ownership: existing 64/256 KiB control bounds and content module/framing limit; private four-reason/2 KiB explanation caps, explicit omission and original signal budget for reads/cleanup; no new knob or timeout increase.
- applicable contract/developer rules and proof: real controlled Response/Streams and canonical terminal graph via actual adapters; publisher fixtures use isolated real PostgreSQL; all existing mapping/auth/DB/mismatch journeys remain.
- shortcuts explicitly avoided: raw body/header/provider-object dumps, blanket cause replacement, arbitrary getter invocation, generic provider framework, retry changes or actual failed cloud writes.

Research: official exact endpoint/error-envelope, script settings, Cf-Ray/Ray-ID
sources and implementation consequences are recorded before implementation.
Only documented code/message and supplied validated identity are selected; HTTP
status never establishes non-execution. No endpoint/method/media/binding behavior
or dependency version changed.

Tests: D1 28/28; affected canonical errors 20/20; publisher integration 5/5;
TypeScript, focused Biome, architecture and docs checks passed. Fresh
`corepack pnpm check`: 32/32 tasks, zero cached, 3m51.639s. CI is manual-only;
a push does not prove CI execution.

Failure/recovery evidence: six ledger rows passed. Distinctive nested causes,
HTTP 401/403/429/503 and successful-status protocol failure survive with selected
fields; partial/read/cancel and Unicode truncation cases are explicit and bounded.
Known opaque secrets are masked before graph byte truncation. GET 404/script:null,
verified auth/DB/content mismatch and normal success remain; exact mutation
counts and read-only inspection are asserted.

Provider/cloud/AX evidence: controlled HTTP with local PostgreSQL only; no
provider resource, real D1/WfP mutation or deployment. Matching hosted retrieval
belongs to 470. Existing explicit provider suites remain separate obligations
when endpoint behavior changes; no cloud proof is claimed here.

Docs impact: architecture, configuration and defect runbook describe selected
provider evidence, pre-budget redaction, truthful partial state and unchanged
recovery semantics; queue and 449 carry completion.

Deviations from task: a small optional known-secret argument to the existing
private projector/redactor was necessary to prevent opaque token fragments from
surviving graph truncation. Default callers remain unchanged; actual D1 transport
and the existing error owner prove it. Candidate content shares the same
provider-private reader, preserving its secondary cleanup evidence.

Follow-ups intentionally not done: hosted retrieval/deployment (470), adjacent
health/reconciliation/public-error work (458 onward), dependency/provider
upgrades and new telemetry infrastructure.

Debug residues: no temporary probes, bypasses, diagnostic config or unsettled
fixture resources. Exact local PostgreSQL clients/fixtures closed through existing
teardown; task gate scratch log removed after retaining bounded evidence here.
