# Task 442 — Preserve Full Bounded Private Error Evidence

**Status:** Complete locally — 2026-10-13. Fresh repository gate32/32, zero cached; hosted retrieval remains448. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **Next:** [443](443-native-error-propagation.md).

## Task-size gate / goal

One outcome: existing private capture and pnpm diagnose retain and render the actual cause chain. Two milestones, existing error/capture and diagnostic-consumer boundaries; one reviewable 30–90 minute change. Split if more than roughly 8–10 implementation files or independent behavior is required.

## Engineering-quality gate

**A/B:** apps/platform/src/errors.ts → observability.ts Telemetry.capture → existing console sink → scripts/diagnose/{types,model,render}.ts. Reuse current redaction, correlation, capture identity and CLI; no new logger/service/package.
**C:** the thrown object is authoritative; do not mutate it or replace it when serialization fails. Cycle/depth/byte limits bound traversal. Distinct repeated Error types are not duplicate causes. Share correlation within the logical occurrence, not across unrelated requests.
**D:** useful diagnostics survive targeted redaction. No arbitrary object spreading or getter execution. Preserve safe code/status/syscall/provider request identity from Error-like records; omit bodies, headers, credentials and uncontrolled object graphs.
**E/F:** use native Error logging plus explicit serializable chain fields because sink rendering differs. Existing local log bounds are the starting owners; named serializer limits remain internal code, public bounds belong to 445, runtime budgets remain config. No timeout changes.
**G:** capture owner → actual sink payload and independent-failure tests; diagnose parser/render → fixture of the emitted shape; safe error projection → secret canaries and positive diagnostic assertions. UI/Form not applicable.

## Required context / starting map

Read AGENTS.md, docs/{README,code-architecture,configuration,debugging,testing}.md, parent 441 and TEMPLATE.md. Inspect errors/observability and their tests, scripts/diagnose and its tests. Current privateException retains Error.cause but loses AggregateError/non-Error fields; rootCause is only two levels deep; render hides it when names match.

## Locked scope / implementation

### Milestone 1 — preserve evidence at the current capture owner

Use one bounded private projection retaining message/type/stack, serializable operational error fields, ordered causes and aggregate children, with explicit truncation/redaction markers. Keep originals intact. Merge diagnostic context along the chain with deterministic precedence rather than stopping at the first attached context.

Keep logging failures from suppressing the independent Sentry attempt or replacing the product error. Emit bounded nonrecursive delivery-failure metadata to the surviving sink where possible. Keep emission/queued/delivered meaning distinct; do not promise searchable persistence from a console call. Preserve capture-once correlation when wrappers retain the same cause. Do not blindly serialize arbitrary SDK objects.

### Milestone 2 — carry the same evidence through diagnose

Update the existing CLI parser/types/render to consume the actual emitted projection, while accepting retained old log shapes. Show every distinct cause even if all have type Error. Derive the deepest retained cause truthfully and show truncation; never label an arbitrary second wrapper the root. Keep JSON and human output coherent and bounded, with one redaction pass per output boundary that does not remove nonsecret content again.

## Verification / failure recovery

Use the current unit runner: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/errors.test.ts src/observability.test.ts. Use the verified root vitest.root.config.ts runner for tests/diagnose.test.ts and tests/diagnose-cloudflare-adapter.test.ts as specified below; do not invent a parallel harness. Cover a four-level same-type chain, AggregateError, plain provider error record, cycle, huge/malformed field, secret canary and throwing sink. Assert useful messages remain, not only that secrets vanish.

Focused checks → affected type/architecture/docs → fresh corepack pnpm check. 448 owns hosted retention/query proof. Update implemented diagnostic sections in architecture/code-architecture and the CLI runbook; distinguish current versus queued behavior.


## Exact owner decisions and ordered work

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected implementation owners are errors.ts (getDiagnosticContext / targeted redaction), observability.ts (privateException / Telemetry.capture / console sink) and scripts/diagnose/{types,model,render}.ts. Locate these symbols on the current branch; tests/docs may change with them. Sentry adapters, public DTOs and native RPC changes belong to later children.

Before milestone 1, write down a private projection example and its limits. Reuse current local limits where adequate; explain any adjustment. Represent cause order and aggregate parent/child relationships explicitly, including repeated Error names and shared/cyclic objects. Keep legacy flattened fields only where actual consumers need them; derive them from the same projection. Do not build two conflicting definitions of root cause.

1. Traverse selected own data descriptors safely. Do not spread objects, invoke arbitrary getters/toJSON, follow prototypes of unknown records or rely on instanceof for every error. Preserve known message/name/stack and primitive code/status/errno/syscall/provider-request fields after targeted redaction; do not include request/response/config objects.
2. Define deterministic context precedence: trusted current request/operation/Project identity cannot be overridden by a nested exception record; preserve the nearest semantic phase and deeper provider-specific evidence without silently discarding either. Document the merge order and collision behavior.
3. Keep the original thrown object unchanged. Project a copy for a sink. Distinguish a sensitive field omitted by policy, a graph cycle, a truncation limit and an unsupported value; none means “no failure”.
4. Preserve capture-once for the same occurrence through semantic wrappers without globally deduplicating unrelated equal messages. Separate independent log and Sentry attempts. If both fail, return/throw the same product result and do not recursively invoke capture to report its own failure.
5. Feed a fixture of the **actual emitted structured record** into the current diagnose parser. Update JSON and text together. Retained legacy records remain readable; missing old chain fields mean incomplete evidence, not a fabricated complete chain.
6. Remove the same-type render suppression. A chain ending because of a bound is labelled incomplete/deepest retained; an aggregate displays its branches rather than arbitrarily declaring the first child the only root.

Milestone 1 exits only when the emitted projection and independent-sink cases below pass. Milestone 2 exits when the exact same record survives parse and both renderers.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 442-A | Four nested Error instances with four different nonsecret messages, plus two contexts | All four retained in order in console projection and diagnose JSON/text; deepest cause visible despite identical types; documented context precedence; original objects unchanged |
| 442-B | AggregateError with a cause, two distinct children and one repeated/shared child | Parent/child association retained; distinct failures not collapsed by type/message; shared object/cycle terminates with an explicit marker |
| 442-C | Plain provider-style record with safe primitive code/status/syscall/request ID, opaque nested response and a throwing getter | Safe data retained; opaque payload excluded; getter not executed; capture does not throw or invent an Error stack |
| 442-D | Deep chain, large aggregate, oversized Unicode message/stack and malformed fields | Named node/depth/fanout/byte bounds enforced during projection; complete valid output within total bound; truncation reason visible; no unbounded intermediate traversal |
| 442-E | Useful cause with bearer/basic credentials, token/secret assignment, signed query and private-key canaries in message/stack/selected context | Canary values absent across serialized sink and both CLI outputs; nearby nonsecret cause, code and phase still present |
| 442-F | Console throws; then Sentry rejects/throws; then both fail | Independent attempt still occurs where applicable; original product result/cause unchanged; bounded fallback with no recursive reporting; no invented delivered status |
| 442-G | Same object observed through two wrappers versus two simultaneous occurrences with identical messages | One occurrence identity reused where owned; separate occurrences retain distinct identity/context; capture count measured; untrusted serialized ID cannot silence an unrelated failure |
| 442-H | Actual new record and retained historical flat/nested records passed through CLI parser/render | Human and JSON output agree on available facts; old record still useful; absent/truncated deep cause not reported as a complete root |

These are semantic cases, not eight required new test files. Update the existing fixtures and combine compatible cases.

## Exact focused proof and required handoff

From repository root, the verified current runners are:

~~~sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/errors.test.ts src/observability.test.ts
corepack pnpm exec vitest run --config vitest.root.config.ts tests/diagnose.test.ts tests/diagnose-cloudflare-adapter.test.ts
~~~

Confirm selectors still discover tests after any necessary refactor. Do not bypass the real parser with a separately constructed “equivalent” report. Report new-record JSON/text samples, exact retained/dropped fields, all limits/owners and sink-attempt results. Map 442-A–H to the six criteria and name the projection/capture exports consumed by 443–447. Hosted searchability remains 448 evidence, not a claim from this task.

## Acceptance criteria

- [x] Original thrown objects and all retained cause/aggregate evidence survive with bounded explicit truncation. **Proof: 442-A/B/D.**
- [x] Operational context and provider codes/statuses remain useful; secrets and payload dumps are excluded. **Proof: 442-A/C/E.**
- [x] Same-type/deep causes display correctly in actual diagnose JSON/text, including old log compatibility. **Proof: 442-A/B/H.**
- [x] Console failure does not suppress an independent capture attempt or change the product result. **Proof: 442-F.**
- [x] Capture identity and delivery status remain honest across wrappers, retries and concurrent requests. **Proof: 442-F/G.**
- [x] Focused positive/negative proof, fresh deterministic gate and implemented docs pass. **Proof: 442-A–H.**

## Stop / completion

Stop at private capture/CLI fidelity. No native RPC protocol, Sentry policy or public DTO expansion. Use TEMPLATE completion report, including exact retained/dropped fields, config owner, sink failure evidence, tests, hosted gaps and debug residues.



## Implementation evidence — 2026-10-13

Implemented: the current `errors.ts → Telemetry.capture → console → diagnose` path
now retains one versioned `exception.evidence` graph and derives native Error copies
and legacy flat fields from it. `projectPrivateError`, `privateDiagnosticText`,
`PRIVATE_ERROR_LIMITS`, `OPERATIONAL_ERROR_FIELDS`, `PrivateErrorEvidence` and
`diagnosticData` are the existing-boundary exports available to443–447. No new
logger, package, sink, protocol or public DTO was introduced.

Engineering evidence:
- Authority: the original thrown object; capture copies selected evidence without
  changing its message, cause, stack or aggregate members. Node IDs and explicit
  parent/relation/index edges preserve branch order. Repeated object references
  terminate with `shared_or_cycle` plus the earlier node reference.
- Context: merge nearest attached semantic context first; fill absent fields from
  deeper causes. Current trusted Telemetry request/Project identity wins over the
  merged attached context. Each node also retains its own selected phase/provider
  evidence, so an outer `workspace.restore` phase does not erase inner `connect`.
- Bounds: `errors.ts` owns depth8, nodes32 (including markers), fanout8, escaped
  UTF-8 text16KiB and total graph64KiB. A conservative 768-byte structural reserve
  per possible node (24KiB total) covers selected keys, numeric values and markers.
  Traversal visits only selected own descriptors and fixed array indices, never
  arbitrary SDK getters/toJSON, payload objects or enumerable object graphs.
- Safe retained primitives: code/status/statusCode/errno/syscall/requestId/request_id,
  provider_request_id/provider/provider_operation/operation/phase; original
  message/type/stack, ordered causes and aggregate branches. Unselected payload
  fields are explicitly omitted by policy; malformed/accessor/cycle/bound markers
  distinguish unavailable evidence. Unknown records never get an invented stack.
- Capture identity: request-family WeakMap by retained object identity, including
  deep semantic wrappers. Independent requestTelemetry owners have separate maps;
  equal text or serialized error_id cannot deduplicate occurrences. No public ID
  is returned before console acceptance; SDK attempts are independent, without a
  claim of ingestion/delivery. Retrying a failed console emission remains possible.
- Failure isolation: console failure still attempts the defect callback; sync or
  async callback failure yields one bounded fallback on the console where possible.
  Both sinks failing never recursively captures or changes the application result.
  Span instrumentation also preserves successful results and original failures.
- Public contracts, durable operations, retry/unknown semantics, runtime budgets,
  database/provider mutations and UI/Form behavior remain outside this change.

Research: checked the official [V8 stack-trace API](https://v8.dev/docs/stack-trace-api)
and the running Node24 intrinsic descriptor. V8 documents lazy native stack
formatting. The pinned local runtime exposes the same native stack getter across
Errors; capture recognizes only that accessor on native Errors after checking
name/message data descriptors, and rejects arbitrary accessors. Ordinary stack
data properties remain supported. No provider API or dependency upgrade.

### Case-to-criterion evidence

| Case | Existing test owner / observed assertions | Acceptance criteria |
| --- | --- | --- |
|442-A|`observability.test.ts`, four same-type messages in console and actual serialized record → buildDiagnosticReport → JSON/text; deepest socket reason; trusted Project and nearest phase, deeper provider and per-node phase; original chain unchanged|1,2,3,6|
|442-B|Same file, aggregate cause + two distinct children + shared child and back-cycle; parent/index/ref assertions, both renderers and no arbitrary root|1,3,6|
|442-C|Same file, provider data record retains EACCES/503/errno/connect/request ID; throwing stack/cause/toJSON never called; opaque response absent and native stack absent|2,6|
|442-D|Same file, 100-level chain, oversized Unicode/control characters, 1,000-child aggregate, dense32-node selected-field graph, malformed fields; explicit depth/fanout/node/byte markers and encoded graph/text bounds|1,6|
|442-E|Same file, bearer/basic/assignment/signed-query/private-key/context canaries absent in serialized sink and JSON/text; disk unavailable/EIO/restore remain|2,6|
|442-F|Same file, independently measured console/defect/fallback calls, sync + async rejection, both sinks failing, successful span result and identical original rejected Error; no delivered claim|4,5,6|
|442-G|Same file, deep wrappers reuse one emitted identity; separate request owners and forged IDs produce three measured events with distinct current contexts|5,6|
|442-H|Actual emitted JSON round trip in442-A/B; `tests/diagnose.test.ts` retains flat same-type and nested historical records, explicitly unknown completeness; malformed graph rejected and bounded|3,6|

Actual new-record excerpt from442-A (stacks/native copy and generated identity
omitted here for brevity; the test sends the complete emitted record to the parser):

~~~json
{
  "event": "platform.error",
  "phase": "workspace.restore",
  "project_id": "prj_trusted",
  "provider": "neon",
  "provider_request_id": "provider_442",
  "exception.root_cause_message": "socket refused at provider",
  "exception.evidence": {
    "version": 1,
    "incomplete": false,
    "omitted": "unselected_payload_fields",
    "nodes": [
      {"id":0,"type":"Error","message":"workspace failed","fields":{"phase":"workspace.restore","provider":"neon","provider_request_id":"provider_442"}},
      {"id":1,"parent":0,"relation":"cause","type":"Error","message":"restore failed"},
      {"id":2,"parent":1,"relation":"cause","type":"Error","message":"query failed"},
      {"id":3,"parent":2,"relation":"cause","type":"Error","message":"socket refused at provider","fields":{"phase":"connect","provider":"neon","provider_request_id":"provider_442"}}
    ]
  }
}
~~~

Diagnose JSON preserves the graph as `report.error.exception_evidence` and in its
correlated event; text includes the following, alongside each retained source stack:

~~~text
Exception #0: Error: workspace failed
Cause #1 (parent #0): Error: restore failed
Cause #2 (parent #1): Error: query failed
Cause #3 (parent #2): Error: socket refused at provider
~~~

Tests: the exact required selectors discover42 Platform tests and44 diagnose/adapter
tests; all pass. Platform `tsc --noEmit`, architecture and docs checks passed.
Final fresh `corepack pnpm check` passed32/32 tasks, zero cached, in3m48.796s.
It includes Platform654 unit /524 real PostgreSQL integration /85 worker /8
runtime-node tests and362 root tests. All four stricter tooling TypeScript
configurations pass. Required focused selectors were rerun after scratch cleanup.

Failure/recovery evidence: first focused run exposed missing Node24 native lazy
stacks (33/35 passed); recognizing the intrinsic accessor restored positive stack
proof without executing provider getters. Dense serialized graph inspection then
measured65,669 bytes against the65,536 ceiling; structural accounting was corrected
and that exact dense shape is retained as a positive bounded regression. This
is private diagnostic behavior only; no side effect or unknown provider action was
replayed. An initial broad run overlapped this final correction and is not claimed
as final-candidate acceptance. It completed29/30 scheduled tasks with zero cache;
strict tooling compilation identified three exact-optional-property assignments
in the new projection. Those assignments were corrected, and all four tooling
TypeScript configurations then passed directly before the final fresh gate.

Provider/cloud/AX evidence: no hosted mutation, deployment or ingestion query;
448 owns retrieval/searchability and444 owns changed Sentry message policy. The
existing real adapter fixtures still run; they prove local normalization only.
Docs impact: architecture, code architecture and beta CLI runbook updated to the
implemented local behavior, explicitly retaining queued Sentry/hosted limitations.
Deviations from task: no scope change; the native stack accessor compatibility is
necessary to retain originating evidence in the pinned Node runtime.
Follow-ups intentionally not done:443–448, native/RPC/public/dashboard/background
changes, hosted rollout and customer-Project experiments.
Debug residues: removed. The two owned temporary gate logs under `/private/tmp`
were deleted after preserving the bounded failure/gate evidence above. Final
tracked/untracked review contains only intentional implementation, regression and
documentation changes; no probes, debug flags, scratch fixtures or owned provider
resources remain. Ordinary ignored build outputs belong to repository validation.
No source reset, hosted deployment or uncertain provider mutation was performed.
