# Beta defect alerts and diagnosis

Sentry owns first-party defect grouping and notifications. Auth, Platform and the
control-panel browser have separate projects; Cloudflare private diagnostics
support server investigation. PostgreSQL and provider records remain business
truth. Routine auth denial, validation and not-found outcomes stay quiet at the
existing capture owners. Source/recovery blockers and operational provider failures
are reported independently of their public retry/HTTP classification. This runbook adds no collection or runtime configuration.

## Alert settings

**Configured as of 2026-10-11:** the operator received all three new-defect alerts
without repeat spam. Further regression-delivery testing was explicitly waived;
that result is unverified, not passed.
[Task 113](../tasks/113-beta-observability-alerts-and-runbook.md) records actual
settings and delivery evidence. The operator explicitly selected the existing
Slack integration and `#alerts` channel instead of email.

In the `vibeeasy` organization, open **Monitors → Alerts**. Edit the existing
project-specific alerts. Their saved beta settings are:

| Service / Sentry project | Alert ID | Rule name |
| --- | --- | --- |
| Auth / `vibeeasy-auth` | `6151959` | `Beta Auth — new or regressed defect` |
| Platform / `vibeeasy-platform` | `6151961` | `Beta Platform — new or regressed defect` |
| Control panel / `vibeeasy-dashboard` | `6151963` | `Beta control panel — new or regressed defect` |

For each rule:

- Source: **all issues in selected projects**, selecting only its owning project.
- Environment: **All Environments**, covering the existing `development` events
  and future production events. Check the actual environment on each issue.
- When (ANY): **A new issue is created** and **A resolved issue regresses** only.
- If: no priority, frequency, event-count or expected-error ignore filters.
- Then: one **Slack** action through existing integration `538672`, targeting the
  operator-requested **#alerts** channel, verified ID `C0C8D91UZ8W`. The corrected
  test notification was received by the operator. Verify exact channel identity
  on future edits: the previous `sentry` configuration fell back to user/bot
  `@sentry` and its accepted test was not received. No email alert action is configured.
- Throttling: **5 minutes** per issue. This is a beta notification policy in
  Sentry, not a runtime timeout. A regression inside that window may be suppressed;
  wait until it has elapsed before the regression proof. Ordinary unresolved
  repeats match neither trigger, even after the window expires.
- Keep the rule enabled and record its ID, selected project and recipient in
  Task 113. The existing owning team is `vibeeasy` for all three projects.

Previous alert `6152144` (**Notify #sentry via Slack**) covered all three projects
and also triggered on resolution/reappearance. It is disabled after the three
project rules replaced it, avoiding duplicate/broader notifications. The unrelated
Seer pull-request alert remains outside this task. Sentry's separate
workflow notifications can also email project members about regressions; inspect
the notification's originating rule/type before attributing a duplicate.

Current Sentry alerts are organization-owned and scoped through project Issue
Streams. Reuse those existing streams; no metrics, uptime or other monitor is
needed. The legacy project `/rules/` API returned 404 here. Current alert writes
require `alerts:write` or `org:write`; the existing upload token has only `org:ci`.
The operator explicitly updated the tooling-only verification token to permit
alert configuration; it remains absent from runtime/browser artifacts. Do not
broaden scopes automatically or add another secret. Use the UI if existing
credentials cannot manage alerts. See the official [alert creation guide](https://docs.sentry.io/product/monitors-and-alerts/alerts/create-alerts/),
[notifications guide](https://docs.sentry.io/product/notifications/) and
[alert API](https://docs.sentry.io/api/monitors/create-an-alert-for-an-organization/).

## Diagnose and fix

1. Open the issue from the notification. Check its Sentry project, event time,
   environment and exact `release` Git SHA. Select the event that triggered the
   notification; an issue may contain events from several releases. Confirm the
   actual serving Worker/browser revision before reproducing.
2. Inspect the symbolicated first-party stack and source location for that release.
   Auth/Platform server adapters now retain meaningful bounded redacted messages,
   repeated-type causes and aggregate parent relationships. Selected provider
   fields and phase/origin correlation supplement the exception; payloads, locals
   and source context remain excluded. The dashboard reporter likewise retains useful redacted messages/types and
   bounded cause/aggregate relationships with first-party asset frames; a
   `diagnostic_incomplete` tag or truncation marker means evidence is partial. Local SDK proof does not establish a deployed fix: Task448 must retrieve
   matching hosted events and symbolication. Inspect correlated private logs when
   evidence is missing; do not interpret a truncated graph as a complete root.
   If only compiled coordinates appear, inspect event processing errors, debug IDs and the exact
   project's uploaded artifact before assuming a code cause. Upload success alone
   does not prove symbolication. Keep upload/read credentials out of runtime and
   browser builds; see [configuration](configuration.md).
3. Record the issue/event IDs, UTC time window, release, first failing source frame
   and safe `error_id` / `operation_id` tags where present. For a Platform defect,
   query existing private diagnostics from the repository root:

   ```bash
   corepack pnpm diagnose "$ERROR_ID" --env development --since 30m --limit 50 --json
   corepack pnpm diagnose "$OPERATION_ID" --kind operation_id --env development --since 30m --limit 50 --json
   ```

   Set those shell variables to the copied tag values. Run only the useful lookup;
   use the event's actual environment and a window covering its timestamp. Remote
   lookup resolves the corresponding Doppler ops config and needs the existing
   account-level Workers Observability Write operator permission. A missing record
   can mean retention, sampling, the wrong target/window or unavailable diagnostics;
   it does not disprove the defect. `diagnose` queries Platform, not Auth or the
   browser. Inspect the owning Auth Worker separately when needed. Browser defects
   need their client stack/recovery behavior; absent server correlation is normal.

   Task442's local capture/CLI now preserves `exception.evidence` nodes in JSON and
   shows ordered same-type causes, aggregate parent/index edges, provider codes and
   source stacks in text. `shared_or_cycle`, `depth_limit`, `node_limit`,
   `aggregate_limit`, text/byte and unsupported-value markers explain missing
   evidence. Incomplete graphs show deepest retained causes only. Historical flat
   or nested exceptions remain readable but cannot prove a complete root; absence
   of newer fields is not absence of failure. Native exceptions and structured
   graph fields come from one bounded redacted projection. Console emission does
   not prove searchable retention; SDK queuing does not prove Sentry ingestion.
   A public occurrence ID survives either or both sinks failing and does not
   promise a searchable event. Repeated capture within the invocation reuses the
   ID without redelivery. Native receipts distinguish an allocated origin ID
   from `emitted`; only an emitted origin is linked as `origin_error_id`.
   Independent sink failures emit `telemetry.delivery_failed` where possible,
   without replacing the operation error. Hosted retrieval of this new shape
   is recorded in Task448. Workers Logs can nest dotted console keys into
   `source.exception.evidence`; diagnose reads that versioned graph before the
   provider's lossy native Error copy. Both JSON and text retain its original
   causal messages and stacks. Named-agent rendering remains separate evidence.
   Server Sentry disables IP/location inference from the SDK delivery connection,
   which can describe Cloudflare infrastructure rather than the original client.
   Explicit original-client context for attack investigation is separate work;
   these events do not establish the attacker's address. Credential, cookie,
   request-body and customer-source exclusions still apply.
4. Identify expected versus actual behavior and the last good/first failing
   boundary. If an expected product outcome reached Sentry, fix its existing
   capture/classification owner instead of hiding it with an alert ignore list.
   Preserve bounded, redacted evidence **before** cleanup, resets or reproduction.
   Never paste raw source/output, auth data or provider payloads into issue notes.
5. Link the defect to a code issue/fix. Follow [debugging.md](debugging.md): state a
   falsifiable hypothesis, run the smallest meaningful test, make one coherent
   correction, then affected regression and required final acceptance. Inspect
   unknown provider outcomes rather than replaying mutations or destroying state.
6. Deploy through the existing exact-artifact/source-map tooling. Observe the fixed
   behavior in development at the actual serving revision, including expected-error
   silence and the relevant recovery path. Resolve the Sentry issue only after
   that deployed fix is observed; record the fixed release and proof. Remove owned
   fault injection and debug resources according to the cleanup contract.

Lease failures retain boundary phases such as `lease_heartbeat`,
`lease_heartbeat_rejected`, `lease_revoke`, `lease_effect_inspection`,
`lease_effect_settlement`, `lease_release` and `lease_completion_inspection`.
Read the full cause/aggregate graph: a failed cleanup or inspection is secondary,
not proof that the initiating effect failed or rolled back. A
`lease_completion_reconciled` console record describes a failed observation followed
by exact successful completion. `workspace.checkpoint_completion_unknown` retains
the finalized checkpoint; inspect PostgreSQL truth without repeating the save.
Coordinator recovery emits `lease_source_recovery` origin evidence before returning
blocked admission, with `lease_recovery_block` on a failed blocking-storage branch.
The caller's `origin_error_id` links an emitted source record. If the storage failure
prevents a durable diagnostic reference, correlate the originating record by Project
and the bounded operation window; the durable effect/recovery ledger still owns the
fence after restart. Keepalive cleanup evidence links the preceding native origin;
expected stale-token cleanup alone is quiet. No diagnostic justifies replay,
lease reacquisition, destruction or clearing an unresolved effect.

Checkpoint/source diagnostics retain `source_backup.receipt_inspection`,
`source_backup.receiver_inspection`, `source_backup.failure_receipt`,
`source_backup.ready_receipt`, `checkpoint.writer_resume`,
`checkpoint.coverage_inspection` and `idle_retirement.inspection` phases on their
owning failure branches. Inspect all aggregate members before attributing the
failure. `coverage_confirmed` and `retirement_confirmed` describe exact read-only
reconciliation after a lost reply; `unknown` does not permit a repeated mutation.
Receipt-read failure never establishes absence, source loss or rollback. A
caller-side retirement failure remains the primary aggregate cause if its
read-only receipt inspection also fails; the independent inspection retains
`idle_retirement.inspection`. Inspect both causes without repeating retirement. A
native retirement failure's emitted origin is restored at the compute-control
and private operations receiving boundaries, including when receipt inspection
wraps it in an aggregate. Follow the maintenance record's origin link and its
retained nested origin to the ProjectSandbox record. Restoration traverses only
the existing bounded selected cause graph; failed emission never creates an
emitted-origin claim. Local real-RPC and matching hosted source/caller evidence
are recorded in Task 470. A
`checkpoint_runtime_unavailable` error after finalization leaves the saved pair
intact. Task 470 records the shared native/source boundary retrieval and its
explicit per-destination limits.

For new isolated release-build failures, operators can open development `api-dev`
Workers Observability (or its `DeploymentBuildRunner` Durable Object logs) and
filter `event = deployment.build_failed` and the canonical `deployment_id = dep_…`
within available [Workers Logs retention](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).
The record contains the known stage/exit and two bounded, sanitized, credential-redacted
8 KiB output tails with explicit truncation; encoded records are capped at 112 KiB.
This restricted operator diagnostic is excluded from Sentry, generic telemetry and
public release details. Pattern redaction cannot guarantee arbitrary customer-printed
secrets are absent: account-authorized access and retention remain part of this boundary.
`diagnostic_status` distinguishes `available`, `not_read`, `read_failed` and
`invalid` evidence; empty tails with an unavailable status do not establish empty
process output. An independently observed exit code survives a failed tail read.
Previously discarded output cannot be recovered.

Native build failures also retain a separate bounded `platform.error` origin graph
without process tails. Follow the deployment caller's `origin_error_id` to find
the originating stack and ordered build/observation/cleanup causes. Phases include
`build.runner`, `build.stdout`, `build.exit`, `build.stderr`, `build.cleanup` and
`build.inspection`. Cleanup failure keeps the receipt uncertain and outcome unknown;
it does not erase the build cause or authorize another build. Inspection retains
an unknown result plus private origin evidence on failure; the deployment adapter
propagates it to the existing terminal capture. Normal inspection does not replay
the build or repeat its output-tail event. Local proof is recorded in Task 455;
matching hosted source/caller retrieval is recorded in Task 470.

## Verify delivery and noise

After the rules and Slack destination are confirmed, use owned synthetic
development diagnostics at the existing capture boundaries. Do not introduce a
public fault endpoint, customer data or a parallel direct-ingestion capture path.
Tasks [111](../tasks/111-sentry-defect-capture-and-source-maps.md) and
[112](../tasks/112-control-panel-observability-and-privacy.md) retain the existing
symbolication/privacy proof and clean rollout receipts.

For each service, record one controlled **new** issue, its event/release and the
actual Slack notification's originating rule and receipt time. A test notification
checks the action wiring only; an alert run or ingested event does not prove
delivery to the operator's channel. Repeat the same logical defect while unresolved and verify
grouping into that issue with no per-event rule messages, including a repeat after
the throttle window. Check expected API/auth/domain outcomes remain quiet.

Resolve only the owned synthetic test issue, allow the throttle window to elapse,
then reproduce it through the same boundary. Observe the same issue regress and
the operator receive its regression Slack notification. Manually unresolving an issue is not
a regression test. Confirm the issue actually becomes regressed; if it stays
resolved, inspect resolution activity/release eligibility before sending more
events. [Release-based resolutions](https://www.sentry.help/en/articles/13964279-why-didn-t-my-issue-regress-after-i-resolved-it-in-a-release)
need an eligible release; do not relabel an artifact's release to force a result.
Preserve redacted issue/event/rule IDs, counts, receipt times
and diagnostic correlation in Task 113; never commit conversation contents or tokens.
Remove probes locally and from served bytes, close owned processes/browser
contexts and inspect the final worktree before claiming completion. Synthetic
Sentry evidence can remain under normal provider retention with an explicit note.

## Blocked Project maintenance

ProjectMaintenance's private `maintenance` record owns alarm scheduling, not source
truth. Inspect the exact Project's record with existing authorized DO/Explorer
operator tooling where available. `pendingCheckpoint`/`pendingRetirement` retain
the original intent and target epoch; `scheduling` retains status, attempts,
failures, firstFailure/lastFailure (time, phase, optional errorId), reason and
nextAction. Use those error IDs or the exact intent as operation_id with the
existing `diagnose` commands above. References identify capture occurrences, not
proof of searchable ingestion. Missing references mean capture was unavailable or
the previous response never reached this Worker; inspect origin/provider evidence.

`backoff` with `retry_pre_effect` permits only the trusted pre-checkpoint failure
path. It retries automatically with the same intent and finite budget.
`waiting` means a settled busy veto; it can resume when normal idle eligibility
returns. `blocked` with `inspect_exact_intent` performs no further checkpoint or
retirement RPC, even after new activity, eviction or duplicate alarm delivery.
The pending dirty generation is deliberately retained. Do not clear it to stop
alerts or use manual checkpoint/ensure/destroy as a retry mechanism.

For a blocked source/recovery fence, inspect the exact PostgreSQL checkpoint and
current source/D1 pair, retained immutable backup integrity, coordinator admission
and native capture/retirement receipts without waking compute. A ready checkpoint
alone cannot prove retirement, writer settlement or newer dirty coverage. For
archived/missing Projects preserve the unexplained pending source intent; lifecycle
changes do not settle effects. Unknown clean retirement is also blocked and must
not repeat destruction. An old intent without scheduling evidence is
`legacy_pending_unknown`; an expired admitted watchdog is `response_unknown`.

There is no generic supported blocked-resume RPC or public reset. An explicit
operator repair needs exact Project/intent authority, validated effect settlement
and source-continuity evidence, then a reviewed intent/epoch-guarded atomic state
transition retaining first/last evidence and newer activity. Neither changing an
alarm nor resetting the attempt budget is a validated resolution. If current
hosted operator tooling cannot establish and apply such a repair, leave the
intent blocked and escalate with its references; do not invent a reset command.
Normal busy and proven pre-effect recovery remain automatic. Task470 records
the actual blocked-alarm retrieval and unchanged observation-window state; local
workerd proof remains the detailed transient/eviction/resume evidence.

## Production migration failures

Follow the deployment summary's `origin_error_id` to the native `platform.error`
record with the existing diagnose command. Migration evidence distinguishes
`migration.compatibility`, `migration.cli`, process output/diagnostic reads,
result parsing, independent observation and cleanup. Selected process codes,
SQLite errno, provider status and exit survive without SQL/data or raw stderr.
Missing/invalid framing is explicit evidence loss, never a provider success.
Apply and observer/cleanup failures retain separate causal roles. Inspect the
exact PostgreSQL provenance and synced apply-started receipt before recovery;
clearer diagnostics never permit replay of admitted or uncertain SQL. Matching
hosted retrieval for this protocol remains Task 470's acceptance obligation.

## Cloudflare D1/publication HTTP failures

The existing deployment diagnostic graph retains the selected provider reason
and numeric code alongside HTTP status and `provider_request_id` from a validated
Cf-Ray response header when present. Missing identity is explicit; an opaque
local occurrence ID does not replace it. Read/decode/cancel failures and bounded
text/graph truncation are recorded separately. Source, result objects, raw bodies,
headers and known tokens/managed-app secrets do not enter this projection.
A verified settings/content mismatch remains distinct from failed inspection.
Read-only 404 absence, durable D1/publication intent and inspect-first recovery
retain their existing meaning; an improved reason never authorizes a repeated
create/upload. Task 470 records matching hosted provider rejection evidence.

## Candidate health failures

The final deployment occurrence retains bounded first-distinct/final probe
reasons with safe HTTP status and `health.dispatch`, `health.status`,
`health.content_type`, `health.body_read`/`body_limit`, `health.json_parse`,
`health.schema` or cleanup phase. It reports total attempts and elapsed time;
no per-probe terminal occurrence or customer health body/header/URL is captured.
`health.attempt_timeout`, `health.overall_deadline` and `health.cancellation`
distinguish the known clocks and deliberate caller stop. Unattributed caller
abort is not relabeled a proven deadline. An abandoned dispatch explicitly notes
that late-response cleanup was unobserved within its budget; its late reader
cancellation cannot replace the already observed primary reason.
The exact candidate GET stays read-only under the same strict health contract,
deadlines and backoff; no health result changes an old serving release or
establishes Project ownership. Matching hosted source/old-Live proof remains 470.


## Deployment control reconciliation

A public retry/cancel can return `reconciling` while its exact phase inspection
failed. Look up the existing terminal occurrence using request/operation, Project,
deployment and `<phase>.inspect` correlation; public control composition captures
that cause after its DB scope closes. A subsequent transport error shares the
same occurrence, including a secondary close failure. Workflow retains its own
existing terminal owner. Restart/terminate and unavailable status evidence retain
both reasons. Old/null route observations remain quiet; failed route inspection
has a reason. None authorizes another KV put, Workflow restart or termination.
Local sink assertions prove the emitted graph, not searchable hosted ingestion;
470 records the matching hosted public reconciliation lookup without replaying
uncertain effects.


## Auth infrastructure and expected denial

Auth private events use `admission.validation`, `admission.user_after`,
`admission.session_before`, `admission.session_after`, `auth.session_read`, `auth.api`, `auth.http` or
`auth.readiness` phase with a request identity. An infrastructure exception is
captured before framework response conversion; ordinary bad credentials or typed
missing/expired/revoked/consumed admission produce no defect. After-hook failure
can follow committed identity/session state: inspect that state and use the
established sign-in/workspace convergence path, never assume signup rolled back.
Drizzle query text and bind parameters are excluded while the native database
reason and source frames remain. Framework invocation logs remain disabled. Auth intercepts the supported adapter's
joined session/user `findOne` rejection at `auth.session_read` before Better Auth
1.7.7 replaces it with `FAILED_TO_GET_SESSION` without cause. Direct session API
calls and page consumers share this path; absent/invalid/expired sessions remain
quiet. The original exception is rethrown unchanged. Request scopes aggregate it
with close failures into one occurrence without changing denial/unavailability
responses. Compiled local SDK envelopes prove origin retention; matching hosted
Auth retrieval and source-map resolution are recorded in 470-E.
Platform security errors retain selected, credential-redacted causes/status and
transport/cleanup phase under `auth.outcome_unknown`; session read/decode errors
remain `auth.unavailable`. These diagnostics never authorize resubmission or
anonymous fallback. Local SDK envelopes are evidence of enqueue/output only;
Task 470 records matching hosted Auth retrieval and quiet-denial observations.


## Request connection cleanup

A completed request can retain its successful response while reporting
`database_cleanup`; inspect the completed action rather than assuming rollback.
An action and close failure share one aggregate occurrence with the original
primary and a labeled cleanup cause. Auth's private SDK graph flushes originating
framework evidence after the owned DB close, including nested credential dispatch;
request cookies and redirects retain their original meaning. Readiness action
failure remains a safe unavailable response; close-only failure does not fabricate
a database-query failure. Task 470 owns matching hosted retrieval where feasible.


## Saved-source archive transfer

Use the binary response's Request-Id/Operation-Id to locate a late transfer failure;
there may be no error ID before headers. source.archive_checkpoint/get/open/read
identify the failed boundary; record/missing/metadata/integrity phases distinguish
owned validation/absence/size failures. A 200 header alone does not prove a complete
archive. Late failure interrupts the body, without a replacement JSON response.
A distinct source.archive_cleanup occurrence links to the emitted primary with
origin_error_id where available; the primary is recorded before waiting for
cleanup. Normal cancellation is quiet. These events omit archive bytes, object
keys, backup identity/root and credential values; source stacks remain protected.
No failure authorizes restarting the stream, waking compute or changing saved
source. Worker waitUntil is bounded delivery/cleanup lifetime, not searchable
Sentry proof; 470 owns fresh retrieval across the BFF/browser boundaries.


## Owned public explanations

Source recovery/continuity and checkpoint/operation-completion errors can show a
fixed safe explanation selected by their actual typed VibeEasy error. Code-only
private markers remain available in the matching protected event. A provider
message, code or class-name lookalike cannot select that fixed explanation; an
omitted free-message reason is still intentionally incomplete evidence. Use the
actual phase/request/operation/error references to inspect the original graph.
The same text is present in REST and both MCP protocol content paths. It does not
change inspect-first or authorize another edit, save, reset or release. Supported
host wrappers remain outside server control; 470 retains the explicit host deferral.


## Dashboard BFF local failures

The existing dashboard Worker custom-log destination receives
`dashboard.bff_failure` with service control-panel, a fixed route/boundary phase,
canonical error code and request/operation/error references. Look up the reference
returned in the local problem; Operation-Id is also forwarded to Platform and may
be supplied as a validated UUID before the request. It never makes a mutation
idempotent. A valid upstream problem retains its original reference and creates
no unrelated BFF occurrence. Binary archive responses retain Task462 request/
operation headers across late transfer failure; inspect the upstream stream owner.

The BFF record contains a bounded selected private exception graph and safe upstream
status/correlation, without request URL/body/credentials, private profile or archive
content. profile.decode/schema, archive.transport/problem/cleanup/status,
session.transport/problem/cleanup/cookies/status and projects.* transport/problem/
response phases identify the boundary. Read-only asset failures use assets.fetch/
response. Independent response cleanup failures remain beside the primary. Missing
local error_id can mean the log sink failed; no reference proves searchable
hosted ingestion. Generated dashboard logging enables custom logs and disables
invocation URLs; base config alone is not deployed proof. Task470 owns actual
lookup under the existing destination, without replaying uncertain mutations.


## Browser API contract failures

A canonical API problem points to its server occurrence; it does not create a
second browser defect. Use the displayed support reference in the owning server
sink. Browser-owned invalid JSON/schema/identity results instead use the existing
browser Sentry event with boundary=query or mutation, api_stage, optional api_status
and validated request_id/operation_id tags. Query callbacks report terminal failure
once after retries regardless of observer count; the existing object dedupe covers
route/render observation of the same error. Contract issue code/path and selected
cause/source frames survive, while raw JSON/schema values and dynamic record keys
do not. Ordinary network/body interruption, abort, input validation and stale
account work are quiet. An uncertain mutation is inspect-first even when its
contract defect is reported: a diagnostic event never authorizes replay.


## Source-conversion Worker failures

A source-download expected rejection stays quiet. An unexpected conversion failure
uses the existing browser Sentry destination with a safe SourceConversionFailure
explanation containing owned phase and attempt UUID. Phases separate verification,
zstd/TAR, zip.add/zip.close and Worker start/post/error/message/protocol. Native
category/cause topology and permitted compiled Worker frames survive; original
codec text may contain source/filenames and is deliberately omitted, explicitly
marked incomplete. Do not treat this as a complete original codec message.

Correlate the attempt and served compiled Worker asset with the exact dashboard
release/artifact. Hosted ingestion/source-map matching remains470; local console,
SDK enqueue or a main-bundle debug ID alone does not prove Worker symbolication.
Stream/network interruption, checksum/limit/unsafe/unsupported rejection and
cancellation are not automatically platform defects. A late old-account failure
must not report or save; no download bytes/names or Blob URL enter telemetry/cache.


## Production Dispatch failures

Look in existing protected Workers Logs for `event=production_route_unavailable`,
`service=dispatch` and the `Request-Id`/`Error-Id` returned on the safe502. These IDs
belong to Dispatch, not an application or control-plane operation. The error ID is
returned only after console accepts its record; console emission is not searchable
ingestion. Task470 verifies serving revision/settings and actual retrieval.

Phases are hostname, route.read, route.validate, candidate.lookup and candidate.fetch.
Only parsed canonical Project/deployment IDs join that context. Bounded selected
pre-execution provider cause graph/types/messages/codes/status/request identity/
source frames survive with redaction and incomplete/omitted evidence. Route
validation never includes stored JSON or decoder excerpts. Candidate fetch may fail
in provider runtime or customer execution; its record says that origin requires
inspection and deliberately omits customer exception text/fields/source. Do not
infer application fault from that phase alone. CPU/OOM/native request termination
may bypass JavaScript catch and needs provider outcome evidence; this logger does
not promise to catch it.

Missing routes/invalid hosts stay quiet404. Customer HTTP4xx/5xx and streaming
responses pass through without a fabricated platform event. Dispatch still makes
one KV text get/current30s TTL, invokes the exact candidate once, and never depends
on Platform/Auth/PostgreSQL/Sandbox/Sentry for serving or reporting. There is no
retry, latest fallback, route mutation or additional route cache.

## Semantic tool failures

Code observations retain the first sidecar failure through later language-server
exit and health inspection. Search the Platform error's private causal graph for
`semantic.sidecar.startup`, `semantic.sidecar.lsp.response`, or
`semantic.sidecar.request.*`. JSON-RPC numeric code and a finite method identify
protocol rejection; selected sidecar file/line coordinates identify the receiving
boundary, not an unavailable upstream language-server stack. Native startup codes
such as ENOENT identify missing tooling. Language-server error text/data can contain
Project source and are omitted from this explicitly partial private protocol.
Ordinary TypeScript diagnostic messages remain authorized tool output.

`semantic.health.observe` means readiness could not be observed; it does not prove
a process crash. If recovery fails, its cause and the failed observation survive
together. A successful restart stays an ordinary success. Error-response decode
retains SyntaxError type/native frames with a fixed explanation instead of a JSON
source excerpt. Existing terminal Platform capture owns reporting; the sidecar
adds no separate emitter. These are source/local-fixture guarantees; Task 470 owns
matching hosted retrieval after deployment.


## OAuth failures consumed by the provider

OAuth protocol errors keep their provider-owned status, challenge, headers and
non-enumerating response. An invalid_client response can still correspond to a
selected upstream failure in Auth: search `phase=auth.oauth.metadata`,
`oauth_category=client-id-metadata-document`, `reason=metadata_resolution_failed`
and optional `provider_status`. Expected malformed/unsupported/unknown client
metadata and invalid token/scope rejection remain quiet. The selected explanation
is finite; pinned CIMD wrapping has already discarded the native fetch cause, so
do not infer an unavailable upstream stack from the hook's receiving frame.

For token validation, a Platform `oauth.token_validation_failed` record links
`origin_error_id` to Auth's `error_id`, `phase=auth.oauth.validate_token` and selected
`provider_code`. Source delivery `scheduled` means the source SDK owns the attempt,
not searchable ingestion. A caller with no scheduled source receipt captures one
Platform failure at `auth.oauth.validate_token.rpc`; it must not invent an Auth
occurrence. Inspect its protected causal graph for the original selected transport
reason/code. Ordinary provider503 remains a protocol response, without a new public
problem/error-reference schema or automatic token replay. Existing SDK delivery
markers identify rejected delivery. Raw Auth logs remain disabled because pinned
provider warnings outside onError can include metadata URLs. Task470 owns actual
hosted evidence, serving revision and delivery correlation.

## Cross-boundary retrieval limits

Use the actual destination: Platform/Auth/browser defects use their separate
Sentry projects; BFF and Dispatch local failures use their owning Workers Logs.
Match release **and debug image/asset**, since temporary acceptance probes can
share a repository release with clean bytes. Follow a native caller's
`origin_error_id` to the originating record; finite sidecar reasons need not carry
a JavaScript process stack.

A `diagnose` result with `found=false` is not proof that no defect occurred.
For a late stream or Workflow failure, also search the owning Sentry project by
its existing `error_id` or `operation_id` tag within the occurrence window. The
bounded organization Events API query with project selection and those tags can
resolve the exact event; then retrieve its event detail. Preserve the distinction
between a console-emitted receipt and actual searchable retention. A binary
response that has already started cannot become a replacement JSON problem.

Inspect actual useful exception values and symbolicated source separately. Sentry
can add internal source context from uploaded maps; static fixture literals in
that code are different from captured runtime data. Never embed real credentials
in a probe or source map. Stackless finite causes and shared/cycle markers may
produce provider missing-frame warnings: record the partial evidence and retain
resolved owning frames rather than inventing a stack. Provider CPU/memory/startup
termination may precede application capture; use provider outcomes and deployment
rejections, without deliberately exhausting customer compute. Detailed observed
limits and matching evidence live in [470](../tasks/470-remaining-error-visibility-acceptance.md).
