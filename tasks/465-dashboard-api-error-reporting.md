# Task 465 — Preserve and Report Dashboard API Failures

**Status:** Complete locally (2026-10-14); matching hosted browser/server-reference retrieval remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 464. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make first-party dashboard API defects explainable through the existing client/reporting path. One browser API error lifecycle through fetch/decode, Query capture and existing recovery presentation; split if unrelated view redesign appears. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Feature API/query → lib/api/client.ts → shared schemas → Query/Router/React consumer → sole reportUnexpectedError/Sentry owner. Reuse Task 446 sanitized browser envelopes and existing RecoveryContent/read-error components.

**State, trust and configuration:** TanStack Query owns server state; mutations retain retry:false and inspect-first after ambiguous responses. Input validation differs from invalid server output. Server-reported API errors normally reference the server occurrence instead of producing a duplicate browser defect. Cancellation/offline is not automatically a platform defect.

**Applicable rule → owner → proof:** Errors + Query + canonical schema + UI → API client/report.ts/App query owner/read-error → actual query failure has safe cause/reference and clear recovery; no private key/form/result payloads or account-switch leaks. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make first-party dashboard API defects explainable through the existing client/reporting path. Current wrapper constructors discard original causes and reporting excludes every ContractFailure/ZodError, including first-party invalid-response defects that never reach a render boundary. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`control-panel-frontend.md`](../docs/control-panel-frontend.md), [`design-system.md`](../docs/design-system.md), [`agent-interface.md`](../docs/agent-interface.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/control-panel/src/lib/api/client.ts` — network/HTTP/decode/schema/mutation wrappers.
- `apps/control-panel/src/lib/errors/report.ts` / `sentry.ts` — sole capture policy and existing bounded projection.
- `apps/control-panel/src/app/app.tsx` — QueryClient and render boundary.
- `apps/control-panel/src/features/project-creation/api.ts` — validation/mismatch unknown-outcome wrappers.
- `apps/control-panel/src/features/projects/components/read-error.tsx` — current generic read recovery; inspect equivalent current feature consumers before editing.

**Confirmed gap at the planning baseline:** Network/contract/mutation wrappers lose cause; HTTP errors lose decode/correlation detail. Blanket class exclusions silence server-output contract defects; Query-owned failures can remain handled state and never reach App/route reporting. Recovery presentation often has only a generic retry label. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep canonical ProblemDetails unchanged through the client; retain cause/context privately when a semantic wrapper is necessary.
- Capture invalid server output/first-party defects once through the current reporter; do not report routine input validation, aborted work, ordinary offline errors or every server-owned API failure.
- Use bounded schema issue paths/codes, never invalid values, raw response/body/query keys or user form data.
- Show safe cause/action and available support reference through existing UI; inspect-first mutations must not get an unsafe generic Retry button.
- Preserve chosen shadcn design, private cache teardown, account scope, cancellation and actual mutation ownership.

**Expected to change:** client.ts, report.ts, App Query wiring, project-creation/api.ts and existing shared read-error presentation. **May change:** existing Sentry context type and a few immediate error consumers required to use the same presentation; re-run sizing beyond 8–10 core files. **Do not change:** new error/reporting framework, new forms/design system, blanket API error reporting, auto-mutation retry or source/archive worker protocol changes. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Inspect pinned TanStack Query 5.104.0 global QueryCache/MutationCache callbacks and retry semantics; avoid one report per observer/retry. Inspect actual Sentry11.6.0 envelope projection before adding selected context. Error cause preservation does not justify sending request payloads. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve bounded API failure provenance

1. Retain original network/decode/schema/HTTP cause and safe stage/status/correlation in existing error classes; mutationFailure keeps the cause while preserving inspect_first.
2. Separate input validation from server-output schema mismatch, including createProject identity/result checks.
3. Read correlation from canonical validated payload/allowed headers; do not infer a real server event ID from an arbitrary response string.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Wire reporting and actionable recovery

1. Classify client defect versus server-owned failure versus expected operational state in the single reporter; integrate actual Query-owned failure handling without duplicate observers or unsafe retries.
2. Render the existing safe explanation/action/support reference in shared recovery UI; keep auth and unknown-mutation actions appropriate.
3. Verify actual emitted browser envelope, Query state and rendered desktop/mobile/keyboarding behavior; preserve private cache/account switching and stale-result guards.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 465-A | Successful HTTP with invalid JSON/output schema | Actual decode/issue path+code retained; first-party contract defect reported once, no data values. |
| 465-B | Failed HTTP with canonical problem/reference | Safe explanation/action/reference rendered, server occurrence preserved without duplicate browser defect. |
| 465-C | Malformed error response or network failure during mutation | Original stage/cause retained under inspect-first; no automatic resubmit. |
| 465-D | One failed query observed by multiple components/retried | Single accountable terminal reporting policy, not one event per observer/attempt. |
| 465-E | Input Zod error, abort, offline and account switch | Expected states quiet; no stale private result/callback leak. |
| 465-F | Create response identity mismatch and ordinary success | Mismatch remains uncertain with useful owned reason; successful creation and navigation unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/lib/api/client.test.ts src/lib/errors/report.test.tsx
```

Add Query/reporting and shared recovery cases to existing component owners; verify TSX discovery. Use existing browser/local-dashboard journey for real BFF integration and rendered narrow/desktop recovery; mocked HTTP fixtures alone are not backend proof. No CSS snapshots or primitive tests. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance retrieves a compiled-browser API-contract defect and shows a real BFF/Platform error reference in the dashboard; preserves Task 448's prior render-crash proof. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/control-panel-frontend.md` for the implemented reporting/Query/recovery policy; `docs/beta-defect-runbook.md` for server-versus-browser references. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] All named API/mutation wrappers retain useful bounded provenance without changing unknown-outcome semantics.
- [x] Invalid server contracts reach the sole reporter while expected validation/cancel/offline stays appropriately quiet.
- [x] Actual Query-owned failures are covered without per-observer/retry duplication.
- [x] Existing recovery UI exposes safe action/reference and never offers blind mutation replay.
- [x] Actual envelope and rendered/private-cache tests prove useful evidence, privacy and account isolation.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path remains feature API → client → Query/consumer → sole report.ts →
Task 446 isolated BrowserClient. Server truth and canonical problems remain owned
upstream; browser state belongs to Query. No business transaction changes. Query
terminal callbacks run after retry settlement, not per observer. Mutation callbacks
must ignore removed cache entries; private query reporting must ignore stale scope.
No auto-replay: mutation wrappers preserve inspect_first and retain original cause.
Input Zod, abort/offline and server-owned API errors remain quiet. Invalid output
is an owned ContractFailure with selected issue codes/paths and safe phase/status/
references; never serialize response data, query keys or form fields.

Research: installed @tanstack/query-core 5.104.0 src/query.ts catch invokes global
cache.onError after retryer and cancellation handling; src/mutation.ts invokes
cache.onError for the mutation, independent of observers. Official current sources:
https://tanstack.com/query/latest/docs/reference/QueryCache and
https://tanstack.com/query/latest/docs/reference/MutationCache. Guarantee: global
cache hooks; pinned observation: after terminal retry, cancellation early return.
Installed @sentry/react 11.6.0 and existing sentry.ts manual BrowserClient projection
were inspected: beforeSend reconstructs an explicit allowlist and drops arbitrary
contexts. Extend that exact projection, not a second reporter/integration. Verify
actual SDK envelopes. No SDK/provider/version upgrade or deployment settings.

Sizing: one API-failure lifecycle, two milestones. Core owners are client/report/
sentry/App and existing read recovery; immediate create/read/enable/security/session
wrappers only retain cause at their existing semantic boundary. No form/UI redesign.
Focused client/report/Query cases precede component/browser acceptance, then fresh
serial full gate. Local browser artifacts are exact owned temporary resources and
must be removed. No cloud or deployment.

Milestone 1: client owner 7/7 passes; original network and JSON SyntaxError remain
as causes; schema issues are capped at 8 paths/depth 8 with static field-name
allowlist (dynamic record keys replaced). No input request for failed input schema.
Milestone 2 focused 22/22 passes (7 client, 8 reporter, 7 read recovery), actual SDK
envelopes after terminal Query retry with two real observers and mutation cache,
removed-mutation silence, quiet network/abort/input/server-owned cases. Both
browser/tooling types and architecture pass. Test setup initially lacked jest-dom
matcher import and invalid-input fixture needed an explicit intentional type cast;
fixed fixture/setup, no product assertion weakened. BrowserClient projection omits
raw JSON decoder excerpt/Zod values, retains selected stage/issue code/path and
references. Original exceptions remain privately attached, not replaced.

Next experiment: existing compiled artifact/browser owner, serial. Question: do
real compiled App/Query/reporting/recovery, CSP and keyboard behavior preserve one
useful actual envelope and truthful inspection at 1440/375? Unit fixtures cannot
prove compiled asset/source-map linkage or real keyboard/layout behavior. Target
owned ephemeral localhost browser/server/artifact directory; script finally closes
browser/server and deletes exact directory. No actual cloud, deployed fault, new
provider call or persistent synthetic account. Owned console log removed after
record. Existing build concurrency/timeouts unchanged.

First compiled experiment: all new API envelope/recovery/reference assertions reached
layout, where scrollWidth > innerWidth failed. Hypothesis confirmed by source:
legacy render-crash fixture served no stylesheet/viewport, while actual main.tsx
imports style.css. Corrected that existing fixture to serve latest accepted compiled
CSS/fonts and a viewport, without changing product CSS or weakening layout test.
The full 464 gate just built these unchanged stylesheet sources; existing needed
classes are already compiled. Same exact browser test now answers the original
question with real styles; script finally already cleaned its owned server/browser/
artifact. Preserve first failed log until successful output is recorded, then unlink.

## Completion evidence — local candidate

Implemented cause-preserving API/HTTP/network/body-read/decode/schema/mutation
wrappers, bounded output issues and allowed response correlation. Input schema
failure remains before fetch. Existing create/read/enable identity checks retain
owned reason/stage, session/security unknown wrappers retain canonical problem.
Body-read transport failure is operational, separate from invalid JSON syntax.
The existing sole reporter/SDK projection now admits owned contract defects and
selected safe tags, including under uncertain mutation, while server problems,
input/cancel/network stay quiet. Original private causes are retained; outgoing
JSON decoder/Zod values are deliberately omitted, selected reason/type/frames stay.

App owns terminal QueryCache/MutationCache hooks, unchanged retry policy and
retry:false mutations. Two actual Query observers and three attempts produce one
terminal report. Removed entries, old private scope and changed/refreshing identity
suppress stale reporting. Query keys/form/result values never become report data.
ReadError retains session/access messaging, renders authorized bounded safe
explanation/reference and hides Retry for inspect-first/never. No new form,
primitive, styling policy, client state authority, server API/schema or provider.

| Case | Actual owner / evidence | Result |
| --- | --- | --- |
| 465-A | client decode + output schema; real Query/cache and actual SDK envelope | original SyntaxError/Zod retained privately; response.decode/schema, invalid_type at name/data and selected safe correlation survive; raw values absent |
| 465-B | canonical client problem + rendered ReadError + compiled browser | server occurrence/explanation retained, no browser duplicate, support reference visible, no inspect-first Retry |
| 465-C | network/malformed HTTP through actual POST and mutation cache | nested native cause/stage retained, inspect_first, one attempt/no resubmit, owned contract event only |
| 465-D | real QueryObserver pair + retryer + actual cache/SDK | three attempts, two observers, one terminal event; subsequent same-object route report deduped |
| 465-E | input before fetch, abort/network, removed mutation and changed identity/private query scope; existing isolation/App tests | expected cases quiet, late account callbacks cannot report/populate stale data; passwords/private cache lifetime unchanged |
| 465-F | actual feature create mismatch and success; existing creation/page navigation owner | response.identity owned reason under unknown; one failed attempt and normal success/navigation intact |

Focused 24/24: 9 client, 8 reporter, 7 read recovery. Affected 88/88 before final
body-read case: client/report/recovery/isolation/creation/App. Browser/tooling TS
and architecture passed. Existing compiled browser proof passes 1440/375 keyboard
read retry, no horizontal overflow, useful server reference and inspect-first
presentation. Actual emitted invalid-output events include first-party source-map
debug ID e91e3ab1-2663-552a-b7a8-da7aac76d826, boundary=query and api_stage=response.schema,
with invalid_type at data, and omit api-body-canary. Original compiled render-crash
proof still passes. Local fixture actual envelopes and compiled UI are not hosted
retrieval or a real backend mutation; 470 owns that proof.

Before final full gate: question is repository-wide regression on the coherent
candidate. Focused ownership/cause/privacy/UI evidence is green; cheaper checks
cannot replace mandatory full acceptance. Target local serial check, existing
concurrency/timeouts unchanged; owned /tmp/vibeeasy-task465-check.log removed after
recording. No cloud/deploy/customer operation. All browser artifacts/server/browser
were cleaned by existing finally. Owned focused/affected/lint/browser logs remain
only until results are recorded and are then unlinked exactly.

Fresh final full corepack pnpm check passed: 32/32, zero cached, 3m52.881s; dashboard discovered 390 tests. Existing intentional fault/warning fixtures remain unchanged. All owned focused/affected/lint/architecture/browser/first-browser/full logs are removed after this record. No debug bypass/probe or owned resource remains; reusable local prerequisites unchanged. Hosted ingestion and real backend product acceptance remain 470.

Clean-candidate regression: 25/25 client/report/recovery/isolation tests, docs 15 active/466 task documents and diff whitespace pass. Exact rerun log removed.
