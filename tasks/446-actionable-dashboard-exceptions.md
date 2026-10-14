# Task 446 — Preserve Dashboard Exception Messages and Causes in Sentry

**Status:** Complete locally — 2026-10-13; hosted ingestion/symbolication belongs to448. **Priority:** P0 diagnostics. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [445](445-actionable-rest-mcp-errors.md). **Next:** [447](447-background-failure-cause-preservation.md).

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

- [x] Unexpected dashboard errors retain useful redacted message/type and bounded causal structure. **Proof: 446-A/B.**
- [x] Distinct defects remain distinguishable and same-type causes are not silently discarded. **Proof: 446-A/B.**
- [x] Existing release/asset/debug-ID identity still supports real symbolication. **Proof: 446-D.**
- [x] Credentials, preview capability, form/request/DOM/customer-frame content remain absent. **Proof: 446-E.**
- [x] Capture-once, account isolation and fallback behavior survive delivery failure. **Proof: 446-C/F/G/H.**
- [x] Actual SDK/compiled/fresh deterministic proof and implemented docs pass. **Proof: 446-A–H.**

## Stop / report

Stop at reporter fidelity. No dashboard redesign, global browser instrumentation, customer app monitoring or alert changes. Report TEMPLATE fields, actual envelopes/source-map evidence, preserved exclusions, tests/unrun hosted evidence and debug residues.


## Implementation evidence — 2026-10-13

Starting revision: `daf53e8d49b650f1df7abbf75fecabe070d0cc2b`; predecessor445
is complete locally. Capture owner remains `reportUnexpectedError` and its
WeakSet; app/route/session callers and expected-error exclusions are unchanged.
`createBrowserDefectReporter` and `privateEvent` own the changed projection.
No account/Project identity is selected; only existing boundary/release/environment
context accompanies useful exception evidence. No durable/provider mutation is
introduced. Delivery is best effort and never blocks fallback/reset/navigation.

Research: resolved `@sentry/react`, browser/core11.6.0 and CLI3.8.0. Inspected
installed authoritative `integrations/linkederrors.js`, `utils/aggregate-errors.js`
and `utils/eventbuilder.js` plus their original TypeScript source maps; checked
[official11.6.0 release notes](https://github.com/getsentry/sentry-javascript/releases/tag/11.6.0).
Official linked-errors web/source retrieval failed; the exact installed published
source supplies the implementation evidence. LinkedErrors is an event preprocessor,
not a global browser handler. Its aggregate loop can visit siblings beyond its
recursive limit, so a data-descriptor-only copy bounds input before SDK traversal.
Only this integration is enabled; no SDK upgrade or new telemetry queue/config.

Retained: redacted message/custom type, ordered cause/aggregate parent/index
mechanisms, allowed same-origin compiled asset URL/function/line/column and matching
debug ID. Local serializer owns32 nodes/eight levels/eight aggregate children,
16KiB input inspection,512-byte escaped UTF-8 messages/128-byte types and60
outbound frames shared across the graph. Cycles/limits have explicit markers.
Only selected exception fields are read; arbitrary fields/DOM/forms/requests are
excluded. Credential assignments, auth/cookie headers, JWT/provider tokens and
private keys are redacted; message URLs retain public origin only, removing
credentials/path/query/hash. Stack URLs retain the existing strict asset policy.

First focused failure: Node24 represents `Error.stack` with a native lazy accessor,
even after assignment; descriptor-only reads dropped legitimate test frames.
Correction reads only the exact native getter with data-only name/message. The
original error and SDK marker remain untouched. Focused reporter/App36/36,
affected typecheck and build pass. Build emitted a sandbox-denied Wrangler log-file
warning but completed successfully. Compiled fixture initially hit loopback EPERM;
error handling now preserves teardown and the approved loopback/Chromium run passed.
Compiled debug ID `c9d73a14-3167-5808-8a0d-bdf43c10522d`, coordinate12:59470
resolved via CLI against the matching map to the owned synthetic theme fault;
real App boundary recovered to Welcome back after one linked SDK envelope.

Final acceptance experiment: run fresh `corepack pnpm check` after focused SDK,
App recovery, compiled map identity and affected build/type proof. Question: does
the final reporter preserve the complete deterministic repository contract?
Cheaper focused checks cannot establish compatibility across all existing lanes.
Target: local repository/PostgreSQL/workerd/native suites, no hosted deployment.
Use existing owned fixture teardown; inspect changes and remove owned temporary
logs/artifacts afterward. Hosted ingestion/symbolication remains448.

Actual SDK before/after comparison compiled `HEAD`'s reporter and the candidate
separately into owned temporary modules (removed afterward), with fixture
`TypeError('Project list rendering failed password=fixture-password',
{cause: Error('Row identity missing token=fixture-token')})` at route boundary.
Both emitted exactly one envelope, release `a`×40/environment test, no user identity.
Before: one TypeError value `Unexpected control-panel defect`, no cause.
After: Error value `Row identity missing token=[REDACTED]`, mechanism
`chained`/source cause/id1/parent0; TypeError value
`Project list rendering failed password=[REDACTED]`, generic/id0.
Password/token canaries were absent. This comparison had no browser asset frames;
the separate compiled Chromium fixture proves those coordinates/debug IDs. The
initial comparison build lacked stdin's TS loader; corrected the experiment only,
with no product patch, and all temporary modules were removed.

Commands used in the ledger:

- **R:** `corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts --project ui src/lib/errors/report.test.tsx src/app/app.test.tsx` —36/36.
- **A:** `corepack pnpm --filter @vibeeasy/control-panel exec node --import tsx scripts/sentry-artifact-browser.ts` — compiled App boundary/artifact proof passed.
- **T/B:** `corepack pnpm --filter @vibeeasy/control-panel typecheck` and `corepack pnpm --filter @vibeeasy/control-panel build` — passed.

| Case / criterion | Owner / proof | Observed evidence and unchanged outcome | Status |
| --- | --- | --- | --- |
| 446-A /1–2 | exceptionCopy/privateEvent; R “uses the actual SDK once…” | TypeError render failure vs RangeError cursor failure; original message/cause and object unchanged; no generic substitute; actual before/after above | Passed |
| 446-B /1–2 | exceptionCopy + manually enabled LinkedErrors; R “retains same-type causes…” and “bounds deep…” | Five exceptions, two same-type children + same-type nested cause; cause and errors[0]/errors[1] sources, ids/parents retained; cycle/depth/aggregate/text markers; bounded envelopes, no hostile getter execution | Passed |
| 446-C /5 | unchanged reportUnexpectedError WeakSet; R first fixture | One event for same error at route then app; distinct new RangeError captured at app with fixed release/environment, no identity | Passed |
| 446-D /3 | assetUrl/privateEvent; R “keeps useful text…” + A | Allowed renderRow line12/column9, foreign/preview/query/invalid frames absent; exact compiled debug ID/map resolved via CLI; recovery after one envelope | Passed |
| 446-E /4 | text + outbound allowlist; R first/privacy fixtures and A | Useful Renderer refused/custom DashboardStateError alongside redacted credentials, message URL capabilities removed; cookie/search/form/request/source/user extras absent, customer frame absent | Passed |
| 446-F /5 | unchanged reportUnexpectedError exclusions; R first fixture + App tests | API/HTTP/network/contract/unknown-mutation/cancel/Zod/Abort errors send zero events; existing reset/navigation remains | Passed |
| 446-G /5 | unchanged owner catches + SDK async containment; R “reporting failure” and “contains initialization…” + existing App tests | Rejecting transport still renders fallback/reset; init/capture failures contained, once-only initialization; existing outer/root/child fallback and navigation prove no interference | Passed |
| 446-H /5 | isolated Scope + reconstructed event; R “isolates a new account event…” | Pending old delivery and new app capture retain separate boundary messages; no old user/Project context; no global identity scope is attached | Passed |
| Final deterministic /6 | T/B + fresh repository gate | Final fresh gate32/32, zero cached,3m47.697s; hosted events/symbolication are explicitly448 | Passed |

Final bounds review found that selected long asset filenames and debug images
needed a whole-event budget as well as per-field/node caps. Asset coordinates now
have a512-character ceiling; a64KiB serialized event overflow preserves cause
text and originating frame/matching map ID with diagnostic_incomplete. The new
actual SDK fixture combines32 bounded nodes and injected map IDs;470-character
asset names exercise the overflow and retain the originating map identity within
the budget. Its first400-character fixture remained below the threshold, so an
exact one-image assertion correctly failed; increased the fixture's input size,
not product limits/timeouts. Reporter8/8 then passed. This is additional446-B/D
bounds evidence. No temporary SDK global debug map survives fixture teardown.

The first full gate passed32/32 with zero cached tasks, but the final bounds
correction landed during that run; it is intermediate evidence, not acceptance
of the changed candidate. Repeat compiled artifact proof and fresh full gate on
the cleaned final code. New evidence is the passing total-budget/native SDK
regression; the required gate cannot be replaced by the earlier candidate's pass.
Normal local fixture teardown applies, and no hosted work is admitted.

The next fresh gate stopped at control-panel typecheck after19 successful tasks:
the new overflow fallback assigned optional frames/images through optional chains,
which violates exactOptionalPropertyTypes. Correction supplies empty arrays for
missing fields; no behavior/limit/coverage/timeout change. Preserve this compiler
failure as the first failing boundary and rerun affected typecheck + reporter
before complete acceptance. This is new causal evidence, not an unexplained
expensive repeat. SDK metadata has a reserved1KiB within the64KiB event budget.


Final compiled artifact proof after the optional-array correction passed with debug
ID `e51a1a54-fb8d-57a2-a992-8e428f14b12a`; compiled12:59470 resolves to
`fixture:theme-fault` in the matching CLI-injected map. Actual emitted messages
are Error `Theme state unavailable` then TypeError
`Compiled dashboard theme failed password=[REDACTED]`; boundary app, release
`a`×40/environment test, one envelope, no artifact canary or unhandled page error.
Try again restored Welcome back. Owned browser/server/temp directory closed.


## Completion report — 2026-10-13

Implemented: useful targeted-redacted dashboard exception messages/custom types,
bounded complete retained cause/aggregate relationships, original-object preservation
and compiled first-party function/line/column/debug-ID identity at the existing
isolated reporter. The completed446-A–H ledger above owns acceptance criteria1–6.

Engineering evidence:
- authoritative path reused: existing reportUnexpectedError → isolated BrowserClient
  → privateEvent; existing App/route/session capture callers remain unchanged.
- invariants/atomicity/concurrency model: existing WeakSet owns once-per-object
  capture; every event gets a fresh identity-free Scope; no durable state/provider
  mutation. Pending old/new events cannot attach account/Project extras.
- config/constant ownership: local bounded serializer only; existing release/DSN,
  CLI map injection and deployment pipeline remain authoritative. No new environment
  knobs, queue, SDK upgrade or runtime instrumentation.
- applicable contract/frontend/developer rules and proof: actual SDK envelopes,
  expected-error silence, initialization/capture/transport containment, retained
  App reset/navigation, strict asset/metadata privacy, full event byte bounds and
  exact local compiled map lookup. No layout/Form/auth/query change.
- shortcuts explicitly avoided: no generic message substitution, cause merging,
  arbitrary object serialization, global handlers/breadcrumbs/session/user scope,
  customer iframe frames, swallowed product failures or duplicate backend reporting.

Research: exact installed11.6.0 LinkedErrors/aggregate/eventbuilder source + original
TypeScript maps and official11.6.0 release notes, as recorded above. Explicit
LinkedErrors on a bounded copy is required; server integration settings do not
configure BrowserClient. Official linked-errors web retrieval remained unavailable;
published pinned source and actual SDK behavior supplied the decisive evidence.

Tests: final reporter8/8; retained App29/29 in the fresh gate; affected control-panel
typecheck/build passed. Explicit compiled App/SDK/CLI artifact proof passed with
final debug ID `e51a1a54-fb8d-57a2-a992-8e428f14b12a`. Final fresh
`corepack pnpm check`:32/32 tasks, zero cached,3m47.697s. Earlier compiler and
fixture failures remain recorded, without weakened coverage/timeouts.

Failure/recovery evidence: one capture for a repeated object, a new capture for
another occurrence, expected-error zero envelopes, safe pending event isolation,
cycle/depth/aggregate/node/text/whole-event bounds, useful text beside canaries,
invalid/foreign/private frame exclusion; synchronous init/capture and asynchronous
delivery failure leave existing fallback/reset/navigation usable.

Provider/cloud/AX evidence: no hosted mutation or new AX semantics in this task.
Actual hosted ingestion/grouping/symbolication and matching rollout remain448;
local SDK/Chromium/CLI proof is not a hosted acceptance claim.

Docs impact: updated control-panel-frontend.md, configuration.md, testing.md and
beta-defect-runbook.md for implemented message/graph/privacy/bounds/proof behavior.
Queue and parent diagnostic finding now advance to447; completed112 unchanged.

Deviations from task: none. report.ts was already the correct capture-once/expected-
error/failure-containment owner and required no implementation change. Added the
requested narrow explicit compiled proof through existing esbuild/Chromium/CLI
support rather than a screenshot campaign or production fault route.

Follow-ups intentionally not done:447 background cause preservation and448 hosted
acceptance; no dashboard redesign, global instrumentation or alert changes.

Debug residues: removed owned temporary comparison/compiled artifacts and validation
logs; browser/loopback fixtures closed and SDK debug-map global restored. First
loopback-denied artifact directory was inspected and removed by exact ownership.
No unresolved owned resources, debug routes, probes or configuration overrides.
