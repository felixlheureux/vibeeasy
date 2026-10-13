# Task 448 — Prove Errors Are Diagnosable in Tools, Cloudflare and Sentry

**Status:** Queued — 2026-10-13. **Priority:** P0 acceptance. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:**442–447. **Next:** resume [434](434-container-browser-hosted-acceptance.md), then418–421 and independent324/339.
**Type:** Integrated acceptance, not exploratory implementation.

## Task-size / engineering-quality gate

One verdict on implemented diagnostic fidelity. Two acceptance milestones using existing development deployment, private diagnose, Sentry event/source-map and native/protocol fixtures. Independent defects route to the smallest owner task; no monitoring platform or alert campaign.

**A/B:** actual owned native/Workflow failure → source/terminal capture → REST/MCP explanation → searchable Cloudflare occurrence/diagnose → Sentry event with original cause and source location.
**C:** distinguish generated/queued/accepted/ingested/queryable; waiting for real ingestion is bounded by existing fixture policy. No replay of uncertain product mutations to get another log.
**D:** synthetic Project/users/causes and distinctive nonsecret labels plus credential canaries only. Protect Spyro/Sonic Feet Maker and all customer source/data. Existing operator credentials stay out of artifacts.
**E/F:** record exact SDK/Worker/browser/image/artifact/release and deployed observability flags. Current source has Platform development sampling1; verify actual deployment instead of increasing values. Do not change alert rules or send test messages.
**G:** actual retrieved events, not mocked transports, prove capture and symbolication; real SDK/host output proves tool visibility; existing source/preview acceptance remains separate.

## Context / scope

Read AGENTS.md, docs/{README,testing,debugging,beta-defect-runbook,configuration,local-development}.md,441 and442–447 completion evidence, TEMPLATE.md. Inspect actual deploy/source-map scripts, existing Sentry acceptance, diagnose adapter and cloud fixture ownership/cleanup.

434 is separate and already has an established scope. A matching development rollout may serve both tasks when their candidates align; do not amend434's acceptance, waive it or interrupt its admitted operations.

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

## Acceptance criteria

- [ ] A real tool failure can be followed through actionable response, Cloudflare/diagnose and Sentry by exact correlation.
- [ ] Original deep causes, meaningful type/message/phase and symbolicated origin survive actual native/RPC/SDK boundaries.
- [ ] Source/recovery and background failures remain visible with unchanged unknown/terminal behavior.
- [ ] Auth and dashboard event fidelity is retrieved from the actual matching release.
- [ ] Credential/payload exclusions, expected-outcome silence, grouping and diagnostic-delivery isolation are proved.
- [ ] Fresh gate, matched rollout, actual host/provider evidence and exact cleanup are recorded without overclaiming.

## Stop / completion

Close441 only on the obtained evidence. Update implemented docs/runbook and queue, retaining completed historical records and unverified limits. Use TEMPLATE completion fields plus one evidence table of source failure, tool output, Cloudflare occurrence, Sentry event/source frame, host, redaction and cleanup. Then resume434/current queue; no opportunistic monitoring redesign.
