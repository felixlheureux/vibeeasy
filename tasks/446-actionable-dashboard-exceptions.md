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

Read root and apps/control-panel/AGENTS.md, docs/{README,control-panel-frontend,configuration,testing,debugging,beta-defect-runbook}.md, 441 and TEMPLATE.md. Inspect current reporter tests and compiled error-boundary acceptance. Parent policy supersedes generic-message substitution.

### Milestone 1 — retain real exception evidence

Replace blanket generic value/name filtering with targeted bounded redaction of the actual first-party error chain. Preserve distinct messages and cause relationships and valid artifact coordinates. Use existing reporting boundaries; do not automatically forward every expected API error or customer app exception into the dashboard Sentry project.

### Milestone 2 — prove capture and source identity

Update existing actual SDK transport tests with two distinct synthetic defects, same-type nested causes, AggregateError, credential canaries and invalid/foreign stack URLs. Verify report-once behavior and no private preview capability/form value in the event. Retain real compiled-boundary/source-map artifact proof; no snapshot-per-style testing or new screenshot campaign.

## Verification / failure recovery

Use the verified control-panel lib/errors/report.test.tsx runner below and inspect the current source-map artifact acceptance path. Run focused reporter/compiled-boundary proof, affected browser build/type/CSP checks and fresh corepack pnpm check. Delivery failure must leave the existing fallback UI usable and must not recursively report itself. 448 owns the actual hosted event and symbolicated frame.

Update implemented frontend/error/runbook docs without changing completed 112 evidence.


## Exact reporter work and boundary decisions

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected implementation files are apps/control-panel/src/lib/errors/sentry.ts and report.ts; reporter tests and the existing compiled/artifact acceptance support the same outcome. No changes to feature forms, query retries, auth/session architecture, preview startup or layout.

Before milestone 1, inspect createBrowserDefectReporter / privateEvent, reportUnexpectedError and the actual boundary callers. Record the resolved @sentry/react version, how the isolated BrowserClient obtains linked errors, and which manually enabled integration or existing projection is necessary. Server LinkedErrors configuration does not prove the browser client has equivalent behavior.

1. Remove the generic Error message copy and privateEvent's first-exception-only filtering. Preserve original caught objects; construct only the bounded redacted data needed for the SDK. Retain custom meaningful types, ordered causes/aggregate relationships and useful first-party function/line/column coordinates.
2. Preserve the current first-party asset URL ownership check and release/debug-ID association. Invalid/foreign/preview URLs do not become allowed frames because their error message is useful. Keep query/hash/credentials out of frame URLs and avoid transmitting customer iframe stacks.
3. Use the existing reportUnexpectedError capture owner and report-once identity. Preserve its expected API/HTTP/network/cancelled/validation/unknown-mutation exclusions unless a specific existing misclassification is proved within this task. Do not forward every backend API failure into a second browser issue.
4. Preserve the isolated manual client: no automatic console/DOM/network breadcrumbs, request/response data, replay, session/user identity or form state. Targeted exception redaction must still retain a meaningful synthetic first-party message adjacent to canaries.
5. Keep rendering and existing reset/navigation recovery independent of initialization/capture/transport failure. Do not wait for Sentry before showing fallback UI. Do not add an unbounded offline queue or recursively report a delivery exception.
6. Reuse the current compilation/source-map pipeline and Task 112's recorded proof method without rewriting its completed record. If no current automated fixture exercises the compiled boundary, add one narrow proof through the existing build/test support; do not claim a jsdom stack is a deployed symbolicated frame.

Milestone 1 exits on actual emitted exception fidelity; milestone 2 exits on report-once/fallback, exclusions and compiled artifact identity. 448 retrieves the hosted symbolicated event.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 446-A | Two distinct first-party defects through the actual reporter and SDK transport | Different useful messages/types in envelopes; original objects unchanged; no generic substitute survives either transformation |
| 446-B | Same-type nested causes and AggregateError with distinct children | Bounded complete retained relationships rather than values.slice(0,1); no merging by repeated type; explicit truncation where needed |
| 446-C | Same error observed at app and route boundaries; separate similar occurrence | One capture for the same owned occurrence, new capture for a different occurrence; correct boundary/release context without user identity |
| 446-D | Compiled first-party error and invalid/foreign/preview frame URLs | Allowed asset debug ID/line/column/function retained; invalid/foreign private URLs excluded; map matches the compiled asset rather than a manually invented source location |
| 446-E | Useful failure text beside credentials/signed-preview URL canaries, with form/DOM/request data present in fixture | Full serialized envelope excludes canary values and collected form/DOM/request/customer-frame contents; useful failure reason survives |
| 446-F | Existing expected ApiFailure/HTTP/network/validation/cancellation/unknown-mutation paths | No duplicate browser defect for normal classified failures; their existing recovery behavior remains |
| 446-G | Reporter initialization/capture/async transport fails | Existing fallback renders and reset/navigation works; no recursive capture/unhandled rejection introduced; no fake delivered status |
| 446-H | Account transition with a pending old capture and a new boundary event | No previous user's/Project's private context attached to the new event; retained manual reporter has no global per-user context leak |

## Exact focused proof and handoff

From repository root, the current reporter fixture is selected by:

~~~sh
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts --project ui src/lib/errors/report.test.tsx
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
~~~

Inspect actual emitted SDK envelopes, not only a spy on reportUnexpectedError. Record the existing or narrowly extended compiled-artifact command and evidence; do not invent a command from this task's prose. Review CSP/bundle checks only where the changed build/transport requires them. No new visual screenshot matrix is required for a reporter-only change.

Handoff includes 446-A–H mapping, before/after synthetic envelope, exact resolved SDK and enabled integrations, asset/debug-ID proof, fallback/delivery failure result and remaining hosted evidence. Do not replace the old over-redaction tests with tests that merely assert absence of secrets; assert useful cause content too.

## Acceptance criteria

- [ ] Unexpected dashboard errors retain useful redacted message/type and bounded causal structure. **Proof: 446-A/B.**
- [ ] Distinct defects remain distinguishable and same-type causes are not silently discarded. **Proof: 446-A/B.**
- [ ] Existing release/asset/debug-ID identity still supports real symbolication. **Proof: 446-D.**
- [ ] Credentials, preview capability, form/request/DOM/customer-frame content remain absent. **Proof: 446-E.**
- [ ] Capture-once, account isolation and fallback behavior survive delivery failure. **Proof: 446-C/F/G/H.**
- [ ] Actual SDK/compiled/fresh deterministic proof and implemented docs pass. **Proof: 446-A–H.**

## Stop / report

Stop at reporter fidelity. No dashboard redesign, global browser instrumentation, customer app monitoring or alert changes. Report TEMPLATE fields, actual envelopes/source-map evidence, preserved exclusions, tests/unrun hosted evidence and debug residues.

