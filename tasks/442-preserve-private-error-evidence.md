# Task 442 — Preserve Full Bounded Private Error Evidence

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **Next:** [443](443-native-error-propagation.md).

## Task-size gate / goal

One outcome: existing private capture and pnpm diagnose retain and render the actual cause chain. Two milestones, existing error/capture and diagnostic-consumer boundaries; one reviewable30–90 minute change. Split if more than roughly 8–10 implementation files or independent behavior is required.

## Engineering-quality gate

**A/B:** apps/platform/src/errors.ts → observability.ts Telemetry.capture → existing console sink → scripts/diagnose/{types,model,render}.ts. Reuse current redaction, correlation, capture identity and CLI; no new logger/service/package.
**C:** the thrown object is authoritative; do not mutate it or replace it when serialization fails. Cycle/depth/byte limits bound traversal. Distinct repeated Error types are not duplicate causes. Share correlation within the logical occurrence, not across unrelated requests.
**D:** useful diagnostics survive targeted redaction. No arbitrary object spreading or getter execution. Preserve safe code/status/syscall/provider request identity from Error-like records; omit bodies, headers, credentials and uncontrolled object graphs.
**E/F:** use native Error logging plus explicit serializable chain fields because sink rendering differs. Existing local log bounds are the starting owners; named serializer limits remain internal code, public bounds belong to445, runtime budgets remain config. No timeout changes.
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

Use the current unit runner: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/errors.test.ts src/observability.test.ts. Discover the existing root runner for tests/diagnose.test.ts and tests/diagnose-cloudflare-adapter.test.ts; do not invent a parallel harness. Cover a four-level same-type chain, AggregateError, plain provider error record, cycle, huge/malformed field, secret canary and throwing sink. Assert useful messages remain, not only that secrets vanish.

Focused checks → affected type/architecture/docs → fresh corepack pnpm check.448 owns hosted retention/query proof. Update implemented diagnostic sections in architecture/code-architecture and the CLI runbook; distinguish current versus queued behavior.

## Acceptance criteria

- [ ] Original thrown objects and all retained cause/aggregate evidence survive with bounded explicit truncation.
- [ ] Operational context and provider codes/statuses remain useful; secrets and payload dumps are excluded.
- [ ] Same-type/deep causes display correctly in actual diagnose JSON/text, including old log compatibility.
- [ ] Console failure does not suppress an independent capture attempt or change the product result.
- [ ] Capture identity and delivery status remain honest across wrappers, retries and concurrent requests.
- [ ] Focused positive/negative proof, fresh deterministic gate and implemented docs pass.

## Stop / completion

Stop at private capture/CLI fidelity. No native RPC protocol, Sentry policy or public DTO expansion. Use TEMPLATE completion report, including exact retained/dropped fields, config owner, sink failure evidence, tests, hosted gaps and debug residues.
