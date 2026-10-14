# Task 450 — Keep Diagnostic Correlation When a Sink Fails

**Status:** Complete — local boundary proof and fresh deterministic gate passed on 2026-10-14; hosted retrieval remains Task 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 449 planning preflight. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Give one failure a stable occurrence identity independent of diagnostic sink delivery. Scope is the existing capture method and its callers' receipt interpretation. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** REST/MCP or background owner → Telemetry.capture → protected console projection and platformDefectCapture. Reuse capture-once state and existing native-origin receipt semantics.

**State, trust and configuration:** Occurrence identity is diagnostic metadata, never business truth or proof of ingestion. Per-invocation dedupe must not suppress a later independent occurrence. Keep existing bounded projections/configuration; no new timeout, queue or global cache.

**Applicable rule → owner → proof:** Error fidelity → `apps/platform/src/observability.ts` capture/WeakMap → actual console projection and Sentry callback/envelope retain the same ID despite one sink failing. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Give one failure a stable occurrence identity independent of diagnostic sink delivery. Today a working Sentry sink can receive an occurrence that the public caller cannot reference. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/observability.ts` — capture, emit status and dedupe.
- `apps/platform/src/sentry.ts` — callback/event identity consumer.
- `apps/platform/src/observability.test.ts` — console-failure cases currently expect an undefined reference.
- `apps/platform/src/sandbox/project-sandbox.ts` — native origin receipt consumer; preserve truthful `emitted` semantics.

**Confirmed gap at the planning baseline:** `capture` invokes the defect sink but returns undefined before storing capture identity when console emission fails. A second capture can allocate another ID. Native origin receipt delivery is a separate existing concern. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Allocate/reuse an occurrence reference even when a sink fails; do not label an unaccepted record emitted or ingested.
- Attempt configured sinks independently; a synchronous throw or rejected delivery must not replace the product error or create recursive capture.
- Keep source-origin reference versus terminal occurrence distinction; no global fingerprint dedupe.

**Expected to change:** observability.ts and its focused tests. **May change:** native receipt interpretation or Sentry identity handoff only if the current API conflates identity with delivery. **Do not change:** redactor replacement, new public schema, retry semantics, Sentry sampling/alert settings. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Recheck pinned Sentry 11.6.0 capture/enqueue semantics and the repository's actual envelope event-ID assignment. Which result means an ID exists, which means local emission, and which requires retrieval? Cloudflare logging/source-map delivery is not synchronous ingestion; retain separate statuses. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Separate occurrence identity from delivery

1. Trace all capture return-value and native receipt consumers; name which require an identity versus a confirmed local emit.
2. Store the request-scoped identity before sink work can fail, preserving the existing reference for the same occurrence/cause graph.
3. Represent or preserve per-sink local status through the existing seam; do not make native callers claim an origin log exists when it does not.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove independence and caller correlation

1. Exercise console failure with surviving defect capture, the inverse, both failing and repeated capture through a real REST/MCP response owner.
2. Replace only obsolete undefined-ID expectations with positive identity, capture-count and truthful-delivery assertions; preserve all redaction and product-outcome checks.
3. Check a new invocation still reports the same error kind independently and record a real emitted envelope/reference example.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 450-A | Console throws; Sentry path accepts locally | Public/reference ID is stable; only Sentry local acceptance is claimed; original message survives. |
| 450-B | Sentry path throws; console emits | Console occurrence remains usable; product error/response is unchanged. |
| 450-C | Both sinks fail and capture is called twice | No recursive failure, no new ID for that occurrence, no false delivered claim. |
| 450-D | Origin projection cannot emit before RPC | Caller can describe missing origin evidence truthfully; it cannot invent a searchable native receipt. |
| 450-E | Same error kind in a later invocation; oversized/cyclic cause | Later occurrence is not suppressed; existing bounded partial/redaction behavior remains. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/observability.test.ts src/sentry.test.ts src/mcp/tools.test.ts
```

Use actual serialization/response assertions; the callback spy alone is insufficient. Native receipt changes also require the existing workerd RPC regression selected from Task 443's completion ledger. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 verifies an ID from the user-visible boundary resolves to whichever configured destination actually accepted the event and does not describe local acceptance as ingestion. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` and `docs/code-architecture.md` only if identity/receipt semantics need clarification. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Console failure no longer removes a usable occurrence reference or defeats per-invocation dedupe.
- [x] Both sink directions preserve the product error and useful cause; no sink recursively captures itself.
- [x] Native `emitted`/partial-origin receipts remain truthful and distinguish unavailable delivery from missing identity.
- [x] Existing bounds, targeted redaction and later independent occurrence capture remain intact.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.



## Execution record — 2026-10-14

Pre-implementation assessment: one outcome, two coupled capture/receipt owners,
no new public schema, configuration or delivery mechanism. Authoritative path is
`createMcpToolRunner`/REST owner → `Telemetry.capture` → existing console and
`platformDefectCapture`; native `captureNativeOrigin` requires delivery evidence,
while response owners require identity. Reuse invocation-owned WeakMap shared by
children. Claim identity synchronously before sinks; no provider/business state,
retry, timeout or global dedupe changes. Untrusted error projections retain
existing bounds/redaction. Docs impact: code-architecture + beta-defect-runbook.

Research: installed `@sentry/cloudflare` and core **11.6.0**, Node **24.19.0**;
repository native workerd compatibility date **2026-09-21**, `nodejs_compat`.
Checked [11.6.0 release notes](https://github.com/getsentry/sentry-javascript/releases/tag/11.6.0)
and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
Sentry API docs fetch returned unsupported Markdown content; authoritative pinned
`core/build/esm/{scope,client}.js` confirms `captureException` returns an SDK ID
before asynchronous processing (even without a client). Existing
`sentry.ts` passes the VibeEasy occurrence ID as `tags.error_id`, retaining a
separate SDK envelope `event_id`. Thus an ID is no ingestion guarantee. The gap
is confirmed; no SDK upgrade or event-ID assignment change is needed. Local
intercepted envelopes prove serialization/acceptance only; 470 owns retrieval.

Before native/full acceptance: question is whether the cleaned candidate preserves
RPC delivery truth and repository invariants. Focused owner tests now pass (82
in four files); cheaper same-isolate tests cannot establish RPC serialization,
and selected tests cannot establish the required complete gate. Native target:
existing exact owned local workerd/Docker fixture, selected 443 RPC cases,
including failed origin sink. Its fixture restores injected methods/console and
settles exact admissions, removes run-owned Docker creations/image tags. Full gate
uses repository-owned deterministic test fixtures; no deploy, provider mutation,
image build or customer-resource reset is required.


First RPC run: existing three cases passed; new failed-origin case failed because
the test's old `scenario !== primary` condition also injected settlement failure
for the new scenario. Received `workspace.outcome_unknown` correctly retained
both native and settlement causes, and `not_emitted` plus allocated ID crossed
RPC truthfully. Hypothesis: fixture branch, not capture behavior; restrict
settlement injection to its two named cases, then rerun the same focused RPC
selector. Native cleanup verified one owned creation, zero residue.


### Boundary evidence ledger

Final code owners: `observability.ts` capture/captureReceipt, native-error.ts
captureNativeOrigin. No Sentry adapter/SDK, redactor, public schema or retry change.

**Unit command U:**
`corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/observability.test.ts src/sentry.test.ts src/mcp/tools.test.ts src/sandbox/native-error.test.ts`
— **82 passed, 4 files**, zero skipped (clean focused repeat).

**RPC command R:**
`corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/project-sandbox.runtime.test.ts -t '443 real RPC'`
— **4 passed, 7 intentionally unselected**, one file. Exact fixture image
`sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a`;
cleanup verified one owned creation and zero residue. This selected regression
proves actual workerd RPC, not container source or hosted ingestion.

| Case | Current boundary / executed test | Retained evidence + unchanged product outcome | Result |
| --- | --- | --- | --- |
| 450-A | U: sentry.test.ts, `450-A/E correlates actual MCP text…` → runner/capture/real SDK transport | Repeated MCP text retains one error_id; exactly one envelope has matching tags.error_id and separate 32-hex SDK event_id. Console receipt says sink_failed. Useful filesystem reason survives; canary absent. | Passed |
| 450-B | U: tools.test.ts `450-B/C…defect` and `async_defect`; retained Sentry transport rejection owner | Console record and public error share ID; sync throw/async rejection emits one bounded failure signal; cause retained, response code/backoff and request/operation unchanged. | Passed |
| 450-C | U: tools.test.ts `450-B/C…both`; observability failed-sink test | Two responses identical; one console attempt and one defect attempt, stable ID, console sink_failed, throwing fallback contained; product cause unchanged. | Passed |
| 450-D | U: native-error.test.ts failed-sink case; R: `443 real RPC…origin_sink_failed` | Native Error retains message/cause/code and allocated ID, receipt not_emitted, no console platform.error or caller origin_error_id invented. Exact compute remains cold, destruction absent. | Passed |
| 450-E | U: `450-A/E…` and retained 442 graph/redaction/rendering owners | Two invocation owners receive the same Error object but distinct IDs/envelopes; oversized cyclic cause marks incomplete, retains useful reason and excludes secret; existing depth/bytes/fanout assertions pass. | Passed |

Synthetic changed-boundary example (U, actual MCP runner/SDK output; generated IDs
shown as aliases): before console failure, MCP had no error_id despite the defect
sink receiving one; after, MCP retains
`{code: workspace.unavailable, retry: backoff, error_id: occurrence-A}` and the SDK
event has `tags.error_id = occurrence-A`, `diagnostic_incomplete = true`, useful
`filesystem refused token=[REDACTED]` evidence. Its SDK `event_id` is distinct.
Repeated response/capture produces no second envelope; a fresh invocation uses
occurrence-B. Native failed-origin RPC returns
`nativeOrigin: {status: not_emitted, error_id: <allocated UUID>}` without claiming
searchability or propagating that ID as origin_error_id.

Implemented: capture identity is claimed synchronously before delivery and shared
through existing cause-graph/child capture state; internal receipt tracks console
acceptance separately. Engineering evidence: existing response owner, selected
projection and native handoff reused; no global cache or business-truth promotion,
no recursive capture, redelivery, generic framework, provider retry or extra config.
Docs updated: code-architecture and beta-defect-runbook clarify identity/delivery.
Hosted/provider/AX: no hosted execution or deployment in this child; 470 must
retrieve the user-visible ID at the destination that accepted it. Public tool
selection/arguments/retry semantics unchanged; no separate AX run required.
Deviations: native receipt owner changed because its old ID-as-emission assumption
would otherwise create a false receipt. The new RPC scenario required explicit
settlement scenario selection; all old assertions/cases remain.
Follow-ups intentionally not done: tasks 451–469, hosted retrieval/host rendering,
delivery retry and SDK/configuration changes. Debug residues: no temporary probes,
files, overrides or resource residue retained; permanent regression assertions
are intentional. Full deterministic acceptance is recorded below when settled.


Final acceptance: fresh `corepack pnpm check` **passed**, **32/32 tasks**, **0
cached**, **4m8.563s**; includes affected Platform typecheck/unit/integration/workerd
and CLI lanes, remaining package/root/starter tests, builds, tooling typechecks,
local live-D1 and static/docs/config/version checks. Existing lint warnings remain;
no gate failed or coverage was weakened. Standalone architecture and docs checks
also passed. Acceptance checkboxes map respectively to A/C, A/B/C, D, E and the
complete ledger/gate. Queue advances to 451; 470 retains hosted handoff ownership.
Final diff/worktree review found only intentional source/test/docs/task changes,
no scratch artifacts, configuration overrides or owned unresolved resources.
