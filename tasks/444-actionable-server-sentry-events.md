# Task 444 — Send Meaningful Server Errors to Sentry

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [443](443-native-error-propagation.md). **Next:** [445](445-actionable-rest-mcp-errors.md).

## Task-size gate / goal

One outcome: Auth/Platform Sentry events explain server failures with real redacted messages and linked causes. Two milestones across their existing capture adapters and the central reporting decision. No frontend or new instrumentation platform.

## Engineering-quality gate

**A/B:** existing Platform Telemetry.capture and Auth HTTP/RPC owners → sentry.ts adapters → pinned Sentry SDK. Keep current release/debug-ID/source-map upload and lifetime handling.
**C:** one occurrence retains one server-owned identity and causal chain. SDK delivery problems never replace product failures; isolate concurrent requests and report delivery failure through an independent bounded sink without recursive capture.
**D:** preserve redacted failure text, error type, cause/aggregate relationships, useful stack/function/module data and operational context. Keep request/body/header/cookie/user/session/console instrumentation disabled. Source-map credentials never enter runtime.
**E/F:** pinned @sentry/cloudflare11.6.0 supports LinkedErrors; inspect its event mechanisms before editing beforeSend. Retain existing collection settings and log bounds, not blanket generic substitution. No SDK upgrade, sampling/timeout increase or new environment option.
**G:** real SDK transport envelopes → positive cause/message assertions plus canary exclusions; classification owner → operational blocker capture vs ordinary validation silence; exact artifacts → retained source-map metadata. No UI/Form.

## Context / current gap

Read AGENTS.md, docs/{README,architecture,code-architecture,beta-defect-runbook,configuration,testing,debugging}.md, parent 441 and TEMPLATE.md. Inspect apps/{platform,auth}/src/sentry.ts and their capture callers/tests; contracts/errors.ts reporting metadata; actual release/source-map harness.

defectException and beforeSend both overwrite every exception value. Platform's top-level reporting flag alone suppresses source-continuity/recovery blockers from Sentry. Handled does not mean diagnostically unimportant.

## Implementation playbook

### Milestone 1 — preserve the exception event

Replace generic message copies/reconstruction with bounded targeted redaction of meaningful exception evidence. Preserve linked exception mechanism/parent identity and valid first-party source-map coordinates. Keep the actual SDK integration and capture owner; do not add a global catch-all or instrument customer apps. Reuse existing appropriate helpers within application boundaries; no new general observability package.

### Milestone 2 — capture actionable operational failures

Separate public error/retry classification from operator reporting policy. Capture unexpected provider/native/DB failures and workspace source/recovery blockers that require intervention, including when mapped to a handled domain error. Keep ordinary invalid input, access denial and expected not-found outcomes quiet. Group repeated occurrences by real defect/reason and source evidence, not random error IDs or a universal generic label. Retain one occurrence correlation across443's source/caller boundary.

Audit the existing Auth unexpected HTTP/RPC hooks for fixed-cause replacement and raw console logging; use the same diagnostic policy there without logging credentials. Do not classify every customer syntax/exit failure as a platform defect: preserve useful operator evidence with truthful category/severity.

## Verification / recovery

Platform: corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sentry.test.ts src/observability.test.ts. Discover current Auth tests/sentry.test.ts runner and existing source-map artifact checks. Inspect actual SDK envelopes for different root messages, linked causes/AggregateError, type/frame preservation, source/recovery blockers, normal validation silence, concurrent isolation and rejected transport.

Positive diagnostic retention is required alongside credential negatives. Capture acceptance is not provider ingestion. Focused → affected artifacts/types/architecture/docs → fresh corepack pnpm check;448 retrieves hosted Sentry events. Update the runbook's “generic messages are deliberate” advice only with the new implemented behavior.

## Acceptance criteria

- [ ] Server Sentry events retain meaningful redacted exception values/types and causal relationships.
- [ ] Relevant frames/debug IDs/source maps and bounded operation/provider correlation survive filtering.
- [ ] Actionable infrastructure/source/recovery failures are captured independently of public retry classification.
- [ ] Routine expected outcomes remain quiet and one failure does not create duplicate issues at every layer.
- [ ] Secret/payload exclusions, request isolation and nonrecursive delivery-failure behavior are proved.
- [ ] Actual SDK-envelope/fresh deterministic proof and current diagnostic docs pass.

## Stop / report

Stop at server Sentry fidelity and reporting. No alert-rule changes, test notifications, tracing platform, frontend work or customer source changes. Report TEMPLATE fields, before/after event evidence, classification map, source-map proof, failure delivery, hosted gaps and debug residues.
