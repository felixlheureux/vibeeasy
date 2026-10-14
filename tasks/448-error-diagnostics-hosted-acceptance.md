# Task 448 — Prove Errors Are Diagnosable in Tools, Cloudflare and Sentry

**Status:** Queued — 2026-10-13. **Priority:** P0 acceptance. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** 442–447. **Next:** [324](324-test-performance-baseline-and-proof-inventory.md) through 337 under parent 323, then resume 434, execute cloud performance 339–345, and continue with 418–421.
**Type:** Integrated acceptance, not exploratory implementation.

## Task-size / engineering-quality gate

One verdict on implemented diagnostic fidelity. Two acceptance milestones using existing development deployment, private diagnose, Sentry event/source-map and native/protocol fixtures. Independent defects route to the smallest owner task; no monitoring platform or alert campaign.

**A/B:** actual owned native/Workflow failure → source/terminal capture → REST/MCP explanation → searchable Cloudflare occurrence/diagnose → Sentry event with original cause and source location.
**C:** distinguish generated/queued/accepted/ingested/queryable; waiting for real ingestion is bounded by existing fixture policy. No replay of uncertain product mutations to get another log.
**D:** synthetic Project/users/causes and distinctive nonsecret labels plus credential canaries only. Protect Spyro/Sonic Feet Maker and all customer source/data. Existing operator credentials stay out of artifacts.
**E/F:** record exact SDK/Worker/browser/image/artifact/release and deployed observability flags. Current source has Platform development sampling 1; verify actual deployment instead of increasing values. Do not change alert rules or send test messages.
**G:** actual retrieved events, not mocked transports, prove capture and symbolication; real SDK/host output proves tool visibility; existing source/preview acceptance remains separate.

## Context / scope

Read AGENTS.md, docs/{README,testing,debugging,beta-defect-runbook,configuration,local-development}.md, 441 and 442–447 completion evidence, TEMPLATE.md. Inspect actual deploy/source-map scripts, existing Sentry acceptance, diagnose adapter and cloud fixture ownership/cleanup.

434 is separate and already has an established scope. A matching development rollout may serve both tasks when their candidates align; do not amend 434's acceptance, waive it or interrupt its admitted operations.

## Acceptance playbook

### Milestone 1 — final candidate and evidence inventory

Run fresh deterministic gate for the credible final candidate. Verify exact artifacts/source maps/DSNs/log settings and recorded native/RPC/SDK proof. Follow existing matching development deployment procedure; no production infrastructure. If account access is absent, name the missing access and leave hosted criteria pending, not “passed locally”.

### Milestone 2 — retrieve meaningful end-to-end diagnostics

Use a compact existing fixture set:
1. A failed platform-owned native/startup operation with a distinctive cause and nested Error of the same type. Authorized REST/MCP text shows actionable cause/phase and truthful retry metadata; query its exact error/operation identity in Cloudflare and pnpm diagnose. Retrieve the Sentry event with linked cause and symbolicated origin, not only a generic terminal wrapper.
2. A synthetic source/recovery blocker and one background terminal failure prove operator capture and preserved inspection/terminal policy; reuse controlled fixtures without inducing uncertain customer writes.
3. One Auth and one compiled dashboard defect prove the other modified Sentry adapters retain useful messages/frames, without account/credential/form leakage.
4. Existing SDK protocol proof plus one named supported host observation establishes actual tool text behavior. Record host-added INVALID_ARGUMENT or other wrapper separately if it persists; the canonical domain cause must remain visible.
5. Negative fixtures verify credential canaries/request bodies/preview URLs absent, ordinary validation quiet, one occurrence grouped/correlated correctly and diagnostic delivery failure unable to alter product behavior.

Use exact existing query windows/release and bounded retrieval. Diagnose missing evidence by the first failed boundary (capture, lifetime, SDK envelope, upload, ingestion, sampling, query target, retention or renderer); no vague “security filtered it” closure. Native stdout tails need only their protected owner path, not copying arbitrary output into every Sentry event.

## Verification / failure routing

Record commands/selectors, counts, exact serving releases and sanitized event IDs/sample cause text. No-tests-selected, skipped credentials, SDK enqueue success or source-map upload alone is not hosted proof. Do not run an expanding failure matrix or repeat broad cloud tests after each edit. Route defects → small owning fix → focused regression → required final gate.

Clean exact fixture-owned resources and temporary fault injection; keep bounded redacted evidence and no public raw logs. Report absent evidence honestly. Do not test Slack/email alert delivery under this task.


## Candidate preflight and required evidence ledger

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). This is a final acceptance of implemented behavior, not permission to experiment on customer incidents. Read 442–447 case ledgers first. A missing required local/RPC/envelope proof is a predecessor gap, not something to paper over with a broad cloud run.

Before rollout/fault injection, fill in:

| Required fact | What must be recorded |
| --- | --- |
| Candidate and implementation | Commit containing 442–447; their completion/proof references; fresh deterministic command/result against that candidate |
| Serving artifacts | Actual deployed Auth/Platform/dashboard versions, environment, container image identity where involved, release strings, compiled asset/debug IDs and exact source-map artifact association |
| Logging target | Actual Worker/DO/Workflow owner, deployed observability settings including sampling, account/environment and supported query window/retention; source configuration alone is insufficient |
| Sentry target | Correct service project/environment/release, matching DSN configuration and available event-read access; no token or full credential recorded |
| Fixture ownership | Synthetic Project/user/resource receipts, fault point, distinct nonsecret message labels, secret-shaped inert canaries, expected product outcome and exact cleanup responsibility |
| Observation method | Exact tool/SDK protocol/host version where available, invocation/result capture, Cloudflare/diagnose query and Sentry retrieval method |
| Stop/recovery | Bounded wait/poll policy already owned by the fixture, safe cleanup after failure and non-replay handling for unknown outcomes |

Use the existing documented development deployment procedure and approved scopes. Do not rebuild after source-map upload and then assume the earlier map matches. Record any component intentionally unchanged and prove the served artifact is the expected one. If a required access/configuration fact cannot be obtained, record that precise blocker and leave affected acceptance pending; do not claim absence of an error event proves absence of a defect.

For each required occurrence below, retain one row with:

~~~text
case ID / synthetic occurrence label
candidate + serving release / UTC occurrence and query interval
fault boundary + exact expected nonsecret original reason
actual product outcome / retry / next_action / source-or-terminal fence
tool response error_id / real request and operation identities where available
origin and caller Cloudflare record IDs or protected query reference
diagnose JSON + text excerpt where the Platform CLI applies
Sentry service / event ID / issue ID / release / retrieved cause and source frame
host name + raw tool result versus host-added wrapper, where applicable
whole-output canary/exclusion check / useful-content assertion
resource receipt / cleanup result / residual evidence location
verdict and concrete missing boundary, if any
~~~

The entry must contain observed values, not placeholders or desired JSON. Store bounded redacted evidence in the repository's existing acceptance/report convention; do not publish raw logs, credentials, full signed preview URLs or customer source. One occurrence may cover several assertions; label the coverage explicitly.

## Required hosted cases and boundary proof

| ID | Required occurrence | Minimum actual evidence |
| --- | --- | --- |
| 448-A | One controlled **platform-owned** native/startup failure reached through the real tool path | Authorized tool output retains the concrete reason/phase and safe retry metadata; same occurrence found in Cloudflare, actual diagnose JSON/text and retrieved Platform Sentry event; retained native reason plus linked originating first-party frame |
| 448-B | One synthetic source-continuity or recovery blocker | Safe actionable tool explanation, exact inspection fence unchanged, retrieved operator event/cause despite handled public classification; no save/reset/release of protected customer state |
| 448-C | One background terminal failure through actual Workflow or maintenance invocation | Original cause/phase/operation identity retrieved in owning logs and Sentry; observed durable terminal/pending state consistent with 447; no fallback to a generic terminal label |
| 448-D | One controlled unexpected Auth defect | Retrieved Auth event retains original reason/cause and symbolicated matching Auth frame; relevant Auth Worker evidence used instead of pretending Platform diagnose queries Auth |
| 448-E | One compiled dashboard boundary defect | Retrieved dashboard event retains original reason/causes and correct symbolicated first-party source location; existing fallback/recovery works; asset/release/debug ID verified |
| 448-F | One named officially supported agent host observes the owned tool failure | ChatGPT or Claude receives the useful canonical explanation; raw VibeEasy tool text, actual host representation and any host-added INVALID_ARGUMENT recorded separately; SDK-only fixture is not host observation |
| 448-G | Secret exclusion, expected quiet outcomes and occurrence/grouping controls using the above fixtures | Full retrieved payloads retain useful text but exclude inert canaries/forbidden collected data; one deliberate normal validation outcome does not create a defect; repeated controlled same defect groups coherently without per-hop duplicates |
| 448-H | Diagnostic delivery isolation and final cleanup |442–447's actual transport/runtime failure evidence matches the candidate; no cloud outage needed solely to repeat it; product recovery still usable; all owned temporary faults/resources removed and residuals accounted for |

For 448-A choose a platform-owned failure that is meant to be reported by 444. A customer's ordinary compiler/test exit alone is not a platform defect and must not be reclassified just to force a Sentry event. Where the low-level origin is a native process, preserve its failure reason and the actual first-party capture/call-site frame; do not fabricate JavaScript source maps for a native executable.

For 448-G, a second deliberate **safe synthetic** occurrence may prove grouping. This is not permission to retry an unknown customer mutation. Compare event and issue identities and capture owners; repeated delivery of the same request and a new occurrence are different claims. Narrow protocol/canary combinations already proved locally need not all be rerun in hosted environments; inspect complete retrieved envelopes for the hosted fixtures, including provider-added fields.

## Exact query path and missing-evidence procedure

For Platform occurrences, reuse current CLI arguments from the runbook; substitute only actual IDs already returned/recorded:

~~~sh
corepack pnpm diagnose "$ERROR_ID" --env development --since 30m --limit 50 --json
corepack pnpm diagnose "$OPERATION_ID" --kind operation_id --env development --since 30m --limit 50 --json
~~~

Set those shell variables from the observed fixture evidence, never from a guessed ID or secret. Use the same query without --json for human rendering. The shown window/limit are existing runbook examples; use the current supported fixture policy and recorded actual interval rather than widening indefinitely. Query the native/background owning service separately if its record is outside the CLI's Platform scope.

If evidence is missing, identify the **first unproved transition**: fault happened → owner captured → bounded record/envelope emitted → invocation lifetime completed → provider accepted → correct project/release ingested → query returned → renderer retained cause. Report exact inspected records/config and distinguish “no matching result in this query” from “no event exists”. A Sentry event ID, console call, HTTP 200 or source-map upload receipt establishes only its own stage.

Use existing bounded polling for eventual ingestion; no arbitrary sleep/replay loop or timeout increase. Route a confirmed gap to the smallest owner fix, preserve first evidence, then rerun the focused failed case and required final-candidate gate. Do not broaden the fixture matrix without a concrete unresolved question.

## Completion decision

Map 448-A–H and all six acceptance criteria to the completed ledger. State each result as local verified, hosted verified, failed or blocked. Keep 441 open if any required causal evidence, supported-host observation, matching source frame or cleanup is unresolved. Local success cannot be relabelled hosted success.

Remove temporary fault injection/debug routes and preserve only bounded redacted evidence. Verify the cleaned final candidate and exact serving versions according to the existing acceptance workflow; if cleanup changes shipped code, the final candidate must include that change and its required fresh proof. Do not leave an old fault-enabled deployment serving while reporting cleanup complete. Update the queue truthfully; next is 324–337 by human direction, followed by 434 under its separate acceptance scope.

## Acceptance criteria

- [ ] A real tool failure can be followed through actionable response, Cloudflare/diagnose and Sentry by exact correlation. **Proof: 448-A/F.**
- [ ] Original deep causes, meaningful type/message/phase and symbolicated origin survive actual native/RPC/SDK boundaries. **Proof: 448-A/C/D/E.**
- [ ] Source/recovery and background failures remain visible with unchanged unknown/terminal behavior. **Proof: 448-B/C.**
- [ ] Auth and dashboard event fidelity is retrieved from the actual matching release. **Proof: 448-D/E.**
- [ ] Credential/payload exclusions, expected-outcome silence, grouping and diagnostic-delivery isolation are proved. **Proof: 448-G/H.**
- [ ] Fresh gate, matched rollout, actual host/provider evidence and exact cleanup are recorded without overclaiming. **Proof: 448-A–H.**

## Stop / completion

Close 441 only on the obtained evidence. Update implemented docs/runbook and queue, retaining completed historical records and unverified limits. Use TEMPLATE completion fields plus one evidence table of source failure, tool output, Cloudflare occurrence, Sentry event/source frame, host, redaction and cleanup. Then start 324 under parent 323; resume 434 only after 337 under the current queue. No opportunistic monitoring redesign.

