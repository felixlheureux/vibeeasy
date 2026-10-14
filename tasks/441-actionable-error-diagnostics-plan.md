# Task 441 — Preserve Actionable Errors from Runtime to Operator and Agent

**Status:** Follow-up required — 2026-10-14; initial 442–448 completed with 448's explicit supported-host deferral. Remaining gaps are owned by 449. **Priority:** P0 developer usability. **Parent plan, not executable.**
**Children:** [442 private evidence](442-preserve-private-error-evidence.md) → [443 native propagation](443-native-error-propagation.md) → [444 server Sentry](444-actionable-server-sentry-events.md) → [445 tool errors](445-actionable-rest-mcp-errors.md) → [446 dashboard diagnostics](446-actionable-dashboard-exceptions.md) → [447 background failures](447-background-failure-cause-preservation.md) → [448 hosted acceptance](448-error-diagnostics-hosted-acceptance.md).
**Historical planning baseline:** main 029961eabe0d1b06245d105ce4f521c6077ef356. 429–433 and 436–440 are complete locally; 434 is queued for integrated development acceptance. Preserve their evidence and any already-admitted work. This human-requested correction is next before starting another queued workstream; after 448 execute local/deterministic performance 324–337, then resume 434, execute cloud performance 339–345 immediately afterward, and continue with 418–421. The 2026-10-13 queue change preserves this diagnostic scope and all admitted work.

## Current follow-up handoff — 2026-10-14

The human requested a full remaining-flow review and required fixes ahead of final acceptance/performance work. [449](449-remaining-error-visibility-plan.md) records the current source audit and official/pinned research; executable 450–469 repair the remaining loss points, and [470](470-remaining-error-visibility-acceptance.md) supplies fresh expanded acceptance. 448 closed concurrently with actual hosted evidence and cleanup; preserve its completed record. Its initial case coverage does not prove the newly discovered upstream loss points. Use the [queue](README.md) for current order. Only maintenance scheduling has an identified behavior redesign; other children extend existing authoritative error paths.

## Human direction / goal

Errors are currently obscured by generic wording, dropped fields and overly broad privacy transformations. Preserve original tool/provider/runtime failures, their messages and causes, and make operator diagnostics directly useful in Sentry and Cloudflare. Apply targeted credential/data redaction at output boundaries; do not erase the explanation of the failure.

Keep original errors through internal layers. Add semantic wrapping only where a boundary actually changes the meaning, such as an uncertain side effect, and retain the cause and context. Public stable code/retry/next_action remain useful metadata alongside an actionable authorized cause. Unknown outcome remains unknown; better diagnostics must not authorize retries, resets, workspace wake or recovery.

## Findings from current source

| Owner | Confirmed information loss / limitation |
| --- | --- |
| apps/platform/src/sentry.ts and apps/auth/src/sentry.ts | Fixed locally in444: meaningful bounded redacted names/messages, linked cause/aggregate mechanisms, operational correlation and exact debug-ID frames; real SDK40/40 + Auth11/11 + artifacts3/3 and fresh gate32/32 passed. Hosted ingestion/grouping/symbolication remains448. |
| control-panel/src/lib/errors/sentry.ts | Fixed locally in446: bounded targeted-redacted messages/custom types, same-type causes/aggregate mechanisms and allowed function/asset/debug-ID frames; actual SDK8/8, compiled App/map/reset proof and fresh gate32/32 passed. Hosted ingestion/symbolication remains448. |
| platform/src/observability.ts | Fixed locally in442: bounded versioned graph preserves deep/aggregate/provider evidence and native copies; independent console/defect attempts and nonrecursive fallback preserve product errors. Focused42/42 and fresh gate32/32 passed. Hosted retention remains448. |
| scripts/diagnose/{model,render}.ts | Fixed locally in442: actual emitted graph survives JSON/text with same-type cause and aggregate relationships; old flat/nested records stay useful with incomplete provenance. Diagnose/adapter44/44 passed; hosted query proof remains448. |
| sandbox/native-process.ts | Fixed locally in443: bounded concrete native reason/exit/phase retained; image supervisor no longer discards unknown infrastructure messages; actual workerd RPC source stack/caller reference and settlement causes proven. Hosted retention remains448. |
| sandbox/processes.ts | Fixed locally in443: bounded redacted restricted startup tails, recognized failure summary and truthful delivery reference; log-read/cleanup causes survive and failed observation propagates. Focused131/131, PostgreSQL22/22, native proof and fresh gate32/32 passed. Hosted retention remains448. |
| error catalog/capture policy | Fixed locally in444: contracts-owned operator reporting captures source/recovery blockers as errors independently of public expected/inspect_first semantics; handled provider failures are operational warnings, ordinary validation/access/not-found and customer command/compiler outcomes stay quiet. Hosted proof remains448. |
| publicError/mcpToolError | Fixed locally in445: canonical bounded actionable explanation/phase, targeted privacy and real request/operation correlation; actual REST/modern/legacy SDK40/40, focused118/118, contracts16/16, AX26/26 and fresh gate32/32 passed. Unknown outcomes/source fences and completed command results remain unchanged. Named-host wrappers/rendering and hosted correlation remain448. |
| deployments/{workflow,workflow-runner}.ts | Fixed locally in447: admission and phase originals captured before nonretryable mapping; canonical database cleanup preserves primary/secondary causes, phase observations retain their reason, and maintenance capture/reschedule keeps intent and source truth. Actual Workflow/PostgreSQL16/16, workerd23/23 and final fresh gate32/32 passed. Hosted background correlation/ingestion remains448. |
| development deployment generator | Already enables Platform invocation logs, logs/traces and sampling 1. Source configuration is not proof of currently deployed settings or retention/query success. |

These are source findings, not an audit of live Sentry/Cloudflare accounts or proof of the cause of a past customer incident. No live logging access was available in this authoring session.

## Approved diagnostic policy

- Original message, type, cause/AggregateError chain, stack/source location, phase, provider operation/code/status/request ID and request/operation/Project/release correlation are diagnostic evidence. Preserve useful fields through known boundaries.
- Sentry receives meaningful redacted first-party/operator failure messages and causes, with symbolication intact. Generic “Unexpected … defect” substitution is removed. Normal validation/auth denial/not-found outcomes stay quiet; infrastructure failures and source/recovery blockers are observable even when handled.
- Cloudflare gets bounded structured error evidence plus a native redacted Error. Native source capture occurs before RPC if the originating stack would otherwise be lost. Capture once per logical occurrence; link boundary summaries using the same server-owned correlation.
- Authorized REST/MCP callers receive an actionable sanitized explanation, failing phase and relevant original error code/status, plus correlation and recovery metadata. Raw credentials, provider dumps, internal stacks/SQL data or another Project's data are not made public.
- Redact actual credentials, authorization/cookies, signed URL components, secret assignments and known secret values. Do not collect request bodies, customer source, full environment, arbitrary payloads or every successful command output. Bounded failure-only process tails use the existing restricted diagnostic path and remain distinguishable from the exception summary.
- No silent fallback to success, empty output or unavailable without recording why observation failed. Secondary cleanup/logging failures must not replace the primary error. Delivery failure is distinguishable from successful ingestion; no recursively logged telemetry failures.

## Research and implementation consequence

Checked 2026-10-13: [Cloudflare RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/) documents enhanced propagation of serializable own properties/cause, but not original stack or custom prototype. The current Platform compatibility date is 2026-09-21, after the documented default; inspect both ends and actual workerd behavior instead of building a new error transport prematurely.

[Workers console exception support](https://developers.cloudflare.com/changelog/post/2026-08-24-preserve-exception-info/) preserves native exception fields; [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) supports structured queryable logs. These do not guarantee that a swallowed error gets logged or that nested Error objects become searchable JSON.

Pinned Sentry 11.6.0 [LinkedErrors source](https://github.com/getsentry/sentry-javascript/blob/11.6.0/packages/core/src/integrations/linkederrors.ts) follows cause and aggregate errors; blanket message replacement is VibeEasy policy, not an SDK requirement. [Sentry scrubbing guidance](https://www.sentry.help/en/articles/13964268-what-are-sentry-s-data-scrubbing-options) distinguishes SDK-side filtering before transmission from server-side scrubbing. Preserve restrictive payload collection while retaining redacted exception evidence.

## Execution / acceptance

Use TEMPLATE.md and docs/task-authoring.md. Each child owns a small diff and its focused proof; no new logging service, generic error framework, tracing migration, protocol replacement or SDK upgrade. Retain completed 111–113/147–149/411 and source/preview task records; their old privacy prescriptions do not override this explicit human correction.

448 must retrieve actual diagnostic evidence for one synthetic failure across tool response, Cloudflare and Sentry; prove original causes/source frames survive, not just that captureException was called. Verify absence of credential canaries and preserved unknown-outcome semantics. Reuse one matching development rollout with 434 when practical without merging or waiving either acceptance scope. Missing hosted access stays pending.

Close only after all confirmed loss points above have an implemented owner and actual proof. Additional independent defects become small follow-ups; no repository-wide mechanical catch replacement. No customer-Project reproduction, source recovery, production infrastructure or alert-message campaign.


## Mandatory handoff and completion evidence

This section applies to every child. Read the entire selected task and its case matrix before coding. Matrix rows are required proof of that task's existing outcome, not optional suggestions or authorization for a broader rewrite. Combine related rows in a small number of meaningful fixtures. Reuse current valid proof when it runs against the candidate; do not create one redundant test per sentence.

Before editing, record in the selected task's work/completion evidence:

1. The starting commit, predecessor status, actual authoritative functions, expected implementation files and the existing pattern being reused.
2. Each relevant external capability's resolved lockfile version/runtime, official source inspected, guarantee versus observation, and resulting implementation decision. A package.json range alone is not the pinned version.
3. Capture ownership before/after each boundary, available correlation, and the exact caller/product outcome that must remain unchanged.
4. The chosen retained fields, targeted redaction, traversal/output bounds and their existing owners. Public bounds belong to contracts; local serializer details remain local. No unexplained duplicate limits or new environment variables.
5. The focused commands, runner configuration, fixture prerequisites and expected case discovery. Name any native/provider access that is not available before claiming the associated proof.

Do not close a task with only a summary such as “improved logging”, “privacy tests pass” or “all checks green”. Append the TEMPLATE completion report and this compact ledger, using real results:

| Required case / criterion | Changed owner or existing correct path | Test name and exact command / retrieved artifact | Observed retained evidence and product outcome | Status |
| --- | --- | --- | --- | --- |
| Every case ID in the child and acceptance criteria 1–6 | File plus function; no placeholder | Exact candidate, selector, result/count or protected evidence reference | Specific message/code/phase/cause and relevant exclusions | Passed / failed / blocked |

Link each acceptance checkbox to its ledger rows. A row can cover multiple criteria. “Not applicable” needs a concrete current-code reason showing the path does not exist or the invariant is already proved; it cannot excuse a named confirmed loss point or required hosted boundary. Record exact replacement proof if upstream behavior requires a different mechanism. Failed, skipped, zero-selected, unconfigured or inaccessible required proof leaves that criterion unchecked. Do not mark a task complete and bury missing required evidence in prose.

Each implementation child supplies one bounded synthetic before/after example from its **actual output boundary**, with distinctive nonsecret cause text. Include the original fixture, retained messages/types/codes, correlation, removed canary classes, truncation behavior and capture count. Handwritten desired JSON, snapshots with no useful-content assertions, a mocked capture call, or an SDK event ID alone cannot stand in for the emitted envelope, real RPC result or retrieved hosted event being claimed.

### Responsibility and handoff map

| Evidence or decision | Implementing owner | Required consumer / final proof |
| --- | --- | --- |
| Bounded private cause/aggregate graph, safe operational fields, context merge, independent sink attempts | 442 | Actual console projection and diagnose JSON/text; reused by later server work |
| Native stderr/startup failure, origin stack before RPC, settlement secondary causes | 443 | Supported RPC fields plus correlated origin occurrence; 445 public summary and 448 retrieval |
| Auth/Platform Sentry exception content, reporting policy, grouping and delivery lifetime | 444 | Real SDK envelopes and matching source-map metadata; 448 ingested events |
| Public explanation/phase/code bounds and REST/MCP serialization | 445 | Canonical contracts and actual clients, including text-only consumption; 448 named host |
| Dashboard exception/cause content and first-party asset identity | 446 | Actual browser SDK envelope/compiled boundary; 448 hosted event |
| Workflow admission/phase and maintenance terminal evidence | 447 | Original reason and preserved durable/retry behavior; 448 background occurrence |
| Deployed configuration, matching artifacts, queried Cloudflare/Sentry records and cleanup | 448 | Final operator/agent acceptance, with actual evidence links/IDs |

A later child consumes earlier work; it does not implement a second serializer, capture owner or competing reporting policy. If a predecessor is defective, identify the exact gap and route the smallest fix without silently rewriting its completed record. Preserve all already-admitted work and re-read main before updating the queue.

### Fidelity and delivery rules that cannot be waived

- **Preserve before projecting.** Do not replace an error simply to change its label. A semantic wrapper keeps the original cause and necessary uncertainty/fence semantics. Protect the original message, name, stack, cause and aggregate members from mutation; side metadata may use the existing owner.
- **Redact the sensitive substring, retain the reason.** Prove a useful nonsecret message survives beside each canary. A redactor that turns every error into “Unexpected defect”, an empty string or a code-only label fails even if no secret remains. Retained source locations must not introduce snippets of customer source.
- **Bound traversal as well as output.** Cap depth, aggregate fanout/node count, strings and total serialized size before unbounded expansion. Show why the last visible cause may be only the deepest retained cause; aggregate graphs have no single arbitrary “root”.
- **Separate occurrence from delivery.** Server-owned occurrence identity can exist before emission. Logging attempted, SDK queued/accepted, ingestion and queryability are different facts. Never label a newly generated ID proof of retained diagnostics. A serialized ID from customer data cannot suppress capture.
- **Separate transports from meaning.** A tool's domain code, JSON-RPC protocol error and host-added wrapper are different records. HTTP 200 carrying MCP isError is still a failed tool operation; do not use HTTP status alone as proof of success.
- **Retain the first failure and actual uncertainty.** Secondary cleanup, serializer or transport errors must remain distinguishable, not erase the primary explanation. Do not claim a failed settlement succeeded or make an uncertain side effect retryable to preserve a convenient error type.
- **Do not expand collection.** Keep request bodies, headers/cookies, environment dumps, arbitrary provider objects and full command output out. Selected failure-only tails stay in their restricted existing sink. This does not justify deleting useful exception content.
- **Verify at the claimed boundary.** Unit proof establishes local behavior; a real SDK envelope establishes emitted content; actual workerd establishes RPC behavior; only retrieved matching provider records establish hosted ingestion and symbolication.

### Closure and defect routing

442–447 may complete their specified local/runtime proof while explicitly handing hosted evidence to 448. They may not claim “Sentry/Cloudflare fixed in development” before 448 retrieves it. 448 cannot accept old-release records, mocked ingestion or a previously uploaded map as evidence for the new candidate.

Record each confirmed finding in the table above as fixed, already-correct-with-proof, or unresolved with an owning task. The parent remains open while a required loss point or hosted criterion is unresolved. If an implementation exceeds the task-size gate, split the remaining independently mergeable work, preserve this evidence contract and update the queue; do not silently drop cases or turn an acceptance task into a broad implementation.

