# Task 446 — Preserve Dashboard Exception Messages and Causes in Sentry

**Status:** Queued — 2026-10-13. **Priority:** P0 diagnostics. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [445](445-actionable-rest-mcp-errors.md). **Next:** [447](447-background-failure-cause-preservation.md).

## Task-size gate / goal

One outcome: unexpected first-party dashboard defects produce meaningful Sentry messages and causes. Two milestones in the existing reporter/boundary and its proof. No visual redesign, new error page or duplicated API telemetry.

## Engineering-quality gate

**A/B:** apps/control-panel/src/lib/errors/{report,sentry}.ts → existing app/route error boundaries → pinned Sentry BrowserClient. Reuse exact asset/debug-ID/source-map pipeline and report-once owner.
**C:** do not mutate caught errors or leak another account's context. Preserve bounded cause/AggregateError structure, one occurrence per owning boundary, and safe asynchronous delivery.
**D:** retain redacted original message/type and first-party stack/function coordinates; exclude DOM, form fields, request bodies, auth/cookies, query strings, preview capabilities and customer iframe contents. Keep the isolated client and no automatic breadcrumbs/session capture.
**E/F:** inspect pinned @sentry/react version and LinkedErrors/stack parser behavior. Current reporter constructs a generic Error and privateEvent keeps only one exception. No SDK upgrade, new queue, timeout or config surface.
**G:** existing reporter → actual SDK envelope positive/negative tests; source-map artifact → retained symbolication identity; account lifecycle → existing context isolation. No layout/input form is changed, so Form and new visual design work are not applicable.

## Context / implementation

Read root and apps/control-panel/AGENTS.md, docs/{README,control-panel-frontend,configuration,testing,debugging,beta-defect-runbook}.md,441 and TEMPLATE.md. Inspect current reporter tests and compiled error-boundary acceptance. Parent policy supersedes generic-message substitution.

### Milestone 1 — retain real exception evidence

Replace blanket generic value/name filtering with targeted bounded redaction of the actual first-party error chain. Preserve distinct messages and cause relationships and valid artifact coordinates. Use existing reporting boundaries; do not automatically forward every expected API error or customer app exception into the dashboard Sentry project.

### Milestone 2 — prove capture and source identity

Update existing actual SDK transport tests with two distinct synthetic defects, same-type nested causes, AggregateError, credential canaries and invalid/foreign stack URLs. Verify report-once behavior and no private preview capability/form value in the event. Retain real compiled-boundary/source-map artifact proof; no snapshot-per-style testing or new screenshot campaign.

## Verification / failure recovery

Discover the existing control-panel lib/errors/report.test.tsx runner and source-map artifact check. Run focused reporter/compiled-boundary proof, affected browser build/type/CSP checks and fresh corepack pnpm check. Delivery failure must leave the existing fallback UI usable and must not recursively report itself.448 owns the actual hosted event and symbolicated frame.

Update implemented frontend/error/runbook docs without changing completed112 evidence.

## Acceptance criteria

- [ ] Unexpected dashboard errors retain useful redacted message/type and bounded causal structure.
- [ ] Distinct defects remain distinguishable and same-type causes are not silently discarded.
- [ ] Existing release/asset/debug-ID identity still supports real symbolication.
- [ ] Credentials, preview capability, form/request/DOM/customer-frame content remain absent.
- [ ] Capture-once, account isolation and fallback behavior survive delivery failure.
- [ ] Actual SDK/compiled/fresh deterministic proof and implemented docs pass.

## Stop / report

Stop at reporter fidelity. No dashboard redesign, global browser instrumentation, customer app monitoring or alert changes. Report TEMPLATE fields, actual envelopes/source-map evidence, preserved exclusions, tests/unrun hosted evidence and debug residues.
