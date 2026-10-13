# Task 442 — Preserve Full Bounded Private Error Evidence

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **Next:** [443](443-native-error-propagation.md).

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

- [ ] Original thrown objects and all retained cause/aggregate evidence survive with bounded explicit truncation. **Proof: 442-A/B/D.**
- [ ] Operational context and provider codes/statuses remain useful; secrets and payload dumps are excluded. **Proof: 442-A/C/E.**
- [ ] Same-type/deep causes display correctly in actual diagnose JSON/text, including old log compatibility. **Proof: 442-A/B/H.**
- [ ] Console failure does not suppress an independent capture attempt or change the product result. **Proof: 442-F.**
- [ ] Capture identity and delivery status remain honest across wrappers, retries and concurrent requests. **Proof: 442-F/G.**
- [ ] Focused positive/negative proof, fresh deterministic gate and implemented docs pass. **Proof: 442-A–H.**

## Stop / completion

Stop at private capture/CLI fidelity. No native RPC protocol, Sentry policy or public DTO expansion. Use TEMPLATE completion report, including exact retained/dropped fields, config owner, sink failure evidence, tests, hosted gaps and debug residues.

