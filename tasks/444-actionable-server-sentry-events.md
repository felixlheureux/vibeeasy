# Task 444 — Send Meaningful Server Errors to Sentry

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [443](443-native-error-propagation.md). **Next:** [445](445-actionable-rest-mcp-errors.md).

## Task-size gate / goal

One outcome: Auth/Platform Sentry events explain server failures with real redacted messages and linked causes. Two milestones across their existing capture adapters and the central reporting decision. No frontend or new instrumentation platform.

## Engineering-quality gate

**A/B:** existing Platform Telemetry.capture and Auth HTTP/RPC owners → sentry.ts adapters → pinned Sentry SDK. Keep current release/debug-ID/source-map upload and lifetime handling.
**C:** one occurrence retains one server-owned identity and causal chain. SDK delivery problems never replace product failures; isolate concurrent requests and report delivery failure through an independent bounded sink without recursive capture.
**D:** preserve redacted failure text, error type, cause/aggregate relationships, useful stack/function/module data and operational context. Keep request/body/header/cookie/user/session/console instrumentation disabled. Source-map credentials never enter runtime.
**E/F:** pinned @sentry/cloudflare 11.6.0 supports LinkedErrors; inspect its event mechanisms before editing beforeSend. Retain existing collection settings and log bounds, not blanket generic substitution. No SDK upgrade, sampling/timeout increase or new environment option.
**G:** real SDK transport envelopes → positive cause/message assertions plus canary exclusions; classification owner → operational blocker capture vs ordinary validation silence; exact artifacts → retained source-map metadata. No UI/Form.

## Context / current gap

Read AGENTS.md, docs/{README,architecture,code-architecture,beta-defect-runbook,configuration,testing,debugging}.md, parent 441 and TEMPLATE.md. Inspect apps/{platform,auth}/src/sentry.ts and their capture callers/tests; contracts/errors.ts reporting metadata; actual release/source-map harness.

defectException and beforeSend both overwrite every exception value. Platform's top-level reporting flag alone suppresses source-continuity/recovery blockers from Sentry. Handled does not mean diagnostically unimportant.

## Implementation playbook

### Milestone 1 — preserve the exception event

Replace generic message copies/reconstruction with bounded targeted redaction of meaningful exception evidence. Preserve linked exception mechanism/parent identity and valid first-party source-map coordinates. Keep the actual SDK integration and capture owner; do not add a global catch-all or instrument customer apps. Reuse existing appropriate helpers within application boundaries; no new general observability package.

### Milestone 2 — capture actionable operational failures

Separate public error/retry classification from operator reporting policy. Capture unexpected provider/native/DB failures and workspace source/recovery blockers that require intervention, including when mapped to a handled domain error. Keep ordinary invalid input, access denial and expected not-found outcomes quiet. Group repeated occurrences by real defect/reason and source evidence, not random error IDs or a universal generic label. Retain one occurrence correlation across 443's source/caller boundary.

Audit the existing Auth unexpected HTTP/RPC hooks for fixed-cause replacement and raw console logging; use the same diagnostic policy there without logging credentials. Do not classify every customer syntax/exit failure as a platform defect: preserve useful operator evidence with truthful category/severity.

## Verification / recovery

Platform: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sentry.test.ts src/observability.test.ts. Use the verified Auth tests/sentry.test.ts and root tests/server-sentry-artifact.test.ts commands below. Inspect actual SDK envelopes for different root messages, linked causes/AggregateError, type/frame preservation, source/recovery blockers, normal validation silence, concurrent isolation and rejected transport.

Positive diagnostic retention is required alongside credential negatives. Capture acceptance is not provider ingestion. Focused → affected artifacts/types/architecture/docs → fresh corepack pnpm check; 448 retrieves hosted Sentry events. Update the runbook's “generic messages are deliberate” advice only with the new implemented behavior.


## Exact owners and implementation decisions

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected owners: apps/platform/src/sentry.ts (defectException, platformDefectEvent, platformDefectCapture), the corresponding Auth adapter, Platform Telemetry.capture and canonical error reporting metadata. Trace actual Auth index.ts unexpected HTTP/RPC hooks. Adjacent edits must serve this same capture outcome; no new global instrumentation.

Before milestone 1, inspect the exact resolved Sentry SDK source and current transport tests. Record how LinkedErrors encodes cause/AggregateError parent relationships, how beforeSend receives them, and which debug IDs/frame fields match the existing artifact pipeline. Reuse 442 projection/redaction semantics without a browser/backend-crossing dependency or new package.

1. Remove **both** destructive stages: generic exception copying and generic beforeSend replacement. Fixing only one leaves the same loss. Retain meaningful custom Error names and nonsecret messages, source frames/function/module coordinates and supported exception relationship/mechanism fields. Do not rebuild a list that drops all but the top exception.
2. Bound and redact every emitted exception node and selected context, preserving their relationships. Keep collection settings restrictive: no automatic request/body/header/cookie/user/console collection, frame variables, replay or broad context dumps. Do not strip useful exception evidence merely because request metadata is excluded.
3. Write a short explicit reporting table in code/test evidence before changing policy: ordinary validation/access denial/not found; genuine platform/provider/DB failure; workspace source-continuity/recovery blocker; user application compiler/test failure. State sink/severity/reportability independently of public code/HTTP/retry. A broad “all errors with cause are defects” rule is insufficient.
4. Retain one occurrence owner across 443's origin/caller boundary. Repeated separate failures of the same defect should retain grouping-relevant type/message/source, with error_id/operation_id as correlation tags, not a unique fingerprint. Distinct underlying reasons must remain distinguishable. Do not add random identifiers to the message.
5. Audit only the existing Auth capture entrypoints for fixed cause replacement/raw console handling. Include a bounded catch inventory stating fixed/already correct/not relevant with evidence. Preserve expected authentication outcomes; do not log request credentials or broaden auth behavior.
6. Inspect the actual asynchronous capture lifetime. Capture returned/queued does not prove flush or ingestion. A rejected SDK transport must not replace the product error, create an unhandled rejection, or recursively re-enter Sentry; retain a bounded diagnostic in an independent functioning sink.

Milestone 1 exits when a real SDK transport envelope preserves meaningful linked exception data and artifact identity. Milestone 2 exits when the reporting table and capture/lifetime cases pass. Map uploads and successful capture calls alone do not satisfy either milestone.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 444-A | Two different server root causes with a repeated-type nested chain, through both Auth and Platform adapters | Actual SDK envelopes retain distinct messages/types and cause order/relationship; no generic defect replacement at either transformation |
| 444-B | AggregateError through the actual SDK integration | All bounded retained children associated with their parent; mechanism/exception identities consistent after filtering; truncated branch labelled |
| 444-C | Compiled first-party failure with injected debug ID/source map | Envelope retains artifact filename, line/column, useful function/frame and matching debug metadata; current artifact check succeeds without fabricated source coordinates |
| 444-D | Reporting table exercised through capture callers | Ordinary validation/auth denial/not found stay quiet; actual operational source/recovery and platform/provider failures reach the intended sink; user code failure not mislabeled as a platform defect |
| 444-E | Same occurrence crosses owners; separate equal failures and concurrent requests | Intended capture count, stable grouping inputs, distinct occurrence IDs and isolated request/Project context; no global shared request scope |
| 444-F | Useful error with credential canaries in message/cause/stack and request/body/header context nearby | Useful error text survives; serialized full envelope has no canary/payload/customer-source snippets, automatic request data or tooling token |
| 444-G | Transport rejects, capture helper throws or invocation finishes before async work settles | Product outcome/cause unchanged; correct supported lifetime owner used; independent bounded fallback where available; no recursive SDK call or delivery overclaim |
| 444-H | Existing Auth unexpected hooks, including any necessary fixed-cause/raw-console correction | Original failure visible with bounded redaction through the actual owning hook; normal auth semantics and secret exclusions unchanged |

## Exact focused proof and handoff

From repository root:

~~~sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sentry.test.ts src/observability.test.ts
corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.config.ts tests/sentry.test.ts
corepack pnpm exec vitest run --config vitest.root.config.ts tests/server-sentry-artifact.test.ts
~~~

Use actual SDK transport interception in these fixtures; a mocked captureException argument cannot prove beforeSend/LinkedErrors output. Extend the relevant Auth hook fixture if 444-H is not reached by the adapter tests. Report exact discovered counts and case names.

Handoff to 445/447/448 includes 444-A–H mapping, both before/after adapter envelopes, reporting table, exact capture/lifetime owners, resolved SDK version, retained frame/debug-ID fields and unverified hosted grouping/ingestion. Update current docs to describe implemented redaction/reporting accurately; preserve completed historical acceptance.

## Acceptance criteria

- [ ] Server Sentry events retain meaningful redacted exception values/types and causal relationships. **Proof: 444-A/B.**
- [ ] Relevant frames/debug IDs/source maps and bounded operation/provider correlation survive filtering. **Proof: 444-C.**
- [ ] Actionable infrastructure/source/recovery failures are captured independently of public retry classification. **Proof: 444-D/H.**
- [ ] Routine expected outcomes remain quiet and one failure does not create duplicate issues at every layer. **Proof: 444-D/E.**
- [ ] Secret/payload exclusions, request isolation and nonrecursive delivery-failure behavior are proved. **Proof: 444-E/F/G.**
- [ ] Actual SDK-envelope/fresh deterministic proof and current diagnostic docs pass. **Proof: 444-A–H.**

## Stop / report

Stop at server Sentry fidelity and reporting. No alert-rule changes, test notifications, tracing platform, frontend work or customer source changes. Report TEMPLATE fields, before/after event evidence, classification map, source-map proof, failure delivery, hosted gaps and debug residues.

