# Task 441 — Preserve Actionable Errors from Runtime to Operator and Agent

**Status:** Queued — 2026-10-13. **Priority:** P0 developer usability. **Parent plan, not executable.**
**Children:** [442 private evidence](442-preserve-private-error-evidence.md) → [443 native propagation](443-native-error-propagation.md) → [444 server Sentry](444-actionable-server-sentry-events.md) → [445 tool errors](445-actionable-rest-mcp-errors.md) → [446 dashboard diagnostics](446-actionable-dashboard-exceptions.md) → [447 background failures](447-background-failure-cause-preservation.md) → [448 hosted acceptance](448-error-diagnostics-hosted-acceptance.md).
**Planning baseline:** main 029961eabe0d1b06245d105ce4f521c6077ef356.429–433 and436–440 are complete locally;434 is queued for integrated development acceptance. Preserve their evidence and any already-admitted work. This human-requested correction is next before starting another queued workstream; after 448 resume434, then418–421 and independent324/339.

## Human direction / goal

Errors are currently obscured by generic wording, dropped fields and overly broad privacy transformations. Preserve original tool/provider/runtime failures, their messages and causes, and make operator diagnostics directly useful in Sentry and Cloudflare. Apply targeted credential/data redaction at output boundaries; do not erase the explanation of the failure.

Keep original errors through internal layers. Add semantic wrapping only where a boundary actually changes the meaning, such as an uncertain side effect, and retain the cause and context. Public stable code/retry/next_action remain useful metadata alongside an actionable authorized cause. Unknown outcome remains unknown; better diagnostics must not authorize retries, resets, workspace wake or recovery.

## Findings from current source

| Owner | Confirmed information loss / limitation |
| --- | --- |
| apps/platform/src/sentry.ts and apps/auth/src/sentry.ts | Both the exception copy and beforeSend replace every message with a generic defect label. Type allowlists and frame reconstruction also remove useful identities/context. |
| control-panel/src/lib/errors/sentry.ts | Replaces the message, retains only one exception and loses the cause chain. |
| platform/src/observability.ts | Private logs already retain redacted Error/cause data, but flattened root cause is only the second nested cause; non-Error records and AggregateError children lose detail. If console capture throws, the same try block prevents the Sentry attempt. |
| scripts/diagnose/{model,render}.ts | Fixed fields do not represent the complete chain; rendered root cause disappears when its type matches its parent's. |
| sandbox/native-process.ts | Nonzero supervisor stderr outside a small category set becomes only “Native supervision failed”. |
| sandbox/processes.ts | Startup collects bounded stdout/stderr into an in-memory WeakMap but exposes category/count only through diagnostics; read-log failure becomes an empty read_error result. |
| error catalog/capture policy | Source-continuity and recovery-required errors are expected, so their causes go to WARN logs but not Sentry. A safety fence requiring operator repair should not disappear because its HTTP/domain classification is expected. |
| publicError/mcpToolError | Current responses give generic catalog prose and omit underlying explanation. The observed host INVALID_ARGUMENT wrapper is not emitted by mcpToolError in this source; verify host transformation separately. |
| deployments/workflow.ts | Admission inspection catches the original failure and throws a fixed NonRetryableError without retaining it. |
| development deployment generator | Already enables Platform invocation logs, logs/traces and sampling1. Source configuration is not proof of currently deployed settings or retention/query success. |

These are source findings, not an audit of live Sentry/Cloudflare accounts or proof of the cause of a past customer incident. No live logging access was available in this authoring session.

## Approved diagnostic policy

- Original message, type, cause/AggregateError chain, stack/source location, phase, provider operation/code/status/request ID and request/operation/Project/release correlation are diagnostic evidence. Preserve useful fields through known boundaries.
- Sentry receives meaningful redacted first-party/operator failure messages and causes, with symbolication intact. Generic “Unexpected … defect” substitution is removed. Normal validation/auth denial/not-found outcomes stay quiet; infrastructure failures and source/recovery blockers are observable even when handled.
- Cloudflare gets bounded structured error evidence plus a native redacted Error. Native source capture occurs before RPC if the originating stack would otherwise be lost. Capture once per logical occurrence; link boundary summaries using the same server-owned correlation.
- Authorized REST/MCP callers receive an actionable sanitized explanation, failing phase and relevant original error code/status, plus correlation and recovery metadata. Raw credentials, provider dumps, internal stacks/SQL data or another Project's data are not made public.
- Redact actual credentials, authorization/cookies, signed URL components, secret assignments and known secret values. Do not collect request bodies, customer source, full environment, arbitrary payloads or every successful command output. Bounded failure-only process tails use the existing restricted diagnostic path and remain distinguishable from the exception summary.
- No silent fallback to success, empty output or unavailable without recording why observation failed. Secondary cleanup/logging failures must not replace the primary error. Delivery failure is distinguishable from successful ingestion; no recursively logged telemetry failures.

## Research and implementation consequence

Checked 2026-10-13: [Cloudflare RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/) documents enhanced propagation of serializable own properties/cause, but not original stack or custom prototype. The current Platform compatibility date is2026-09-21, after the documented default; inspect both ends and actual workerd behavior instead of building a new error transport prematurely.

[Workers console exception support](https://developers.cloudflare.com/changelog/post/2026-08-24-preserve-exception-info/) preserves native exception fields; [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) supports structured queryable logs. These do not guarantee that a swallowed error gets logged or that nested Error objects become searchable JSON.

Pinned Sentry11.6.0 [LinkedErrors source](https://github.com/getsentry/sentry-javascript/blob/11.6.0/packages/core/src/integrations/linkederrors.ts) follows cause and aggregate errors; blanket message replacement is VibeEasy policy, not an SDK requirement. [Sentry scrubbing guidance](https://www.sentry.help/en/articles/13964268-what-are-sentry-s-data-scrubbing-options) distinguishes SDK-side filtering before transmission from server-side scrubbing. Preserve restrictive payload collection while retaining redacted exception evidence.

## Execution / acceptance

Use TEMPLATE.md and docs/task-authoring.md. Each child owns a small diff and its focused proof; no new logging service, generic error framework, tracing migration, protocol replacement or SDK upgrade. Retain completed111–113/147–149/411 and source/preview task records; their old privacy prescriptions do not override this explicit human correction.

448 must retrieve actual diagnostic evidence for one synthetic failure across tool response, Cloudflare and Sentry; prove original causes/source frames survive, not just that captureException was called. Verify absence of credential canaries and preserved unknown-outcome semantics. Reuse one matching development rollout with434 when practical without merging or waiving either acceptance scope. Missing hosted access stays pending.

Close only after all confirmed loss points above have an implemented owner and actual proof. Additional independent defects become small follow-ups; no repository-wide mechanical catch replacement. No customer-Project reproduction, source recovery, production infrastructure or alert-message campaign.
