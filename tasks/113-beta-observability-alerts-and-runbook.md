# Task 113 — Beta Sentry Alerts and Operator Runbook

**Status:** Complete — 2026-10-11. Three Slack rules/runbook configured; actual new-alert delivery and repeat-noise proof passed. Further regression-delivery testing waived by the operator; the unverified result is preserved below.

**Priority:** P1

**Parent:** [16 — Sentry Closed-Beta Observability](16-sentry-and-otel-export.md)

**Depends on:** Tasks 111 and 112 complete with real development Sentry events and source maps.

**Successor:** [395 — Nontechnical Agent Journey Baseline](395-nontechnical-agent-journey-baseline.md), starting the [Post-Sentry guidance series](394-nontechnical-agent-experience-guidance-plan.md) by direct human instruction on 2026-10-11. Task 260 remains deferred.

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    a small Sentry alert set notifies the operator about new/regressed first-party defects
    and the repository runbook explains how to diagnose them

[x] no new telemetry collection path
[x] no custom metrics/uptime system
[x] one alert-noise/diagnosis failure model
[x] <=3 milestones
~~~

---

# Engineering-quality gate

## A. Current authoritative observability path

After Tasks 111–112:

~~~text
Auth unexpected defect
→ Auth Sentry project

Platform unexpected defect
→ Platform Sentry project
→ error_id / operation_id may correlate to existing Cloudflare private diagnostics

Control-panel unexpected defect
→ Control-panel Sentry project
~~~

This task consumes those defects. It does not add capture, tracing or telemetry.

## B. Alert policy

Closed-beta default:

~~~text
alert on:
- new Sentry issue
- regressed/resolved issue that reappears

do not alert on:
- every event occurrence
- expected domain/auth/validation outcomes
- raw log volume
- every 5xx count threshold without evidence it is useful
- performance/trace thresholds
~~~

Use Sentry's built-in issue alert capability.

**Direct human override — 2026-10-11:** the operator updated the existing
verification token to authorize configuration and selected their existing Sentry
Slack integration, specifically `#sentry`, instead of email. No new integration
or secret is needed. Current Sentry alerts are organization-owned, scoped through
each project's existing Issue Stream; the legacy project `/rules/` endpoint
returns 404. Reuse the supported mechanism without creating another monitor.

One notification channel is enough for beta. Existing Sentry email/project-owner notification is acceptable. Do not add Slack, PagerDuty, Discord, SMS or webhook infrastructure unless explicitly requested.

## C. Noise / grouping model

Alert quality depends on Tasks 111–112 capture/grouping.

~~~text
same logical defect
→ same Sentry issue
→ one new/regression notification according to Sentry rule

expected product errors
→ no Sentry issue
→ no alert

high-frequency repeat of same unresolved defect
→ no notification storm
~~~

Do not solve noise by adding large ignore lists that duplicate application error classification.

## D. Configuration / credentials

Prefer configuring alert rules inside Sentry using the existing projects created for Tasks 111–112.

Do not add runtime secrets.

If automation through Sentry API is chosen:

~~~text
SENTRY_AUTH_TOKEN
→ tooling-only
→ may be reused only if its existing scopes are sufficient
→ do not silently broaden token privileges

SENTRY_ORG
SENTRY_AUTH_PROJECT
SENTRY_PLATFORM_PROJECT
SENTRY_CONTROL_PANEL_PROJECT
→ existing tooling coordinates
~~~

If current token scope cannot manage alerts, configure the rules through the Sentry UI and record the resulting rule names/settings. Do not create another repository secret solely to automate a one-time beta rule.

No webhook secret is required for the default email path.

## E. Runbook model

Create/update one concise operator document covering:

~~~text
1. open Sentry issue
2. identify service / environment / release
3. verify symbolicated stack
4. note error_id / operation_id where present
5. for Platform server defects:
   use existing pnpm diagnose with error_id/operation_id when useful
6. determine expected vs actual defect
7. capture evidence before any destructive cleanup
8. link/fix issue in code
9. verify in development
10. resolve Sentry issue only after deployed fix is observed
~~~

Do not create a generic incident-management framework.

## F. External research

Before configuration, verify current Sentry issue-alert terminology and available actions for the selected plan.

Confirm:

~~~text
new issue trigger
regression trigger
notification throttling/frequency
project-specific rule ownership
email notification behavior
API support/scopes only if automation is attempted
~~~

Use current official Sentry docs.

---

# Prohibited shortcuts

Do not:

~~~text
alert on every error event
add Slack/PagerDuty/webhooks without request
build uptime monitoring
build custom metrics/dashboard infrastructure
add Cloudflare alerting as a duplicate defect path
add Sentry tracing/APM to get alerts
enable Replay
broaden SENTRY_AUTH_TOKEN privileges automatically
send secrets/customer data in alert context
duplicate expected-error classification in Sentry ignore rules
create a large incident-management process
~~~

---

## Goal

Notify the operator about new or regressed first-party Sentry defects and provide a short reliable diagnosis/fix runbook for closed beta.

## Why now

Tasks 111–112 make defects actionable and symbolicated. Before beta, the operator needs a minimal notification loop so those issues are noticed without manually watching Sentry.

## Required context

Read:

~~~text
AGENTS.md
docs/testing.md
docs/local-development.md
docs/configuration.md
docs/external-dependency-research.md
tasks/16-sentry-and-otel-export.md
tasks/111-sentry-defect-capture-and-source-maps.md completion
tasks/112-control-panel-observability-and-privacy.md completion
scripts/diagnose.ts
current operator/runbook docs
~~~

## Locked decisions

~~~text
new-issue + regression alerts only
Sentry is alert owner
one notification channel is enough
email is acceptable default
no custom metrics or uptime monitoring
no Slack/PagerDuty/webhook requirement
no runtime config/secrets added
no tracing/Replay/analytics
runbook stays concise and repository-owned
~~~

## Scope

Expected:

~~~text
Sentry issue alert rules for Auth
Sentry issue alert rules for Platform
Sentry issue alert rules for control panel
one concise beta defect runbook
one real alert-delivery verification
~~~

May add a small tooling verification/helper only if current Sentry API automation is already straightforward with existing credentials.

Do not change error capture, source maps, product behavior, Cloudflare log architecture, or public APIs.

# Engineering proof obligations

Prove:

~~~text
controlled new Auth defect
→ one Sentry issue
→ one beta notification

controlled new Platform defect
→ one issue/notification
→ runbook can correlate to private diagnostics when error_id/operation_id exists

controlled frontend defect
→ one issue/notification

repeat same unresolved issue
→ no event-by-event notification storm

resolve then reproduce controlled issue
→ regression notification

expected API/auth/domain error
→ no Sentry issue/notification
~~~

Use owned development diagnostics. Remove/disable fault injection after proof.

## Implementation playbook

### Milestone 1 — alert configuration

Create one minimal equivalent rule in each first-party Sentry project for new issue + regression notification using the chosen existing Sentry notification channel.

### Milestone 2 — runbook

Write the short defect triage path, including server-side correlation to existing Cloudflare diagnostics where applicable.

### Milestone 3 — real development verification

Trigger controlled defects and verify actual notification delivery, grouping/noise behavior and regression notification.

# Verification

~~~text
real Sentry development events from Tasks 111–112
actual configured alert rules
actual notification delivery
repository docs checks
corepack pnpm check if repository code/config changed
~~~

A rule visible in Sentry without an observed notification is not complete.

# Acceptance criteria

- [x] Auth, Platform and control-panel projects have minimal new-issue/regression alerting;
- [x] one existing notification channel receives controlled beta alerts;
- [x] repeated events for the same unresolved issue do not create per-event alert spam;
- [x] expected product errors remain quiet;
- [x] runbook leads from issue to release/source and existing server diagnostics where applicable;
- [x] no new runtime secrets, tracing, Replay, analytics, custom metrics or external alert services are added;
- [x] real development new-alert delivery is verified; further regression-delivery proof waived by direct human instruction, not passed.

# Stop condition

Stop when the closed-beta operator can notice and diagnose new/regressed Sentry defects. Do not build a general observability/incident platform.

# Non-goals

~~~text
No uptime monitor
No metrics dashboard
No Slack/PagerDuty integration
No custom webhook
No on-call rotation system
No Sentry APM/tracing
No Session Replay
~~~

# Completion report

Append:

~~~text
Alert rules:
Notification destination:
New issue proof:
Regression proof:
Noise proof:
Runbook:
Server diagnostic correlation:
Credentials/config changes:
Tests/docs:
Deviations:
Follow-ups intentionally not done:
~~~

## Implementation / evidence record — 2026-10-11

The following entries preserve chronological experiment/status snapshots. The final completion report below owns the completed status and explicit verification waiver.

Authoritative path: unchanged Auth/Platform/control-panel capture owners → their
Sentry projects → Sentry built-in alerts. PostgreSQL/provider product truth,
capture/classification, source maps, public APIs and runtime configuration are
unchanged. Sentry owns diagnostic notification side effects. Bounded tooling
queries print only safe scopes/rule/correlation metadata, never token values,
recipient email addresses, raw event payloads or conversation contents.

Research: current official [alert creation guide](https://docs.sentry.io/product/monitors-and-alerts/alerts/create-alerts/),
[notifications guide](https://docs.sentry.io/product/notifications/),
[alert update API/scopes](https://docs.sentry.io/api/monitors/update-an-alert-by-id/),
[May 7 GA migration](https://sentry.io/changelog/monitors--alerts--now-generally-available/)
and upstream workflow validator/Slack action validation source were inspected.
New/regression triggers use ANY; unresolved repeats match neither. Throttling is
per issue; regression proof must be outside its window. Manual unresolve is not
a regression trigger. Workflow regression emails are a separate notification
path and can overlap. Existing SDK 11.6.0 / CLI 3.8.0 remain unchanged.

Initial permission preflight: `SENTRY_AUTH_TOKEN` has only `org:ci`;
`SENTRY_VERIFICATION_TOKEN` initially had only read scopes. A UI fallback was
requested. The human explicitly updated the verification token; fresh auth-info
then confirmed alert/issue writes are available. The agent did not create a
secret, edit token privileges or project tooling credentials into runtime.
Personal notification preferences returned 403 and were not changed; the
subsequent human-selected Slack path does not need those preferences.

All exact projects and organization workflows/detectors returned HTTP 200,
without a further page. All three projects belong to team `vibeeasy`:

| Sentry project | Project ID | Existing Issue Stream | Updated alert ID |
| --- | --- | --- | --- |
| `vibeeasy-auth` | `4512240141598720` | `10608949` | `6151959` |
| `vibeeasy-platform` | `4512240146251776` | `10608953` | `6151961` |
| `vibeeasy-dashboard` | `4512240156016640` | `10608958` | `6151963` |

Alert rules: updated existing three default high-priority email rules in place;
independent GET readback confirmed names **Beta Auth / Beta Platform / Beta
control panel — new or regressed defect**, enabled, exact single owning Issue
Stream, All Environments, only `first_seen_event` + `regression_event` using
ANY, no filters, one Slack action and 5-minute frequency. The existing broad
Slack rule `6152144` was disabled/read back after all three replacements passed,
preventing duplicate coverage and its unwanted resolve/reappear triggers.
The unrelated Seer pull-request alert was not changed.

Notification destination: existing active Slack integration `538672`; intended
`#sentry` by direct human instruction. The preexisting action instead targeted
`@sentry`, user ID `U0C88RE8E91`. One synthetic Sentry test action returned 200;
the human reported **No notification received yet**. This is a failed delivery
proof, not success. Resolving `#sentry` without a channel ID fell back to that
same user; stopped the method after the first readback rather than sending more
tests to the wrong destination. Requested app invitation plus the exact channel
ID to prevent user-name fallback. Three real controlled defects are not yet sent.

Runbook: [docs/beta-defect-runbook.md](../docs/beta-defect-runbook.md), linked from
the active documentation index and local-development Diagnostic CLI. It includes
service/environment/release, symbolication, safe private diagnostic correlation,
expected-versus-defect classification, evidence before cleanup, code fix,
development observation before resolution, notification attribution and cleanup.

Server diagnostic correlation: existing owned Task 111 Platform event
`4b0b1f7e02834733b3a0e4f7343ef748`, issue `7787047908`, time
`2026-10-11T23:55:53.344Z`, has `error_id`
`417d0327-58d9-46cb-87c8-e80a9b657e55`, `operation_id`
`eb27ddfc-cd9f-4ec7-a80c-ed63a3261d7e`, environment `development`, release
`23bfd926d82018ca4fd8aa99ae36d405a258cbe7`. The existing `diagnose` CLI with that
error ID, `--env development --since 2h --limit 50 --json`, exited 0 and found
two records (`platform.error`, `request.completed`) with the exact same
correlation/release and no truncation. Only those safe summary fields were
printed; no new Cloudflare collection, deployment or customer operation.

New issue proof: pending for all three services.
Regression proof: pending; resolve only owned synthetic test issues.
Noise proof: pending, including unresolved repeats after the throttle window.
Expected-outcome silence: Tasks 111–112 supply prior hosted evidence; fresh
Task 113 proof remains pending, not waived.
Credentials/config changes: human updated existing tooling token privileges;
agent added no credential/runtime config; existing Slack integration reused.
Tests/docs: `corepack pnpm docs:check` and `git diff --check` passed before final
record updates; rerun on the clean final candidate. The task only requires full
`corepack pnpm check` if repository code/config changes; currently documentation
only. Actual notification receipt remains required and has not passed.
Deviations: supported organization-alert/Issue Stream mechanism replaces stale
project-rule terminology; Slack replaces email by direct human instruction.
Follow-ups intentionally not done: no new Slack integration/webhook, metrics,
uptime/APM/Replay, new secret, automatic scope broadening or incident framework.

Destination correction: human selected **#alerts**. All three action readbacks
now resolve exact channel `C0C8D91UZ8W` through existing integration `538672`.
One corrected synthetic test returned 200 and the human confirmed **Yes, received
in #alerts**. This proves action wiring/receipt, not event-trigger/regression proof.

Next provider experiment: do real new/regression events from the existing capture
owners trigger one notification per owned issue without unresolved-repeat noise?
New evidence: exact rules/readback, corrected channel identity, operator receipt,
and unchanged Tasks 111–112 hosted capture/symbolication/privacy proof. Use real
pinned local workerd Auth/Platform Hono boundaries and Chromium control-panel
reportUnexpectedError, with narrowly projected development DSNs, exact injected
private diagnostic artifact maps and real Sentry ingestion. No hosted rollout,
public fault endpoint, customer Project/DB/resource or product code change.
This specifically proves Sentry alert routing, not a new hosted rollout. Fake
transports or test-fire actions cannot establish event-trigger/group/regression
delivery. Expected cost: three owned synthetic Sentry issues and private maps;
bounded repeats, one regression each after actual elapsed throttling. Temporary
loopback runtimes/browser and scratch artifacts are closed/removed; synthetic
provider evidence remains under ordinary retention with redacted receipts.

First local diagnostic startup failed before any controlled event: bundled Auth
CommonJS dependency attempted dynamic `require("events")` without a shim.
Hypothesis: reuse the repository's existing workerd fixture `node:module`
createRequire banner, not a product change. Next experiment changes only that
temporary bundle shim and validates startup against the same pinned runtime.
The actual artifact changes, so its debug IDs/maps must be regenerated/uploaded;
prior successful uploads are not repeated as uncertain effects. The cleanup
function initially stopped when disposal of the failed runtime threw; changed
scratch cleanup to settle every owned browser/server/runtime/directory separately
and inspect the exact initial directory before removal. No clocks, production
paths, trust gates or test coverage changed. No real defect/alert proof claimed.

The shim correction started both runtimes and Chromium successfully. First
expected-outcome check: Platform 400; browser zero attempted ingestion; Auth
incorrectly returned 500. Exact evidence: scratch used Node require-resolution
of `hono/http-exception`, selecting `dist/cjs`, while createAuthApp uses ESM.
Constructor identity differed at Auth's existing instanceof classification.
Correct only the scratch import to normal ESM package resolution with the owning
package's nodePaths. This is not an Auth product defect/classification change.
Stop/close the owned harness before restart. The initial Sentry query returned
zero matching processed events at that observation; do not treat that immediate
read as ingestion/delivery or permanent expected-outcome proof. New experiment
validates the actual 400 before controlled defects. Restore the owning existing
global_fetch_strictly_public flag in the scratch runtime for configuration fidelity;
no OAuth business path or provider state is exercised.

Corrected owned diagnostic candidate: exact repository Git release
`e1fe452ac4313ad72d89eebf2d5cf46afcb9d5b3`, environment `development`, real
pinned Miniflare/workerd + Chromium, loopback-only access. Server runtime receives
only its DSN/release/environment; browser receives only the public DSN projection.
CLI upload credentials use the existing narrow tooling projection. Other Doppler
values are removed from the scratch controller's child environment. No provider
mutation credentials enter workerd/browser code or bindings.

Exact injected diagnostic debug IDs: Auth
`88579dae-4866-5cf3-a0d6-252501621f25`, Platform
`33cd8880-59c7-5ae7-b46a-15970dddbd62`, browser
`afaeac24-d855-5118-93b2-b75fba02e7fb`. Uploaded once per changed artifact;
browser maps are removed before serving. Both server expected exceptions returned
400; expected browser HttpFailure(401) attempted zero ingestion. Each deliberately
new TypeError then returned the normal server 500/browser capture and arrived once.
Browser deliberately reports the same exception at route + app owners, proving
capture dedupe still gives one event. All three map to owned diagnostic source
lines 4–5 and server owning source. The local browser fixture event retains one
`js_invalid_sourcemap_location` warning; its controlled first-party frames map
correctly. This is diagnostic-fixture evidence, not a new hosted-map certification;
unchanged Tasks 111–112 retain the hosted symbolication/privacy proof.

| Service | Owned issue | First event | First alert run UTC |
| --- | --- | --- | --- |
| Auth | `7787117492` / `VIBEEASY-AUTH-5` | `6dbeb30d087342cba465d9129bebbd2a` | `2026-10-12T01:12:11.760734Z` |
| Platform | `7787117497` / `VIBEEASY-PLATFORM-3` | `55d3598addb1400bbc5a627ef8e48c54` | `2026-10-12T01:12:05.977759Z` |
| Dashboard | `7787117473` / `VIBEEASY-DASHBOARD-3` | `8007a27dc61c4b809991bc4723fba28b` | `2026-10-12T01:12:10.386028Z` |

Provider verification at `01:15:58Z`: exactly three events per owned issue after
two deliberate unresolved repeats at `01:14:21Z`; each corresponding rule's
group-history count is still exactly one. The native source map/ingestion owners
are real, not a direct replay/injection path. Platform first event error ID
`27e58292-3ff6-4d14-a9e7-5dca0718d154` and operation ID
`c6f4a298-26c3-415b-a1cc-dfd902e1ecd8` match the local private boundary output.
Hosted `diagnose` correlation proof uses the earlier real Task 111 event above;
the local fixture does not claim remote Cloudflare logs.

The original project-event listing search parameter was not suitable for release
filtering, and retrieved event debug IDs live in the `debugmeta` entry rather
than a top-level debugMeta field. Corrected read-only verification to exact
observed debug-ID entry matching and then each owned issue's event/history APIs.
Initial empty search reads are not silence/ingestion proof. No new defects were
retriggered to diagnose this query mismatch. User receipt for the three new
notifications was requested; after-window repeat/regression proof remains pending.

After-window noise proof: one deliberate unresolved repeat at `01:17:30Z`, more
than five minutes after the latest first alert run (`01:12:11.760734Z`). At
`01:18:37Z`, each owned issue has exactly four events, remains unresolved/new,
and its rule history still has exactly one action run. Exact after-window event
IDs: Auth `69d32fee0b794e188b1abbef4d55aead`, Platform
`82310255abb146e995043650e1bb715f`, dashboard
`56ba5b234ab34202a84d597bdda29a50`. This proves trigger selection, independently
of throttling, prevents per-event notifications. No further repeat/retry is needed.
Next resolve/reproduce admits only these exact three synthetic issues, asserting
owning project, firstSeen and four-event count before changing their state;
unknown resolution stops for inspection. No real business defect is resolved.

Actual new-notification receipt: the operator confirmed **Received all three,
with no repeat spam** in `#alerts`. This positively closes new-defect delivery
and immediate-repeat operator noise proof, rather than inferring receipt from
rule visibility or ingestion success. Each verified owned issue was resolved
once, followed by independent GET confirming `resolved`, count four, before
the same-boundary reproduction at `2026-10-12T01:19:28.683Z`. Platform regression
operation `2b59210d-b756-47db-be8f-8e95df667a91`, error
`a3ea92b4-7abc-40fa-9fee-21de6eab50fe`; browser ingestion returned 200.
Processing/regression state, second rule run and recipient receipt are inspected
next; none is inferred merely from the triggering call.

## Completion report — 2026-10-11

Alert rules: `6151959`, `6151961`, `6151963`, one per first-party Sentry project,
enabled, All Environments, ANY new issue/resolved regression, no filters, one
Slack action, five-minute per-issue throttle. Exact saved settings/readback
recorded above. The redundant broad Slack rule `6152144` is disabled; no Seer,
metrics, uptime or other rule was changed.

Notification destination: operator-selected existing integration `538672`,
**#alerts**, verified channel ID `C0C8D91UZ8W`. No email alert action remains in
the three rules. Separate Sentry workflow notification preferences are unchanged.

New issue proof: one event/issue/alert run for each service, positively received
by the operator; **Received all three, with no repeat spam**. Uses unchanged
first-party owners in actual pinned local workerd/Chromium with real development
Sentry, consuming the unchanged hosted Tasks 111–112 proof. No deployment or new
collection path. The simple test notification alone was not counted as this proof.

Noise proof: each owned issue reached four events, including one after the full
throttle window; each rule still had only one run. Expected Auth and Platform
exceptions returned 400; expected browser HttpFailure(401) attempted no capture.
The final candidate's matched events contained only the controlled TypeErrors;
the failed earlier Auth module-identity fixture is separate preserved evidence.

Regression proof: **not verified; further provider testing waived**. A single
resolve/reproduce attempt ingested a fifth event into each same owned issue.
At `2026-10-12T01:20:53Z` all remained resolved with one rule run. Subsequent
safe metadata inspection showed plain `set_resolved` activity and empty
statusDetails; no causal explanation or successful regression is claimed.
Regression event IDs: Auth `f20ae3d9a35443c88583c4533812b357`, Platform
`462431cb29604b9a8cb912e9bfb91895`, dashboard
`df8545af1b1f4d85995deca46963799d`. Official source/help-center resolution
eligibility was inspected; no product/provider setting was changed to force green.
The operator then explicitly requested stopping provider-feature tests and
trusting Sentry. No further events, rule tests, unresolve or reproductions were
performed after that instruction. The configured regression trigger uses the
current documented supported mechanism; actual regression delivery is waived,
not silently passed. The unresolved explanation remains in this evidence record.

Runbook: [docs/beta-defect-runbook.md](../docs/beta-defect-runbook.md), indexed
and linked from local-development/configuration; issue → service/environment/
release → exact source/private diagnostics → evidence/focused fix → observed
development result → resolution. Existing `diagnose` correlated the real hosted
Task 111 event to two matching private records as recorded above.

Credentials/config changes: human explicitly updated the existing tooling-only
verification token; agent did not broaden privileges, create a secret, change
runtime configuration, capture, source maps, public APIs or product behavior.
Existing Slack integration reused by human request. No application rollout.

Tests/docs: fresh `corepack pnpm docs:check` passed (13 indexed active documents,
387 task documents), and `git diff --check` passed after owned cleanup. Full `corepack pnpm check` was not
run because no repository code/configuration changed, consistent with this task's
conditional gate. No coverage/timeout/trust change. Research and real-provider
evidence above distinguish current official mechanism from observed outcomes.

Deviations: current organization-owned alerts/project Issue Streams replace stale
project-rule terminology; existing Slack replaces email and permission update
enables API configuration by direct human instruction. Regression-delivery proof
was explicitly waived after the recorded unsuccessful same-release attempt.
Follow-ups intentionally not done: no metrics/uptime/APM/Replay, new integration,
webhook, credential, automatic scope changes or generic incident framework.

Debug residues: owned loopback server, browser/context and both local runtimes
closed; terminal/readline controllers and exact esbuild children exited, verified
by PID. Temporary bundles/maps and failed-run directory removed; all 18 exact
owned scratch tooling/receipt files were removed after this redacted record. No probe
was deployed or left in source. Four synthetic Sentry issues are resolved and
intentionally retained with private uploaded diagnostic maps under normal Sentry
retention: three successful new-alert issues and failed Auth fixture issue
`7787114330` (event `49a388d8f2dd447782a6856e9e2a6f85`, owned debug ID
`af525b18-ddf9-552b-810c-6c64aa3c4b57`, one event; positively identified before
cleanup resolution). The local browser source-map warning and unsuccessful
regression attempt remain evidence, not claims of product fixes. No unresolved
owned process, resource or scratch cleanup; unrelated processes/state untouched.
