# Task 113 — Beta Sentry Alerts and Operator Runbook

**Status:** Queued — execute after Task 112.

**Priority:** P1

**Parent:** [16 — Sentry Closed-Beta Observability](16-sentry-and-otel-export.md)

**Depends on:** Tasks 111 and 112 complete with real development Sentry events and source maps.

**Successor:** [260 — Investigate Python in the Development Sandbox](260-python-development-sandbox-investigation.md).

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

- [ ] Auth, Platform and control-panel projects have minimal new-issue/regression alerting;
- [ ] one existing notification channel receives controlled beta alerts;
- [ ] repeated events for the same unresolved issue do not create per-event alert spam;
- [ ] expected product errors remain quiet;
- [ ] runbook leads from issue to release/source and existing server diagnostics where applicable;
- [ ] no new runtime secrets, tracing, Replay, analytics, custom metrics or external alert services are added;
- [ ] real development alert delivery is verified.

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
